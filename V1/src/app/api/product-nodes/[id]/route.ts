import { NextResponse } from "next/server";

import { pool } from "@/lib/db";

import { isUuid } from "@/lib/id-validation";

import { listHierarchyAttachments } from "@/lib/hierarchy-attachments";

import { parseUrlsInput, replaceNodeUrls } from "@/lib/hierarchy-urls";

import { getProductNodeDto, isMissingColumn } from "@/lib/product-node-db";



export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {

  const { id } = await context.params;

  if (!isUuid(id)) {

    return NextResponse.json({ message: "Invalid node id." }, { status: 400 });

  }

  try {

    const dto = await getProductNodeDto(pool, id);

    if (!dto) {

      return NextResponse.json({ message: "Node not found." }, { status: 404 });

    }

    const attachments = await listHierarchyAttachments(pool, { type: "node", id });

    return NextResponse.json(

      {

        ...dto,

        attachments: attachments.map((a) => ({

          id: a.id,

          originalFilename: a.original_filename,

          contentType: a.content_type,

          createdAt: a.created_at,

        })),

      },

      { status: 200 },

    );

  } catch (error) {

    console.error("GET /api/product-nodes/[id]:", error);

    return NextResponse.json({ message: "Could not load subsystem." }, { status: 500 });

  }

}



export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {

  const { id } = await context.params;

  if (!isUuid(id)) {

    return NextResponse.json({ message: "Invalid node id." }, { status: 400 });

  }

  try {

    const body = (await request.json()) as {

      code?: string;

      name?: string;

      partNumber?: string;

      notes?: string;

      urls?: unknown;

    };



    const code = body.code?.trim();

    const name = body.name?.trim();

    if (!code) {

      return NextResponse.json({ message: "Subsystem code is required." }, { status: 400 });

    }

    if (!name) {

      return NextResponse.json({ message: "Subsystem name is required." }, { status: 400 });

    }



    const partNumber = body.partNumber?.trim() || null;

    const notes = body.notes?.trim() || null;



    const updateAttempts: { sql: string; params: unknown[] }[] = [

      {

        sql: `UPDATE product_node SET

          code = $1,

          name = $2,

          part_number = $3,

          notes = $4,

          updated_at = now()

         WHERE id = $5

         RETURNING id`,

        params: [code, name, partNumber, notes, id],

      },

      {

        sql: `UPDATE product_node SET

          code = $1,

          name = $2,

          notes = $3,

          updated_at = now()

         WHERE id = $4

         RETURNING id`,

        params: [code, name, notes, id],

      },

    ];



    const client = await pool.connect();

    try {

      await client.query("BEGIN");

      let updated = false;

      let lastError: unknown;

      for (const attempt of updateAttempts) {

        try {

          const result = await client.query(attempt.sql, attempt.params);

          if (result.rowCount === 0) {

            await client.query("ROLLBACK");

            return NextResponse.json({ message: "Node not found." }, { status: 404 });

          }

          updated = true;

          break;

        } catch (updateError: unknown) {

          if (!isMissingColumn(updateError)) {

            throw updateError;

          }

          lastError = updateError;

        }

      }

      if (!updated) {

        throw lastError;

      }

      if (body.urls !== undefined) {

        await replaceNodeUrls(client, id, parseUrlsInput(body.urls));

      }

      await client.query("COMMIT");

    } catch (e) {

      await client.query("ROLLBACK");

      throw e;

    } finally {

      client.release();

    }

    return NextResponse.json({ ok: true }, { status: 200 });

  } catch (error) {

    console.error("PATCH /api/product-nodes/[id]:", error);

    return NextResponse.json({ message: "Could not update node." }, { status: 500 });

  }

}



export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {

  const { id } = await context.params;

  if (!isUuid(id)) {

    return NextResponse.json({ message: "Invalid node id." }, { status: 400 });

  }

  try {

    const result = await pool.query(`DELETE FROM product_node WHERE id = $1 RETURNING id`, [id]);

    if (result.rowCount === 0) {

      return NextResponse.json({ message: "Node not found." }, { status: 404 });

    }

    return NextResponse.json({ ok: true }, { status: 200 });

  } catch (error) {

    console.error("DELETE /api/product-nodes/[id]:", error);

    return NextResponse.json({ message: "Could not delete node." }, { status: 500 });

  }

}

