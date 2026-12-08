import { appendAttachments } from "./AttachmentsField";
import { urlsForSubmit } from "./UrlsField";

export function buildProductFormData(fields: {
  partNumber: string;
  name: string;
  description: string;
  urls: string[];
  attachments: FileList | null;
}): FormData {
  const fd = new FormData();
  fd.append("partNumber", fields.partNumber.trim());
  fd.append("name", fields.name.trim());
  fd.append("description", fields.description.trim());
  fd.append("urls", JSON.stringify(urlsForSubmit(fields.urls)));
  appendAttachments(fd, fields.attachments);
  return fd;
}

export function buildSubsystemFormData(fields: {
  productId: string;
  parentNodeId: string | null;
  code: string;
  name: string;
  partNumber: string;
  description: string;
  urls: string[];
  attachments: FileList | null;
}): FormData {
  const fd = new FormData();
  fd.append("productId", fields.productId);
  if (fields.parentNodeId) {
    fd.append("parentNodeId", fields.parentNodeId);
  }
  fd.append("code", fields.code.trim());
  fd.append("name", fields.name.trim());
  fd.append("partNumber", fields.partNumber.trim());
  fd.append("notes", fields.description.trim());
  fd.append("urls", JSON.stringify(urlsForSubmit(fields.urls)));
  appendAttachments(fd, fields.attachments);
  return fd;
}

export async function uploadNewAttachments(
  endpoint: string,
  files: FileList | null,
): Promise<string | null> {
  if (!files?.length) {
    return null;
  }
  const fd = new FormData();
  appendAttachments(fd, files);
  const res = await fetch(endpoint, { method: "POST", body: fd });
  const data = (await res.json()) as { message?: string };
  if (!res.ok) {
    return data.message ?? "Could not upload attachments.";
  }
  return null;
}
