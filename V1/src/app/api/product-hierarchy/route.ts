import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { listProductNodes, type ProductNodeRow } from "@/lib/product-node-db";

type ProductRow = {
  id: string;
  part_number: string;
  name: string;
  item_code?: string | null;
  description: string | null;
  nsn: string | null;
  cage_code: string | null;
  program: string | null;
  revision: string | null;
  applicability: string | null;
  end_item: boolean;
  status: string;
};

type NodeRow = ProductNodeRow;

export type HierarchyNodePayload = {
  kind: "product" | "node";
  id: string;
  productId: string;
  parentId?: string;
  depth: number;
  label: string;
  subtitle: string | null;
  badge: string | null;
  record: Record<string, unknown>;
  children: HierarchyNodePayload[];
};

function productRecord(p: ProductRow) {
  return {
    itemCode: p.item_code ?? null,
    partNumber: p.part_number,
    name: p.name,
    description: p.description,
    nsn: p.nsn,
    cageCode: p.cage_code,
    program: p.program,
    revision: p.revision,
    applicability: p.applicability,
    endItem: p.end_item,
    status: p.status,
  };
}

function nodeRecord(n: NodeRow, urls: string[]) {
  const dto = {
    itemCode: n.item_code ?? null,
    code: n.code,
    name: n.name,
    partNumber: n.part_number ?? null,
    urls,
    notes: n.notes,
  };
  return dto;
}

async function loadNodeUrlsMap(db: typeof pool): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  try {
    const r = await db.query<{ node_id: string; url: string; sort_order: number }>(
      `SELECT node_id, url, sort_order FROM product_node_url ORDER BY node_id, sort_order ASC`,
    );
    for (const row of r.rows) {
      const list = map.get(row.node_id) ?? [];
      list.push(row.url);
      map.set(row.node_id, list);
    }
  } catch {
    /* table may not exist yet */
  }
  return map;
}

function buildNodeChildren(
  parentKey: string,
  productId: string,
  depth: number,
  nodesByParent: Map<string, NodeRow[]>,
  nodeUrls: Map<string, string[]>,
): HierarchyNodePayload[] {
  const siblings = nodesByParent.get(parentKey) ?? [];
  return siblings.map((n) => {
    const legacyUrl = n.url?.trim();
    const urls = nodeUrls.get(n.id) ?? (legacyUrl ? [legacyUrl] : []);
    return {
      kind: "node" as const,
      id: n.id,
      productId: n.product_id,
      parentId: n.parent_node_id ?? productId,
      depth,
      label: n.code,
      subtitle: n.name,
      badge: `L${depth}`,
      record: nodeRecord(n, urls),
      children: buildNodeChildren(n.id, productId, depth + 1, nodesByParent, nodeUrls),
    };
  });
}

function buildTree(
  productRows: ProductRow[],
  nodeRows: NodeRow[],
  nodeUrls: Map<string, string[]>,
): HierarchyNodePayload[] {
  const nodesByParent = new Map<string, NodeRow[]>();
  for (const n of nodeRows) {
    const key = n.parent_node_id ?? n.product_id;
    const list = nodesByParent.get(key) ?? [];
    list.push(n);
    nodesByParent.set(key, list);
  }

  return productRows.map((p) => ({
    kind: "product" as const,
    id: p.id,
    productId: p.id,
    depth: 0,
    label: p.part_number,
    subtitle: p.name,
    badge: p.status,
    record: productRecord(p),
    children: buildNodeChildren(p.id, p.id, 1, nodesByParent, nodeUrls),
  }));
}

export async function GET() {
  try {
    const [products, nodeRows, nodeUrls] = await Promise.all([
      pool.query<ProductRow>(
        `SELECT id, item_code, part_number, name, description, nsn, cage_code, program, revision, applicability, end_item, status
         FROM product_record
         ORDER BY part_number ASC`,
      ),
      listProductNodes(pool),
      loadNodeUrlsMap(pool),
    ]);

    return NextResponse.json({ tree: buildTree(products.rows, nodeRows, nodeUrls) }, { status: 200 });
  } catch (error: unknown) {
    const code = typeof error === "object" && error !== null && "code" in error ? (error as { code: string }).code : "";
    if (code === "42703") {
      try {
        const [products, nodes] = await Promise.all([
          pool.query<ProductRow>(
            `SELECT id, part_number, name, description, nsn, cage_code, program, revision, applicability, end_item, status
             FROM product_record
             ORDER BY part_number ASC`,
          ),
          pool.query<NodeRow>(
            `SELECT id, product_id, parent_node_id, code, name, notes
             FROM product_node
             ORDER BY code ASC`,
          ),
        ]);
        return NextResponse.json({ tree: buildTree(products.rows, nodes.rows, new Map()) }, { status: 200 });
      } catch (e) {
        console.error("GET /api/product-hierarchy (legacy fallback):", e);
      }
    }
    if (code === "42P01") {
      return NextResponse.json(
        {
          message:
            "Product tables are not installed. Run: npm run db:product-hierarchy && npm run db:product-node-tree (with .env.local configured).",
          tree: [],
        },
        { status: 503 },
      );
    }
    console.error("GET /api/product-hierarchy:", error);
    return NextResponse.json({ message: "Could not load product hierarchy." }, { status: 500 });
  }
}
