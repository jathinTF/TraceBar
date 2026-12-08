import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isUuid } from "@/lib/id-validation";

const KINDS = ["product", "node", "ss", "lru", "sru"] as const;
type Kind = (typeof KINDS)[number];

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const kindRaw = searchParams.get("kind")?.trim();
  const id = searchParams.get("id")?.trim();
  if (!kindRaw || !id) {
    return NextResponse.json({ message: "Query parameters kind and id are required." }, { status: 400 });
  }
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid id." }, { status: 400 });
  }
  if (!KINDS.includes(kindRaw as Kind)) {
    return NextResponse.json({ message: "Invalid kind." }, { status: 400 });
  }
  const kind = kindRaw as Kind;

  try {
    if (kind === "product") {
      const r = await pool.query<{
        item_code: string;
        part_number: string;
        name: string;
      }>(`SELECT item_code, part_number, name FROM product_record WHERE id = $1`, [id]);
      if (r.rowCount === 0) {
        return NextResponse.json({ message: "Product not found." }, { status: 404 });
      }
      const row = r.rows[0];
      return NextResponse.json({
        kind: "product",
        id,
        itemCode: row.item_code,
        itemName: row.name?.trim() || row.part_number,
        itemPartNumber: row.part_number,
        itemSerialNumber: null as string | null,
      });
    }

    const r = await pool.query<{
      item_code: string;
      code: string;
      name: string | null;
    }>(`SELECT item_code, code, name FROM product_node WHERE id = $1`, [id]);
    if (r.rowCount === 0) {
      return NextResponse.json({ message: "Product tree node not found." }, { status: 404 });
    }
    const row = r.rows[0];
    return NextResponse.json({
      kind: "node",
      id,
      itemCode: row.item_code,
      itemName: row.name?.trim() || row.code,
      itemPartNumber: row.code,
      itemSerialNumber: null as string | null,
    });
  } catch (error: unknown) {
    const code = typeof error === "object" && error !== null && "code" in error ? (error as { code: string }).code : "";
    if (code === "42703") {
      return NextResponse.json(
        {
          message:
            "Master item_code columns are missing. Run: npm run db:product-item-code-receipt-trace (with .env.local).",
        },
        { status: 503 },
      );
    }
    if (code === "42P01") {
      return NextResponse.json(
        { message: "Product tables are missing. Run npm run db:product-hierarchy." },
        { status: 503 },
      );
    }
    console.error("GET /api/product-trace-context:", error);
    return NextResponse.json({ message: "Could not load trace context." }, { status: 500 });
  }
}
