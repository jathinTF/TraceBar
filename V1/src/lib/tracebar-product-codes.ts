import type { PoolClient } from "pg";

type DbQuery = Pick<PoolClient, "query">;

export type TraceHierarchyKind = "product" | "node";

/** Allocates next PRD-/NODE- code using the same sequences as the SQL migration. */
export async function allocateHierarchyItemCode(db: DbQuery, kind: TraceHierarchyKind): Promise<string> {
  let sql: string;
  switch (kind) {
    case "product":
      sql = `SELECT 'PRD-' || lpad(nextval('tracebar_product_item_code_seq')::text, 6, '0') AS c`;
      break;
    case "node":
      sql = `SELECT 'NODE-' || lpad(nextval('tracebar_product_node_item_code_seq')::text, 6, '0') AS c`;
      break;
    default: {
      const _exhaustive: never = kind;
      throw new Error(`Unexpected trace kind: ${_exhaustive}`);
    }
  }
  const r = await db.query<{ c: string }>(sql);
  return r.rows[0].c;
}
