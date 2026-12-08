import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import {
  persistHierarchyAttachmentsFromFormData,
  removeHierarchyAttachmentsDir,
} from "@/lib/hierarchy-attachments";
import { parseUrlsInput, replaceProductUrls } from "@/lib/hierarchy-urls";
import { allocateHierarchyItemCode } from "@/lib/tracebar-product-codes";

function pgUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === "23505"
  );
}

function isMultipart(request: Request): boolean {
  return (request.headers.get("content-type") ?? "").includes("multipart/form-data");
}

export async function POST(request: Request) {
  let cleanupProductId: string | null = null;
  try {
    let partNumber: string | undefined;
    let name: string | undefined;
    let description: string | null = null;
    let urls: string[] = [];
    let formData: FormData | null = null;

    if (isMultipart(request)) {
      formData = await request.formData();
      partNumber = String(formData.get("partNumber") ?? "").trim();
      name = String(formData.get("name") ?? "").trim();
      const desc = String(formData.get("description") ?? "").trim();
      description = desc || null;
      urls = parseUrlsInput(formData.get("urls"));
    } else {
      const body = (await request.json()) as {
        partNumber?: string;
        name?: string;
        description?: string;
        urls?: unknown;
      };
      partNumber = body.partNumber?.trim();
      name = body.name?.trim();
      description = body.description?.trim() || null;
      urls = parseUrlsInput(body.urls);
    }

    if (!partNumber || !name) {
      return NextResponse.json({ message: "Product code and name are required." }, { status: 400 });
    }

    const client = await pool.connect();
    let productId: string;
    let itemCode: string;
    try {
      await client.query("BEGIN");
      const itemCodeVal = await allocateHierarchyItemCode(client, "product");
      const result = await client.query<{ id: string; item_code: string }>(
        `INSERT INTO product_record (
          part_number, name, description, end_item, status, item_code
        ) VALUES ($1, $2, $3, false, 'active', $4)
        RETURNING id, item_code`,
        [partNumber, name, description, itemCodeVal],
      );
      productId = result.rows[0].id;
      itemCode = result.rows[0].item_code;
      cleanupProductId = productId;

      await replaceProductUrls(client, productId, urls);
      if (formData) {
        await persistHierarchyAttachmentsFromFormData(client, { type: "product", id: productId }, formData);
      }

      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }

    return NextResponse.json({ id: productId, itemCode }, { status: 201 });
  } catch (error: unknown) {
    if (cleanupProductId) {
      await removeHierarchyAttachmentsDir({ type: "product", id: cleanupProductId }).catch(() => {});
    }
    if (pgUniqueViolation(error)) {
      return NextResponse.json(
        { message: "Another product already uses this part number." },
        { status: 409 },
      );
    }
    if (error instanceof Error && error.message === "FILE_TOO_LARGE") {
      return NextResponse.json(
        { message: "Each attachment must be under 20 MB." },
        { status: 413 },
      );
    }
    const code = typeof error === "object" && error !== null && "code" in error ? (error as { code: string }).code : "";
    if (code === "42703") {
      return NextResponse.json(
        {
          message:
            "Product item_code column is missing. Run: npm run db:product-item-code-receipt-trace (with .env.local).",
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
    console.error("POST /api/products:", error);
    return NextResponse.json({ message: "Could not save product." }, { status: 500 });
  }
}
