import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL } from "@/lib/receipt-effective-qty-sql";

type ReceiptSearchRow = {
  item_name: string;
  received_date: string;
  receipt_number: string;
  bill_number: string;
  bill_date: string;
  item_quantity: string | null;
  item_quantity_remaining: string | null;
  item_code: string | null;
  item_part_number: string | null;
  unit_price: string | null;
  total_cost: string | null;
  supplier_name: string;
  barcode: string;
};

type IssueSearchRow = {
  issue_date: string;
  qty: string;
};

type RepairSearchRow = {
  repair_number: string;
  document_date: string;
  qty: string | null;
};

type RepairReceiptSearchRow = {
  ref_no: string;
  received_date: string;
  received_qty: string;
};

function normalizeBarcode(raw: string | null): string | null {
  if (raw === null) {
    return null;
  }
  const t = raw.trim();
  return t.length > 0 ? t : null;
}

export async function GET(request: Request) {
  const barcode = normalizeBarcode(new URL(request.url).searchParams.get("barcode"));
  if (!barcode) {
    return NextResponse.json({ message: "Missing or empty barcode query parameter." }, { status: 400 });
  }

  try {
    const [receiptRes, issueRes, repairRes, rrRes] = await Promise.all([
      pool.query<ReceiptSearchRow>(
        `SELECT r.item_name,
                r.received_date::text AS received_date,
                r.receipt_number,
                r.bill_number,
                r.bill_date::text AS bill_date,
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
                r.unit_price::text AS unit_price,
                CASE
                  WHEN r.unit_price IS NOT NULL
                  THEN ((${RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL}) * r.unit_price)::text
                  ELSE NULL
                END AS total_cost,
                s.name AS supplier_name,
                ru.barcode
         FROM receipt_unit ru
         JOIN receipt r ON r.id = ru.receipt_id
         JOIN supplier s ON s.id = r.supplier_id
         WHERE ru.barcode = $1
         LIMIT 1`,
        [barcode],
      ),
      pool.query<IssueSearchRow>(
        `SELECT i.issue_date::text AS issue_date,
                i.qty::text AS qty
         FROM issue i
         WHERE i.barcode = $1
         ORDER BY i.created_at DESC
         LIMIT 1`,
        [barcode],
      ),
      pool.query<RepairSearchRow>(
        `SELECT rep.repair_number,
                rep.document_date::text AS document_date,
                COALESCE(rep.repair_quantity, rep.issue_quantity)::text AS qty
         FROM repair rep
         WHERE rep.barcode = $1
         ORDER BY rep.created_at DESC
         LIMIT 1`,
        [barcode],
      ),
      pool.query<RepairReceiptSearchRow>(
        `SELECT rr.ref_no,
                rr.received_date::text AS received_date,
                rr.received_qty::text AS received_qty
         FROM repairreceipt rr
         WHERE rr.barcode = $1
         ORDER BY rr.created_at DESC
         LIMIT 1`,
        [barcode],
      ),
    ]);

    const receipt = receiptRes.rows[0] ?? null;
    const issue = issueRes.rows[0] ?? null;
    const repair = repairRes.rows[0] ?? null;
    const repairReceipt = rrRes.rows[0] ?? null;

    return NextResponse.json(
      {
        barcode,
        receipt: receipt
          ? {
              itemName: receipt.item_name,
              date: receipt.received_date,
              quantity: receipt.item_quantity,
              unitCost: receipt.unit_price,
              totalCost: receipt.total_cost,
              supplier: receipt.supplier_name,
              receiptNumber: receipt.receipt_number,
              billNumber: receipt.bill_number,
              billDate: receipt.bill_date,
              itemCode: receipt.item_code,
              itemPartNumber: receipt.item_part_number,
              itemQuantityRemaining: receipt.item_quantity_remaining,
              barcode: receipt.barcode,
            }
          : null,
        issue: issue
          ? {
              date: issue.issue_date,
              quantity: issue.qty,
            }
          : null,
        repair: repair
          ? {
              docNo: repair.repair_number,
              docDate: repair.document_date,
              quantity: repair.qty,
            }
          : null,
        repairReceipt: repairReceipt
          ? {
              refNo: repairReceipt.ref_no,
              receivedOn: repairReceipt.received_date,
              receivedQty: repairReceipt.received_qty,
            }
          : null,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("GET /api/item-search:", error);
    return NextResponse.json({ message: "Could not search by barcode." }, { status: 500 });
  }
}
