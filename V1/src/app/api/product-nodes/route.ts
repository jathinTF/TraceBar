import { NextResponse } from "next/server";

import { pool } from "@/lib/db";

import { isUuid } from "@/lib/id-validation";

import {

  persistHierarchyAttachmentsFromFormData,

  removeHierarchyAttachmentsDir,

} from "@/lib/hierarchy-attachments";

import { parseUrlsInput, replaceNodeUrls } from "@/lib/hierarchy-urls";

import { isMissingColumn } from "@/lib/product-node-db";

import { allocateHierarchyItemCode } from "@/lib/tracebar-product-codes";



function isMultipart(request: Request): boolean {

  return (request.headers.get("content-type") ?? "").includes("multipart/form-data");

}



export async function POST(request: Request) {

  let cleanupNodeId: string | null = null;

  try {

    let productId: string | undefined;

    let parentNodeId: string | null = null;

    let code: string | undefined;

    let name: string | undefined;

    let partNumber: string | null = null;

    let notes: string | null = null;

    let urls: string[] = [];

    let formData: FormData | null = null;



    if (isMultipart(request)) {

      formData = await request.formData();

      productId = String(formData.get("productId") ?? "").trim();

      const parentRaw = String(formData.get("parentNodeId") ?? "").trim();

      parentNodeId = parentRaw || null;

      code = String(formData.get("code") ?? "").trim();

      name = String(formData.get("name") ?? "").trim();

      partNumber = String(formData.get("partNumber") ?? "").trim() || null;

      const desc = String(formData.get("notes") ?? formData.get("description") ?? "").trim();

      notes = desc || null;

      urls = parseUrlsInput(formData.get("urls"));

    } else {

      const body = (await request.json()) as {

        productId?: string;

        parentNodeId?: string | null;

        code?: string;

        name?: string;

        partNumber?: string;

        notes?: string;

        urls?: unknown;

      };

      productId = body.productId?.trim();

      parentNodeId = body.parentNodeId?.trim() || null;

      code = body.code?.trim();

      name = body.name?.trim();

      partNumber = body.partNumber?.trim() || null;

      notes = body.notes?.trim() || null;

      urls = parseUrlsInput(body.urls);

    }



    if (!productId || !isUuid(productId)) {

      return NextResponse.json({ message: "Valid product id is required." }, { status: 400 });

    }



    if (!code) {

      return NextResponse.json({ message: "Subsystem code is required." }, { status: 400 });

    }



    if (!name) {

      return NextResponse.json({ message: "Subsystem name is required." }, { status: 400 });

    }



    if (parentNodeId && !isUuid(parentNodeId)) {

      return NextResponse.json({ message: "Invalid parent node id." }, { status: 400 });

    }



    if (parentNodeId) {

      const parent = await pool.query<{ product_id: string }>(

        `SELECT product_id FROM product_node WHERE id = $1`,

        [parentNodeId],

      );

      if (parent.rowCount === 0) {

        return NextResponse.json({ message: "Parent node was not found." }, { status: 400 });

      }

      if (parent.rows[0].product_id !== productId) {

        return NextResponse.json({ message: "Parent node does not belong to this product." }, { status: 400 });

      }

    } else {

      const product = await pool.query(`SELECT id FROM product_record WHERE id = $1`, [productId]);

      if (product.rowCount === 0) {

        return NextResponse.json({ message: "Product was not found." }, { status: 400 });

      }

    }



    const client = await pool.connect();

    let nodeId: string;

    let itemCode: string;

    try {

      await client.query("BEGIN");

      const itemCodeVal = await allocateHierarchyItemCode(client, "node");



      const insertAttempts: { sql: string; params: unknown[] }[] = [

        {

          sql: `INSERT INTO product_node (

            product_id, parent_node_id, code, name, part_number, notes, item_code

          ) VALUES ($1, $2, $3, $4, $5, $6, $7)

          RETURNING id, item_code`,

          params: [productId, parentNodeId, code, name, partNumber, notes, itemCodeVal],

        },

        {

          sql: `INSERT INTO product_node (

            product_id, parent_node_id, code, name, notes, item_code

          ) VALUES ($1, $2, $3, $4, $5, $6)

          RETURNING id, item_code`,

          params: [productId, parentNodeId, code, name, notes, itemCodeVal],

        },

      ];



      let result: { rows: { id: string; item_code: string }[] } | undefined;

      let lastError: unknown;

      for (const attempt of insertAttempts) {

        try {

          result = await client.query<{ id: string; item_code: string }>(attempt.sql, attempt.params);

          break;

        } catch (insertError: unknown) {

          if (!isMissingColumn(insertError)) {

            throw insertError;

          }

          lastError = insertError;

        }

      }

      if (!result) {

        throw lastError;

      }



      nodeId = result.rows[0].id;

      itemCode = result.rows[0].item_code;

      cleanupNodeId = nodeId;



      await replaceNodeUrls(client, nodeId, urls);

      if (formData) {

        await persistHierarchyAttachmentsFromFormData(client, { type: "node", id: nodeId }, formData);

      }



      await client.query("COMMIT");

    } catch (e) {

      await client.query("ROLLBACK");

      throw e;

    } finally {

      client.release();

    }



    return NextResponse.json({ id: nodeId, itemCode }, { status: 201 });

  } catch (error: unknown) {

    if (cleanupNodeId) {

      await removeHierarchyAttachmentsDir({ type: "node", id: cleanupNodeId }).catch(() => {});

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

            "Product node table or item_code column is missing. Run: npm run db:product-node-tree (with .env.local).",

        },

        { status: 503 },

      );

    }

    if (code === "42P01") {

      return NextResponse.json(

        { message: "Product tables are missing. Run npm run db:product-hierarchy and db:product-node-tree." },

        { status: 503 },

      );

    }

    console.error("POST /api/product-nodes:", error);

    return NextResponse.json({ message: "Could not save product node." }, { status: 500 });

  }

}

