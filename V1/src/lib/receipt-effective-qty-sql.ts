/**
 * Postgres fragment: received quantity for receipt row `r`.
 * Create/sync uses at least one `receipt_unit` when quantity is blank or non-positive,
 * so balance must use GREATEST(item_quantity, unit count), not `item_quantity` alone.
 */
export const RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL = `GREATEST(
  COALESCE(r.item_quantity, 0)::numeric,
  (SELECT COUNT(*)::numeric FROM receipt_unit ru WHERE ru.receipt_id = r.id)
)`;
