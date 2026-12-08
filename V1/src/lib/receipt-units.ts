import type { PoolClient } from "pg";
import { ean13ForReceiptUnit } from "./ean13";

export const MAX_RECEIPT_UNITS = 10_000;

/** Whole units only; invalid or missing quantity defaults to one labeled unit. */
export function unitCountFromParsedQuantity(q: number | null): number {
  if (q === null || !Number.isFinite(q) || q <= 0) {
    return 1;
  }
  const n = Math.floor(q);
  return Math.min(Math.max(1, n), MAX_RECEIPT_UNITS);
}

/**
 * Ensures receipt_unit rows match the desired count: indices 1..n, unique EAN-13 barcodes per unit.
 * Each code encodes receipt number + unit index (see `ean13ForReceiptUnit`). Call inside an open transaction.
 */
export async function syncReceiptUnits(
  client: PoolClient,
  receiptId: string,
  receiptNumber: string,
  desiredCount: number,
): Promise<void> {
  const safeDesired = Math.min(Math.max(1, desiredCount), MAX_RECEIPT_UNITS);

  await client.query(
    `DELETE FROM receipt_unit WHERE receipt_id = $1 AND unit_index > $2`,
    [receiptId, safeDesired],
  );

  const maxRes = await client.query<{ m: number }>(
    `SELECT COALESCE(MAX(unit_index), 0)::int AS m FROM receipt_unit WHERE receipt_id = $1`,
    [receiptId],
  );
  const currentMax = maxRes.rows[0]?.m ?? 0;

  for (let i = currentMax + 1; i <= safeDesired; i++) {
    const barcode = ean13ForReceiptUnit(receiptNumber, i);
    await client.query(
      `INSERT INTO receipt_unit (receipt_id, unit_index, barcode) VALUES ($1, $2, $3)`,
      [receiptId, i, barcode],
    );
  }
}
