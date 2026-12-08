import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL } from "@/lib/receipt-effective-qty-sql";

type StockStatementRow = {
  receipt_id: string;
  receipt_number: string;
  bill_date: string;
  supplier_name: string;
  item_name: string;
  item_code: string | null;
  received_qty: string;
  withdrawal_qty: string;
  balance_qty: string;
  unit_price: string | null;
  item_value: string;
};

const AS_ON_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  const asOn = new URL(request.url).searchParams.get("asOn")?.trim() ?? "";
  if (!AS_ON_RE.test(asOn)) {
    return NextResponse.json(
      { message: "Query parameter asOn is required (format YYYY-MM-DD)." },
      { status: 400 },
    );
  }

  try {
    const result = await pool.query<StockStatementRow>(
      `WITH base AS (
         SELECT
           r.id,
           r.receipt_number,
           r.bill_date::text AS bill_date,
           s.name AS supplier_name,
           r.item_name,
           r.item_code,
           (${RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL}) AS received_qty,
           COALESCE((
             SELECT SUM(i.qty)
             FROM issue i
             WHERE i.receipt_id = r.id
               AND i.issue_date <= $1::date
           ), 0)::numeric AS withdrawal_qty,
           r.unit_price
         FROM receipt r
         JOIN supplier s ON s.id = r.supplier_id
         WHERE r.bill_date <= $1::date
       )
       SELECT
         id::text AS receipt_id,
         receipt_number,
         bill_date,
         supplier_name,
         item_name,
         item_code,
         received_qty::text AS received_qty,
         withdrawal_qty::text AS withdrawal_qty,
         GREATEST(received_qty - withdrawal_qty, 0)::text AS balance_qty,
         unit_price::text AS unit_price,
         (GREATEST(received_qty - withdrawal_qty, 0) * COALESCE(unit_price, 0))::text AS item_value
       FROM base
       ORDER BY bill_date ASC, receipt_number ASC`,
      [asOn],
    );

    let totalValue = 0;
    const rows = result.rows.map((row) => {
      const v = Number(row.item_value);
      if (Number.isFinite(v)) {
        totalValue += v;
      }
      return {
        receiptId: row.receipt_id,
        receiptNumber: row.receipt_number,
        billDate: row.bill_date,
        supplier: row.supplier_name,
        itemName: row.item_name,
        itemCode: row.item_code ?? null,
        receivedQty: row.received_qty,
        withdrawalQty: row.withdrawal_qty,
        balanceQty: row.balance_qty,
        unitPrice: row.unit_price,
        itemValue: row.item_value,
      };
    });

    return NextResponse.json(
      {
        asOn,
        rows,
        totalValue: String(totalValue),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("GET /api/reports/stock-statement:", error);
    return NextResponse.json({ message: "Could not load stock statement." }, { status: 500 });
  }
}
