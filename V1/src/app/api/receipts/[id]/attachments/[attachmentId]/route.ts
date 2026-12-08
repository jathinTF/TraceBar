import { readFile } from "fs/promises";
import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isUuid } from "@/lib/id-validation";
import { attachmentFilePath, removeAttachmentFile } from "@/lib/receipt-attachments";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; attachmentId: string }> },
) {
  const { id, attachmentId } = await context.params;
  if (!isUuid(id) || !isUuid(attachmentId)) {
    return NextResponse.json({ message: "Invalid id." }, { status: 400 });
  }
  try {
    const meta = await pool.query<{
      original_filename: string;
      content_type: string;
    }>(
      `SELECT original_filename, content_type FROM receipt_attachment
       WHERE id = $1 AND receipt_id = $2`,
      [attachmentId, id],
    );
    if (meta.rowCount === 0) {
      return NextResponse.json({ message: "Attachment not found." }, { status: 404 });
    }
    const row = meta.rows[0];
    let buf: Buffer;
    try {
      buf = await readFile(attachmentFilePath(id, attachmentId));
    } catch {
      return NextResponse.json({ message: "File missing on server." }, { status: 404 });
    }
    const headers = new Headers();
    headers.set("Content-Type", row.content_type);
    headers.set(
      "Content-Disposition",
      `attachment; filename*=UTF-8''${encodeURIComponent(row.original_filename)}`,
    );
    return new NextResponse(new Uint8Array(buf), { headers });
  } catch (error) {
    console.error("GET attachment:", error);
    return NextResponse.json({ message: "Could not load file." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; attachmentId: string }> },
) {
  const { id, attachmentId } = await context.params;
  if (!isUuid(id) || !isUuid(attachmentId)) {
    return NextResponse.json({ message: "Invalid id." }, { status: 400 });
  }
  try {
    const del = await pool.query(
      `DELETE FROM receipt_attachment WHERE id = $1 AND receipt_id = $2 RETURNING id`,
      [attachmentId, id],
    );
    if (del.rowCount === 0) {
      return NextResponse.json({ message: "Attachment not found." }, { status: 404 });
    }
    await removeAttachmentFile(id, attachmentId);
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("DELETE attachment:", error);
    return NextResponse.json({ message: "Could not remove attachment." }, { status: 500 });
  }
}
