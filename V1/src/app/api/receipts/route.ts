import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import {
  isNonEmptyMultipartPart,
  persistReceiptAttachment,
  removeReceiptAttachmentsDir,
} from "@/lib/receipt-attachments";
import { RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL } from "@/lib/receipt-effective-qty-sql";
import { syncReceiptUnits, unitCountFromParsedQuantity } from "@/lib/receipt-units";
import { resolveReceiptTrace } from "@/lib/receipt-trace";

type ReceiptListRow = {
  id: string;
  supplier_id: string;
  bill_number: string;
  receipt_number: string;
  supplier_name: string;
  item_name: string;
  item_quantity: string | null;
  /** item_quantity minus sum of issue.qty for this receipt, floored at 0; null if receipt has no item_quantity */
  item_quantity_remaining: string | null;
  item_code: string | null;
  item_part_number: string | null;
  bill_date: string;
  received_date: string;
  barcode: string | null;
  attachment_count: number;
};

type ReceiptCreateFields = {
  supplierId: string;
  billNumber: string;
  billDate: string;
  receivedDate: string;
  deliveryAddress?: string;
  itemName: string;
  itemQuantity?: string;
  itemSerialNumber?: string;
  unitPrice?: string;
  itemCode?: string;
  itemPartNumber?: string;
  traceKind?: string;
  traceId?: string;
};

const RECEIPT_LIST_SQL_BASE =
  `SELECT r.id,
          r.supplier_id,
          r.bill_number,
          r.receipt_number,
          s.name AS supplier_name,
          r.item_name,
          (${RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL})::text AS item_quantity,
          CASE
            WHEN (${RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL}) = 0 THEN NULL
            ELSE (
              GREATEST(
                (${RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL}) - COALESCE(
                  (SELECT SUM(i.qty) FROM issue i WHERE i.receipt_id = r.id),
                  0
                ),
                0
              )
            )::text
          END AS item_quantity_remaining,
          r.item_code,
          r.item_part_number,
          r.bill_date::text AS bill_date,
          r.received_date::text AS received_date,
          (SELECT ru.barcode FROM receipt_unit ru
           WHERE ru.receipt_id = r.id ORDER BY ru.unit_index ASC LIMIT 1) AS barcode`;

export async function GET() {
  try {
    const result = await pool.query<ReceiptListRow>(
      `${RECEIPT_LIST_SQL_BASE},
              COALESCE(
                (SELECT COUNT(*)::int FROM receipt_attachment ra WHERE ra.receipt_id = r.id),
                0
              ) AS attachment_count
       FROM receipt r
       JOIN supplier s ON s.id = r.supplier_id
       ORDER BY r.created_at DESC
       LIMIT 500`,
    );
    return NextResponse.json({ receipts: result.rows }, { status: 200 });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: string }).code === "42P01"
    ) {
      try {
        const fallback = await pool.query<
          Omit<ReceiptListRow, "attachment_count"> & { attachment_count?: number }
        >(
          `${RECEIPT_LIST_SQL_BASE}
       FROM receipt r
       JOIN supplier s ON s.id = r.supplier_id
       ORDER BY r.created_at DESC
       LIMIT 500`,
        );
        const receipts: ReceiptListRow[] = fallback.rows.map((r) => ({
          ...r,
          attachment_count: 0,
        }));
        return NextResponse.json({ receipts }, { status: 200 });
      } catch (e) {
        console.error("GET /api/receipts (fallback):", e);
      }
    }
    console.error("GET /api/receipts:", error);
    return NextResponse.json({ message: "Could not load receipts." }, { status: 500 });
  }
}

