/** Reject huge payloads (~>500KB image as base64 data URL). */
const MAX_DATA_URL_LENGTH = 700_000;

const DATA_URL_PREFIX = /^data:image\/(png|jpeg|jpg|gif|webp);base64,/i;

export function parseEmployeePhotoDataUrl(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const t = input.trim();
  if (!t) return null;
  if (t.length > MAX_DATA_URL_LENGTH) return null;
  if (!DATA_URL_PREFIX.test(t)) return null;
  return t;
}
