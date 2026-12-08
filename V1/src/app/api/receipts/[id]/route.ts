import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isUuid, pgFkViolation } from "@/lib/id-validation";
import { removeReceiptAttachmentsDir } from "@/lib/receipt-attachments";
import { syncReceiptUnits, unitCountFromParsedQuantity } from "@/lib/receipt-units";

function parseNum(value: string | undefined): number | null {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  const n = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid receipt id." }, { status: 400 });
  }
  try {
    const sqlWithTrace =
      "SELECT r.id, r.supplier_id, r.bill_number, r.receipt_number, r.item_name, r.item_quantity, " +
      "r.item_serial_number, r.bill_date::text AS bill_date, r.received_date::text AS received_date, " +
      "r.delivery_address, r.unit_price, r.item_code, r.item_part_number, s.name AS supplier_name, " +
      "r.trace_kind, r.trace_product_id, r.trace_node_id, " +
      "COALESCE(" +
      "  (SELECT pr.item_code FROM product_record pr WHERE pr.id = r.trace_product_id), " +
      "  (SELECT n.item_code FROM product_node n WHERE n.id = r.trace_node_id)" +
      ") AS trace_item_code " +
      "FROM receipt r JOIN supplier s ON s.id = r.supplier_id WHERE r.id = $1";
    const sqlLegacy =
      "SELECT r.id, r.supplier_id, r.bill_number, r.receipt_number, r.item_name, r.item_quantity, " +
      "r.item_serial_number, r.bill_date::text AS bill_date, r.received_date::text AS received_date, " +
      "r.delivery_address, r.unit_price, r.item_code, r.item_part_number, s.name AS supplier_name " +
      "FROM receipt r JOIN supplier s ON s.id = r.supplier_id WHERE r.id = $1";

    let result;
    try {
      result = await pool.query(sqlWithTrace, [id]);
    } catch (e: unknown) {
      const code = typeof e === "object" && e !== null && "code" in e ? (e as { code: string }).code : "";
      if (code === "42703") {
        result = await pool.query(sqlLegacy, [id]);
      } else {
        throw e;
      }
    }
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Receipt not found." }, { status: 404 });
    }
    const units = await pool.query<{ unit_index: number; barcode: string }>(
      `SELECT unit_index, barcode FROM receipt_unit WHERE receipt_id = $1 ORDER BY unit_index`,
      [id],
    );
    let attachmentRows: {
      id: string;
      kind: string;
      original_filename: string;
      content_type: string;
    }[] = [];
    try {
      const attachments = await pool.query<{
        id: string;
        kind: string;
        original_filename: string;
        content_type: string;
      }>(
        `SELECT id, kind, original_filename, content_type
         FROM receipt_attachment WHERE receipt_id = $1 ORDER BY kind, created_at`,
        [id],
      );
      attachmentRows = attachments.rows;
    } catch (e) {
      if (
        typeof e === "object" &&
        e !== null &&
        "code" in e &&
        (e as { code: string }).code === "42P01"
      ) {
        attachmentRows = [];
      } else {
        throw e;
      }
    }
    return NextResponse.json(
      { ...result.rows[0], units: units.rows, attachments: attachmentRows },
      { status: 200 },
    );
  } catch (error) {
    console.error("GET /api/receipts/[id]:", error);
    return NextResponse.json({ message: "Could not load receipt." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid receipt id." }, { status: 400 });
  }
  try {
    const body = (await request.json()) as Record<string, string | undefined>;
    const supplierId = body.supplierId?.trim();
    const billNumber = body.billNumber?.trim();
    const billDate = body.billDate?.trim();
    const receivedDate = body.receivedDate?.trim();
    const itemName = body.itemName?.trim();
    if (!supplierId || !billNumber || !billDate || !receivedDate || !itemName) {
      return NextResponse.json(
        { message: "Supplier, bill number, dates, and item name are required." },
        { status: 400 },
      );
    }
    const sup = await pool.query("SELECT id FROM supplier WHERE id = $1", [supplierId]);
    if (sup.rowCount === 0) {
      return NextResponse.json({ message: "Supplier not found." }, { status: 400 });
    }
    const qtyParsed = parseNum(body.itemQuantity);
    const unitCount = unitCountFromParsedQuantity(qtyParsed);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query<{ receipt_number: string }>(
        "UPDATE receipt SET supplier_id = $1, bill_number = $2, item_name = $3, item_quantity = $4, " +
          "item_serial_number = $5, bill_date = $6::date, received_date = $7::date, " +
          "delivery_address = $8, unit_price = $9, item_code = $10, item_part_number = $11 WHERE id = $12 " +
          "RETURNING id, receipt_number",
        [
          supplierId,
          billNumber,
          itemName,
          qtyParsed,
          body.itemSerialNumber?.trim() || null,
          billDate,
          receivedDate,
          body.deliveryAddress?.trim() || null,
          parseNum(body.unitPrice),
          body.itemCode?.trim() || null,
          body.itemPartNumber?.trim() || null,
          id,
        ],
      );
      if (result.rowCount === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json({ message: "Receipt not found." }, { status: 404 });
      }
      await syncReceiptUnits(client, id, result.rows[0].receipt_number, unitCount);
      await client.query("COMMIT");
      return NextResponse.json(result.rows[0], { status: 200 });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("PATCH /api/receipts/[id]:", error);
    return NextResponse.json({ message: "Could not update receipt." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid receipt id." }, { status: 400 });
  }
  try {
    const result = await pool.query("DELETE FROM receipt WHERE id = $1 RETURNING id", [id]);
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Receipt not found." }, { status: 404 });
    }
    await removeReceiptAttachmentsDir(id);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    if (pgFkViolation(error)) {
      return NextResponse.json(
        {
          message:
            "Cannot delete this receipt while issues or dependent records still reference it.",
        },
        { status: 409 },
      );
    }
    console.error("DELETE /api/receipts/[id]:", error);
    return NextResponse.json({ message: "Could not delete receipt." }, { status: 500 });
  }
}
