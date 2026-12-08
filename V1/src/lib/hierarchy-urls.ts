import type { Pool, PoolClient } from "pg";
import { parseUrlsInput } from "@/lib/url-utils";
import { isMissingColumn } from "@/lib/product-node-db";

type Db = Pool | PoolClient;

export { parseUrlsInput };

export type UrlRow = { url: string; sort_order: number };

async function tableExists(db: Db, table: string): Promise<boolean> {
  const r = await db.query<{ reg: string | null }>(
    `SELECT to_regclass($1) AS reg`,
    [`public.${table}`],
  );
  return r.rows[0]?.reg != null;
}

export async function listProductUrls(db: Db, productId: string): Promise<string[]> {
  if (!(await tableExists(db, "product_record_url"))) {
    return [];
  }
  const r = await db.query<UrlRow>(
    `SELECT url, sort_order FROM product_record_url
     WHERE product_id = $1
     ORDER BY sort_order ASC, url ASC`,
    [productId],
  );
  return r.rows.map((row) => row.url);
}

export async function listNodeUrls(db: Db, nodeId: string): Promise<string[]> {
  if (await tableExists(db, "product_node_url")) {
    const r = await db.query<UrlRow>(
      `SELECT url, sort_order FROM product_node_url
       WHERE node_id = $1
       ORDER BY sort_order ASC, url ASC`,
      [nodeId],
    );
    return r.rows.map((row) => row.url);
  }
  try {
    const legacy = await db.query<{ url: string | null }>(
      `SELECT url FROM product_node WHERE id = $1`,
      [nodeId],
    );
    const u = legacy.rows[0]?.url?.trim();
    return u ? [u] : [];
  } catch (error) {
    if (isMissingColumn(error)) {
      return [];
    }
    throw error;
  }
}

export async function replaceProductUrls(db: Db, productId: string, urls: string[]): Promise<void> {
  if (!(await tableExists(db, "product_record_url"))) {
    return;
  }
  await db.query(`DELETE FROM product_record_url WHERE product_id = $1`, [productId]);
  for (let i = 0; i < urls.length; i++) {
    await db.query(
      `INSERT INTO product_record_url (product_id, url, sort_order) VALUES ($1, $2, $3)`,
      [productId, urls[i], i],
    );
  }
}

export async function replaceNodeUrls(db: Db, nodeId: string, urls: string[]): Promise<void> {
  if (await tableExists(db, "product_node_url")) {
    await db.query(`DELETE FROM product_node_url WHERE node_id = $1`, [nodeId]);
    for (let i = 0; i < urls.length; i++) {
      await db.query(
        `INSERT INTO product_node_url (node_id, url, sort_order) VALUES ($1, $2, $3)`,
        [nodeId, urls[i], i],
      );
    }
    return;
  }
  try {
    const legacyUrl = urls[0] ?? null;
    await db.query(`UPDATE product_node SET url = $1, updated_at = now() WHERE id = $2`, [
      legacyUrl,
      nodeId,
    ]);
  } catch (error) {
    if (!isMissingColumn(error)) {
      throw error;
    }
  }
}
