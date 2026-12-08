import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isUuid } from "@/lib/id-validation";
import { ensureRepairReceiptExtendedColumns } from "@/lib/ensure-repairreceipt-schema";

function parseNum(value: string | undefined): number | null {
  if (value === undefined || String(value).trim() === "") {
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
    return NextResponse.json({ message: "Invalid id." }, { status: 400 });
  }
  try {
    await ensureRepairReceiptExtendedColumns();
    const sql =
      "SELECT rr.id, rr.repair_id, rr.ref_no, rr.received_date::text AS received_date, rr.received_qty, " +
      "rr.item_name, rr.supplier, rr.receipt_ref, rr.problem_description, rr.delivery_address, " +
      "rr.item_part_number, rr.item_serial_number, rr.barcode, rr.issue_qty, rr.repair_qty, " +
      "rr.comments, rr.document_date::text AS document_date, rep.repair_number, r.item_code " +
      "FROM repairreceipt rr " +
      "JOIN repair rep ON rep.id = rr.repair_id " +
      "JOIN issue i ON i.id = rep.issue_id " +
      "JOIN receipt r ON r.id = i.receipt_id " +
      "WHERE rr.id = $1";
    const result = await pool.query(sql, [id]);
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Repair receipt not found." }, { status: 404 });
    }
    return NextResponse.json(result.rows[0], { status: 200 });
  } catch (error) {
    console.error("GET /api/repair-receipts/[id]:", error);
    return NextResponse.json({ message: "Could not load record." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid id." }, { status: 400 });
  }
  try {
    const body = (await request.json()) as Record<string, string | undefined>;
    const receivedDate = body.receivedDate?.trim();
    const receivedQty = parseNum(body.receivedQty ?? "");
    if (!receivedDate || receivedQty === null) {
      return NextResponse.json(
        { message: "Received date and received quantity are required." },
        { status: 400 },
      );
    }
    await ensureRepairReceiptExtendedColumns();
    const result = await pool.query(
      "UPDATE repairreceipt SET received_date = $1::date, received_qty = $2, item_name = $3, " +
        "supplier = $4, receipt_ref = $5, problem_description = $6, delivery_address = $7, " +
        "item_part_number = $8, item_serial_number = $9, barcode = $10, issue_qty = $11, " +
        "repair_qty = $12, comments = $13, document_date = $14::date WHERE id = $15 RETURNING id, ref_no",
      [
        receivedDate,
        receivedQty,
        body.itemName?.trim() || null,
        body.supplier?.trim() || null,
        body.receiptRef?.trim() || null,
        body.problemDescription?.trim() || null,
        body.deliveryAddress?.trim() || null,
        body.itemPartNumber?.trim() || null,
        body.itemSerialNumber?.trim() || null,
        body.barcode?.trim() || null,
        parseNum(body.issueQuantity),
        parseNum(body.repairQuantity),
        body.comments?.trim() || null,
        body.documentDate?.trim() || null,
        id,
      ],
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Repair receipt not found." }, { status: 404 });
    }
    return NextResponse.json(result.rows[0], { status: 200 });
  } catch (error) {
    console.error("PATCH /api/repair-receipts/[id]:", error);
    return NextResponse.json({ message: "Could not update record." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid id." }, { status: 400 });
  }
  try {
    const result = await pool.query("DELETE FROM repairreceipt WHERE id = $1 RETURNING id", [id]);
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Repair receipt not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("DELETE /api/repair-receipts/[id]:", error);
    return NextResponse.json({ message: "Could not delete record." }, { status: 500 });
  }
}
