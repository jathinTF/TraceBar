import fs from "fs/promises";
import path from "path";
import type { PoolClient } from "pg";

const DATA_ROOT = process.env.TRACEBAR_DATA_DIR?.trim() || process.cwd();
const UPLOAD_ROOT = path.join(DATA_ROOT, "data", "receipt-attachments");

/** Max size per uploaded file (bytes). */
export const RECEIPT_ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

export function attachmentFilePath(receiptId: string, attachmentId: string) {
  return path.join(UPLOAD_ROOT, receiptId, attachmentId);
}

export async function ensureReceiptUploadDir(receiptId: string) {
  await fs.mkdir(path.join(UPLOAD_ROOT, receiptId), { recursive: true });
}

export async function removeReceiptAttachmentsDir(receiptId: string) {
  await fs.rm(path.join(UPLOAD_ROOT, receiptId), { recursive: true, force: true });
}

export async function removeAttachmentFile(receiptId: string, attachmentId: string) {
  await fs.unlink(attachmentFilePath(receiptId, attachmentId)).catch(() => {});
}

export function sanitizeOriginalFilename(name: string): string {
  const base = name.replace(/[/\\]/g, "_").replace(/\0/g, "").trim() || "file";
  return base.slice(0, 500);
}

/**
 * Multipart parts are `File | string` in the DOM typings; `File` extends `Blob`.
 * Use `instanceof Blob` so we still accept `File` when `instanceof File` mis-fires in some runtimes.
 */
export function isNonEmptyMultipartPart(entry: FormDataEntryValue): entry is File {
  return typeof Blob !== "undefined" && entry instanceof Blob && entry.size > 0;
}

export async function persistReceiptAttachment(
  client: PoolClient,
  receiptId: string,
  kind: "product" | "installation",
  blob: Blob,
): Promise<{ id: string }> {
  const ab = await blob.arrayBuffer();
  if (ab.byteLength > RECEIPT_ATTACHMENT_MAX_BYTES) {
    throw new Error("FILE_TOO_LARGE");
  }
  const rawName =
    typeof File !== "undefined" && blob instanceof File && blob.name.trim() !== ""
      ? blob.name
      : "file";
  const originalFilename = sanitizeOriginalFilename(rawName);
  const contentType = blob.type?.trim() || "application/octet-stream";
  const ins = await client.query<{ id: string }>(
    `INSERT INTO receipt_attachment (receipt_id, kind, original_filename, content_type)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [receiptId, kind, originalFilename, contentType],
  );
  const attachmentId = ins.rows[0].id;
  await ensureReceiptUploadDir(receiptId);
  await fs.writeFile(attachmentFilePath(receiptId, attachmentId), Buffer.from(ab));
  return { id: attachmentId };
}
