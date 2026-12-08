import type { Pool, PoolClient } from "pg";
import { pool } from "@/lib/db";

/** Non-returnable passes omit return date; column must allow NULL on older DBs. */
const ALTER_RETURN_DATE_NULLABLE = `ALTER TABLE gate_pass ALTER COLUMN return_date DROP NOT NULL`;

function pgCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === code
  );
}

async function gatePassTableExists(executor: Pool | PoolClient): Promise<boolean> {
  const r = await executor.query<{ exists: boolean }>(
    `SELECT to_regclass('public.gate_pass') IS NOT NULL AS exists`,
  );
  return Boolean(r.rows[0]?.exists);
}

export async function ensureGatePassReturnDateNullable(client?: PoolClient): Promise<void> {
  const executor: Pool | PoolClient = client ?? pool;
  try {
    if (!(await gatePassTableExists(executor))) {
      return;
    }
    await executor.query(ALTER_RETURN_DATE_NULLABLE);
  } catch (e) {
    if (pgCode(e, "42P01")) {
      return;
    }
    throw e;
  }
}

/** Adds approval workflow column on older databases; existing rows become approved, new rows default to pending. */
export async function ensureGatePassApprovalStatus(client?: PoolClient): Promise<void> {
  const executor: Pool | PoolClient = client ?? pool;
  try {
    if (!(await gatePassTableExists(executor))) {
      return;
    }
    await executor.query(`ALTER TABLE gate_pass ADD COLUMN IF NOT EXISTS approval_status VARCHAR(32)`);
    await executor.query(`UPDATE gate_pass SET approval_status = 'approved' WHERE approval_status IS NULL`);
    await executor.query(`ALTER TABLE gate_pass ALTER COLUMN approval_status SET DEFAULT 'pending'`);
    await executor.query(`ALTER TABLE gate_pass ALTER COLUMN approval_status SET NOT NULL`);
  } catch (e) {
    if (pgCode(e, "42P01")) {
      return;
    }
    throw e;
  }
}