function parseNum(value: string | undefined): number | null {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  const n = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

async function readReceiptCreatePayload(request: Request): Promise<{
  fields: ReceiptCreateFields;
  productFiles: File[];
  installationFiles: File[];
}> {
  const ct = request.headers.get("content-type") ?? "";
  if (ct.includes("multipart/form-data")) {
    const fd = await request.formData();
    const g = (k: string) => {
      const v = fd.get(k);
      if (v == null) {
        return undefined;
      }
      const s = String(v).trim();
      return s === "" ? undefined : s;
    };
    return {
      fields: {
        supplierId: g("supplierId") ?? "",
        billNumber: g("billNumber") ?? "",
        billDate: g("billDate") ?? "",
        receivedDate: g("receivedDate") ?? "",
        deliveryAddress: g("deliveryAddress"),
        itemName: g("itemName") ?? "",
        itemQuantity: g("itemQuantity"),
        itemSerialNumber: g("itemSerialNumber"),
        unitPrice: g("unitPrice"),
        itemCode: g("itemCode"),
        itemPartNumber: g("itemPartNumber"),
        traceKind: g("traceKind"),
        traceId: g("traceId"),
      },
      productFiles: fd.getAll("productAttachments").filter(isNonEmptyMultipartPart),
      installationFiles: fd.getAll("installationAttachments").filter(isNonEmptyMultipartPart),
    };
  }
  const body = (await request.json()) as Record<string, string | undefined>;
  return {
    fields: {
      supplierId: body.supplierId?.trim() ?? "",
      billNumber: body.billNumber?.trim() ?? "",
      billDate: body.billDate?.trim() ?? "",
      receivedDate: body.receivedDate?.trim() ?? "",
      deliveryAddress: body.deliveryAddress?.trim(),
      itemName: body.itemName?.trim() ?? "",
      itemQuantity: body.itemQuantity?.trim(),
      itemSerialNumber: body.itemSerialNumber?.trim(),
      unitPrice: body.unitPrice?.trim(),
      itemCode: body.itemCode?.trim(),
      itemPartNumber: body.itemPartNumber?.trim(),
      traceKind: body.traceKind?.trim(),
      traceId: body.traceId?.trim(),
    },
    productFiles: [],
    installationFiles: [],
  };
}

export async function POST(request: Request) {
  let cleanupReceiptId: string | null = null;
  try {
    const { fields: body, productFiles, installationFiles } = await readReceiptCreatePayload(request);

    const supplierId = body.supplierId;
    const billNumber = body.billNumber;
    const billDate = body.billDate;
    const receivedDate = body.receivedDate;
    const itemName = body.itemName;

    if (!supplierId || !billNumber || !billDate || !receivedDate || !itemName) {
      return NextResponse.json(
        { message: "Supplier, bill number, dates, and item name are required." },
        { status: 400 },
      );
    }

    const sup = await pool.query(`SELECT id FROM supplier WHERE id = $1`, [supplierId]);
    if (sup.rowCount === 0) {
      return NextResponse.json({ message: "Supplier not found." }, { status: 400 });
    }

    const traceResolved = await resolveReceiptTrace(body.traceKind, body.traceId);
    if (!traceResolved.ok) {
      return NextResponse.json({ message: traceResolved.message }, { status: traceResolved.status });
    }
    const trace = traceResolved.trace;

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const noRes = await client.query<{ n: string }>(
        `SELECT 'RCP-' || nextval('tracebar_receipt_seq')::text AS n`,
      );
      const receiptNumber = noRes.rows[0].n;

      const qtyParsed = parseNum(body.itemQuantity);
      const result = await client.query<{ id: string; receipt_number: string }>(
        `INSERT INTO receipt (
          supplier_id, bill_number, receipt_number, item_name, item_quantity, item_serial_number,
          bill_date, received_date, delivery_address, unit_price, item_code, item_part_number,
          trace_kind, trace_product_id, trace_node_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10, $11, $12, $13, $14, $15)
        RETURNING id, receipt_number`,
        [
          supplierId,
          billNumber,
          receiptNumber,
          itemName,
          qtyParsed,
          body.itemSerialNumber?.trim() || null,
          billDate,
          receivedDate,
          body.deliveryAddress?.trim() || null,
          parseNum(body.unitPrice),
          body.itemCode?.trim() || null,
          body.itemPartNumber?.trim() || null,
          trace?.traceKind ?? null,
          trace?.traceProductId ?? null,
          trace?.traceNodeId ?? null,
        ],
      );
      const row = result.rows[0];
      cleanupReceiptId = row.id;

      const unitCount = unitCountFromParsedQuantity(qtyParsed);
      await syncReceiptUnits(client, row.id, row.receipt_number, unitCount);

      for (const f of productFiles) {
        await persistReceiptAttachment(client, row.id, "product", f);
      }
      for (const f of installationFiles) {
        await persistReceiptAttachment(client, row.id, "installation", f);
      }

      const unitsRes = await client.query<{ barcode: string; unit_index: number }>(
        `SELECT unit_index, barcode FROM receipt_unit WHERE receipt_id = $1 ORDER BY unit_index`,
        [row.id],
      );
      await client.query("COMMIT");
      cleanupReceiptId = null;
      return NextResponse.json(
        {
          id: row.id,
          receiptNumber: row.receipt_number,
          unitBarcodes: unitsRes.rows.map((u) => u.barcode),
          units: unitsRes.rows,
        },
        { status: 201 },
      );
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (error: unknown) {
    if (cleanupReceiptId) {
      await removeReceiptAttachmentsDir(cleanupReceiptId).catch(() => {});
    }
    console.error("POST /api/receipts:", error);
    if (error instanceof Error && error.message === "FILE_TOO_LARGE") {
      return NextResponse.json(
        { message: `Each attachment must be under ${Math.floor(20)} MB.` },
        { status: 413 },
      );
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: string }).code === "23505"
    ) {
      return NextResponse.json(
        { message: "Receipt number already exists. Retry save." },
        { status: 409 },
      );
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: string }).code === "42703"
    ) {
      return NextResponse.json(
        {
          message:
            "Receipt trace columns are missing. Run: npm run db:product-item-code-receipt-trace (with .env.local).",
        },
        { status: 503 },
      );
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: string }).code === "42P01"
    ) {
      return NextResponse.json(
        {
          message:
            "Database is missing table receipt_attachment. Run database/migration-receipt-attachments.sql.",
        },
        { status: 500 },
      );
    }
    return NextResponse.json({ message: "Could not save receipt." }, { status: 500 });
  }
}
