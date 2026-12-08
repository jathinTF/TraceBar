import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isUuid } from "@/lib/id-validation";
import { isNonEmptyMultipartPart, persistReceiptAttachment } from "@/lib/receipt-attachments";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid receipt id." }, { status: 400 });
  }
  const ct = request.headers.get("content-type") ?? "";
  if (!ct.includes("multipart/form-data")) {
    return NextResponse.json({ message: "Expected multipart form data." }, { status: 400 });
  }
  try {
    const fd = await request.formData();
    const kindRaw = String(fd.get("kind") ?? "").trim();
    if (kindRaw !== "product" && kindRaw !== "installation") {
      return NextResponse.json({ message: "kind must be product or installation." }, { status: 400 });
    }
    const files = fd.getAll("files").filter(isNonEmptyMultipartPart);
    if (files.length === 0) {
      return NextResponse.json({ message: "No files uploaded." }, { status: 400 });
    }
    const exists = await pool.query("SELECT 1 FROM receipt WHERE id = $1", [id]);
    if (exists.rowCount === 0) {
      return NextResponse.json({ message: "Receipt not found." }, { status: 404 });
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      for (const f of files) {
        await persistReceiptAttachment(client, id, kindRaw, f);
      }
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error: unknown) {
    console.error("POST /api/receipts/[id]/attachments:", error);
    if (error instanceof Error && error.message === "FILE_TOO_LARGE") {
      return NextResponse.json(
        { message: "Each attachment must be under 20 MB." },
        { status: 413 },
      );
    }
    return NextResponse.json({ message: "Could not save attachments." }, { status: 500 });
  }
}
