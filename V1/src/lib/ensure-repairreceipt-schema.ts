import type { PoolClient } from "pg";
import { pool } from "@/lib/db";

/** Adds extended form columns when missing (older DBs may predate init.sql ALTERs). */
const ALTER_REPAIRRECEIPT_EXTENDED = `
ALTER TABLE repairreceipt
  ADD COLUMN IF NOT EXISTS supplier VARCHAR(200),
  ADD COLUMN IF NOT EXISTS receipt_ref VARCHAR(80),
  ADD COLUMN IF NOT EXISTS problem_description TEXT,
  ADD COLUMN IF NOT EXISTS delivery_address TEXT,
  ADD COLUMN IF NOT EXISTS item_part_number VARCHAR(120),
  ADD COLUMN IF NOT EXISTS item_serial_number VARCHAR(120),
  ADD COLUMN IF NOT EXISTS barcode VARCHAR(120),
  ADD COLUMN IF NOT EXISTS issue_qty NUMERIC(18, 4),
  ADD COLUMN IF NOT EXISTS repair_qty NUMERIC(18, 4),
  ADD COLUMN IF NOT EXISTS comments TEXT,
  ADD COLUMN IF NOT EXISTS document_date DATE
`;

export async function ensureRepairReceiptExtendedColumns(client?: PoolClient): Promise<void> {
  if (client) {
    await client.query(ALTER_REPAIRRECEIPT_EXTENDED);
    return;
  }
  await pool.query(ALTER_REPAIRRECEIPT_EXTENDED);
}
