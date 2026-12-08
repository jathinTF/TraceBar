import type { Pool, PoolClient, QueryResult } from "pg";
import { listNodeUrls } from "@/lib/hierarchy-urls";

export function isMissingColumn(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === "42703"
  );
}

export type ProductNodeRow = {
  id: string;
  product_id: string;
  parent_node_id: string | null;
  code: string;
  name: string | null;
  part_number?: string | null;
  url?: string | null;
  notes: string | null;
  item_code?: string | null;
};

export type ProductNodeDto = {
  id: string;
  productId: string;
  parentNodeId: string | null;
  code: string;
  name: string;
  partNumber: string;
  urls: string[];
  description: string;
  itemCode: string | null;
};

export function productNodeToDto(row: ProductNodeRow, urls: string[] = []): ProductNodeDto {
  const legacyUrl = row.url?.trim();
  const resolvedUrls = urls.length > 0 ? urls : legacyUrl ? [legacyUrl] : [];
  return {
    id: row.id,
    productId: row.product_id,
    parentNodeId: row.parent_node_id,
    code: row.code,
    name: row.name ?? "",
    partNumber: row.part_number ?? "",
    urls: resolvedUrls,
    description: row.notes ?? "",
    itemCode: row.item_code ?? null,
  };
}

export async function getProductNodeDto(db: Db, id: string): Promise<ProductNodeDto | null> {
  const row = await getProductNodeById(db, id);
  if (!row) {
    return null;
  }
  const urls = await listNodeUrls(db, id);
  return productNodeToDto(row, urls);
}

type Db = Pool | PoolClient;

const LIST_NODE_SELECTS = [
  `SELECT id, product_id, parent_node_id, item_code, code, name, part_number, url, notes
   FROM product_node ORDER BY code ASC`,
  `SELECT id, product_id, parent_node_id, item_code, code, name, part_number, notes
   FROM product_node ORDER BY code ASC`,
  `SELECT id, product_id, parent_node_id, item_code, code, name, url, notes
   FROM product_node ORDER BY code ASC`,
  `SELECT id, product_id, parent_node_id, item_code, code, name, notes
   FROM product_node ORDER BY code ASC`,
  `SELECT id, product_id, parent_node_id, code, name, part_number, url, notes
   FROM product_node ORDER BY code ASC`,
  `SELECT id, product_id, parent_node_id, code, name, notes
   FROM product_node ORDER BY code ASC`,
];

const ONE_NODE_SELECTS = [
  `SELECT id, product_id, parent_node_id, item_code, code, name, part_number, url, notes
   FROM product_node WHERE id = $1`,
  `SELECT id, product_id, parent_node_id, item_code, code, name, part_number, notes
   FROM product_node WHERE id = $1`,
  `SELECT id, product_id, parent_node_id, item_code, code, name, url, notes
   FROM product_node WHERE id = $1`,
  `SELECT id, product_id, parent_node_id, item_code, code, name, notes
   FROM product_node WHERE id = $1`,
  `SELECT id, product_id, parent_node_id, code, name, part_number, url, notes
   FROM product_node WHERE id = $1`,
  `SELECT id, product_id, parent_node_id, code, name, notes
   FROM product_node WHERE id = $1`,
];

async function queryFirstMatch<T extends ProductNodeRow>(
  db: Db,
  selects: string[],
  params: unknown[] = [],
): Promise<QueryResult<T> | null> {
  let lastError: unknown;
  for (const sql of selects) {
    try {
      return await db.query<T>(sql, params);
    } catch (error) {
      if (!isMissingColumn(error)) {
        throw error;
      }
      lastError = error;
    }
  }
  if (lastError) {
    throw lastError;
  }
  return null;
}

export async function listProductNodes(db: Db): Promise<ProductNodeRow[]> {
  const result = await queryFirstMatch<ProductNodeRow>(db, LIST_NODE_SELECTS);
  return result?.rows ?? [];
}

export async function getProductNodeById(db: Db, id: string): Promise<ProductNodeRow | null> {
  const result = await queryFirstMatch<ProductNodeRow>(db, ONE_NODE_SELECTS, [id]);
  if (!result || result.rowCount === 0) {
    return null;
  }
  return result.rows[0];
}
