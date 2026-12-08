import fs from "fs/promises";
import path from "path";
import type { Pool, PoolClient } from "pg";

const DATA_ROOT = process.env.TRACEBAR_DATA_DIR?.trim() || process.cwd();
const UPLOAD_ROOT = path.join(DATA_ROOT, "data", "hierarchy-attachments");

export const HIERARCHY_ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

export type HierarchyOwner =
  | { type: "product"; id: string }
  | { type: "node"; id: string };

export type HierarchyAttachmentRow = {
  id: string;
  original_filename: string;
  content_type: string;
  created_at: string;
};

export function attachmentFilePath(owner: HierarchyOwner, attachmentId: string) {
  return path.join(UPLOAD_ROOT, owner.type, owner.id, attachmentId);
}

export async function ensureHierarchyUploadDir(owner: HierarchyOwner) {
  await fs.mkdir(path.join(UPLOAD_ROOT, owner.type, owner.id), { recursive: true });
}

export async function removeHierarchyAttachmentsDir(owner: HierarchyOwner) {
  await fs.rm(path.join(UPLOAD_ROOT, owner.type, owner.id), { recursive: true, force: true });
}

export async function removeHierarchyAttachmentFile(owner: HierarchyOwner, attachmentId: string) {
  await fs.unlink(attachmentFilePath(owner, attachmentId)).catch(() => {});
}

export function sanitizeOriginalFilename(name: string): string {
  const base = name.replace(/[/\\]/g, "_").replace(/\0/g, "").trim() || "file";
  return base.slice(0, 500);
}

export function isNonEmptyMultipartPart(entry: FormDataEntryValue): entry is File {
  return typeof Blob !== "undefined" && entry instanceof Blob && entry.size > 0;
}

async function tableExists(db: Pool | PoolClient): Promise<boolean> {
  const r = await db.query<{ reg: string | null }>(
    `SELECT to_regclass('public.hierarchy_attachment') AS reg`,
  );
  return r.rows[0]?.reg != null;
}

export async function listHierarchyAttachments(
  db: Pool | PoolClient,
  owner: HierarchyOwner,
): Promise<HierarchyAttachmentRow[]> {
  if (!(await tableExists(db))) {
    return [];
  }
  const col = owner.type === "product" ? "product_id" : "node_id";
  const r = await db.query<HierarchyAttachmentRow>(
    `SELECT id, original_filename, content_type, created_at::text
     FROM hierarchy_attachment
     WHERE ${col} = $1
     ORDER BY created_at ASC`,
    [owner.id],
  );
  return r.rows;
}

export async function persistHierarchyAttachment(
  client: PoolClient,
  owner: HierarchyOwner,
  blob: Blob,
): Promise<{ id: string }> {
  const ab = await blob.arrayBuffer();
  if (ab.byteLength > HIERARCHY_ATTACHMENT_MAX_BYTES) {
    throw new Error("FILE_TOO_LARGE");
  }
  const rawName =
    typeof File !== "undefined" && blob instanceof File && blob.name.trim() !== ""
      ? blob.name
      : "file";
  const originalFilename = sanitizeOriginalFilename(rawName);
  const contentType = blob.type?.trim() || "application/octet-stream";

  const productId = owner.type === "product" ? owner.id : null;
  const nodeId = owner.type === "node" ? owner.id : null;

  const ins = await client.query<{ id: string }>(
    `INSERT INTO hierarchy_attachment (product_id, node_id, original_filename, content_type)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [productId, nodeId, originalFilename, contentType],
  );
  const attachmentId = ins.rows[0].id;
  await ensureHierarchyUploadDir(owner);
  await fs.writeFile(attachmentFilePath(owner, attachmentId), Buffer.from(ab));
  return { id: attachmentId };
}

export async function persistHierarchyAttachmentsFromFormData(
  client: PoolClient,
  owner: HierarchyOwner,
  fd: FormData,
  fieldName = "attachments",
): Promise<void> {
  const files = fd.getAll(fieldName).filter(isNonEmptyMultipartPart);
  for (const f of files) {
    await persistHierarchyAttachment(client, owner, f);
  }
}
