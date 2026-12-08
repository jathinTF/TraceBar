import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL } from "@/lib/receipt-effective-qty-sql";

type StatsRow = {
  total_items: string;
  low_stock: string;
  recently_added: string;
  inventory_value: string | null;
  repairs_pending: string;
  repairs_completed: string;
};

type InventoryRow = {
  id: string;
  receipt_number: string;
  supplier_name: string;
  item_name: string;
  item_code: string | null;
  item_quantity_remaining: string | null;
  unit_price: string | null;
  received_date: string;
};

const REMAINING_EXPR = `CASE
  WHEN (${RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL}) = 0 THEN NULL
  ELSE GREATEST(
    (${RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL}) - COALESCE((SELECT SUM(i.qty) FROM issue i WHERE i.receipt_id = r.id), 0),
    0
  )
END`;

export async function GET() {
  try {
    const stats = await pool.query<StatsRow>(
      `SELECT
        (SELECT COUNT(*)::bigint FROM receipt)::text AS total_items,
        (SELECT COUNT(*)::bigint
         FROM receipt r
         WHERE ${REMAINING_EXPR} IS NOT NULL
           AND ${REMAINING_EXPR} > 0
           AND ${REMAINING_EXPR} <= 10
        )::text AS low_stock,
        (SELECT COUNT(*)::bigint
         FROM receipt r
         WHERE r.created_at >= NOW() - INTERVAL '30 days'
        )::text AS recently_added,
        (SELECT COALESCE(
          SUM(${REMAINING_EXPR} * COALESCE(r.unit_price, 0)),
          0
        )::text
         FROM receipt r
         WHERE (${RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL}) > 0
        ) AS inventory_value,
        (SELECT COUNT(*)::bigint
         FROM repair rep
         WHERE LOWER(TRIM(COALESCE(rep.status, ''))) <> 'closed'
        )::text AS repairs_pending,
        (SELECT COUNT(*)::bigint
         FROM repair rep
         WHERE LOWER(TRIM(COALESCE(rep.status, ''))) = 'closed'
        )::text AS repairs_completed`,
    );

    const items = await pool.query<InventoryRow>(
      `SELECT r.id,
              r.receipt_number,
              s.name AS supplier_name,
              r.item_name,
              r.item_code,
              (${REMAINING_EXPR})::text AS item_quantity_remaining,
              r.unit_price::text AS unit_price,
              r.received_date::text AS received_date
       FROM receipt r
       JOIN supplier s ON s.id = r.supplier_id
       ORDER BY r.created_at DESC
       LIMIT 100`,
    );

    const s = stats.rows[0];
    return NextResponse.json(
      {
        totalItems: Number(s.total_items) || 0,
        lowStock: Number(s.low_stock) || 0,
        recentlyAdded: Number(s.recently_added) || 0,
        inventoryValue: s.inventory_value ?? "0",
        repairsPending: Number(s.repairs_pending) || 0,
        repairsCompleted: Number(s.repairs_completed) || 0,
        inventoryItems: items.rows,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("GET /api/dashboard:", error);
    return NextResponse.json({ message: "Could not load dashboard." }, { status: 500 });
  }
}
