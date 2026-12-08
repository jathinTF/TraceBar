import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { listHierarchyAttachments } from "@/lib/hierarchy-attachments";
import { listProductUrls, parseUrlsInput, replaceProductUrls } from "@/lib/hierarchy-urls";
import { isUuid, pgFkViolation } from "@/lib/id-validation";

function pgUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === "23505"
  );
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid product id." }, { status: 400 });
  }
  try {
    const result = await pool.query(
      `SELECT id,
              part_number,
              name,
              description,
              nsn,
              cage_code,
              program,
              revision,
              applicability,
              end_item,
              status,
              item_code
       FROM product_record WHERE id = $1`,
      [id],
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Product not found." }, { status: 404 });
    }
    const r = result.rows[0] as Record<string, unknown>;
    const productId = String(r.id);
    const [urls, attachments] = await Promise.all([
      listProductUrls(pool, productId),
      listHierarchyAttachments(pool, { type: "product", id: productId }),
    ]);
    return NextResponse.json(
      {
        id: r.id,
        partNumber: r.part_number,
        name: r.name,
        description: r.description,
        nsn: r.nsn,
        cageCode: r.cage_code,
        program: r.program,
        revision: r.revision,
        applicability: r.applicability,
        endItem: r.end_item,
        status: r.status,
        itemCode: r.item_code ?? null,
        urls,
        attachments: attachments.map((a) => ({
          id: a.id,
          originalFilename: a.original_filename,
          contentType: a.content_type,
          createdAt: a.created_at,
        })),
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    const code = typeof error === "object" && error !== null && "code" in error ? (error as { code: string }).code : "";
    if (code === "42703") {
      try {
        const result = await pool.query(
          `SELECT id,
                  part_number,
                  name,
                  description,
                  nsn,
                  cage_code,
                  program,
                  revision,
                  applicability,
                  end_item,
                  status
           FROM product_record WHERE id = $1`,
          [id],
        );
        if (result.rowCount === 0) {
          return NextResponse.json({ message: "Product not found." }, { status: 404 });
        }
        const r = result.rows[0] as Record<string, unknown>;
        return NextResponse.json(
          {
            id: r.id,
            partNumber: r.part_number,
            name: r.name,
            description: r.description,
            nsn: r.nsn,
            cageCode: r.cage_code,
            program: r.program,
            revision: r.revision,
            applicability: r.applicability,
            endItem: r.end_item,
            status: r.status,
            itemCode: null,
          },
          { status: 200 },
        );
      } catch (e) {
        console.error("GET /api/products/[id] (fallback):", e);
      }
    }
    console.error("GET /api/products/[id]:", error);
    return NextResponse.json({ message: "Could not load product." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid product id." }, { status: 400 });
  }
  try {
    const body = (await request.json()) as {
      partNumber?: string;
      name?: string;
      description?: string;
      urls?: unknown;
    };

    const partNumber = body.partNumber?.trim();
    const name = body.name?.trim();
    if (!partNumber || !name) {
      return NextResponse.json({ message: "Product code and name are required." }, { status: 400 });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `UPDATE product_record SET
          part_number = $1,
          name = $2,
          description = $3,
          updated_at = now()
         WHERE id = $4
         RETURNING id`,
        [partNumber, name, body.description?.trim() || null, id],
      );
      if (result.rowCount === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json({ message: "Product not found." }, { status: 404 });
      }
      if (body.urls !== undefined) {
        await replaceProductUrls(client, id, parseUrlsInput(body.urls));
      }
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error: unknown) {
    if (pgUniqueViolation(error)) {
      return NextResponse.json(
        { message: "Another product already uses this part number." },
        { status: 409 },
      );
    }
    console.error("PATCH /api/products/[id]:", error);
    return NextResponse.json({ message: "Could not update product." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid product id." }, { status: 400 });
  }
  try {
    const result = await pool.query(`DELETE FROM product_record WHERE id = $1 RETURNING id`, [id]);
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Product not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    if (pgFkViolation(error)) {
      return NextResponse.json({ message: "Cannot delete product while referenced." }, { status: 409 });
    }
    console.error("DELETE /api/products/[id]:", error);
    return NextResponse.json({ message: "Could not delete product." }, { status: 500 });
  }
}
