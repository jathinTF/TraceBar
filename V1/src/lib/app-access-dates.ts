const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Calendar date in the local timezone as YYYY-MM-DD. */
export function localDateYmd(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function normalizeAccessDateYmd(
  raw: string | null | undefined,
): string | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!DATE_RE.test(s)) return null;
  return s;
}

/** Inclusive window; both dates must be set or access is unrestricted. */
export function isWithinAccessWindow(
  start: string | null,
  end: string | null,
  today: string = localDateYmd(),
): boolean {
  const s = normalizeAccessDateYmd(start);
  const e = normalizeAccessDateYmd(end);
  if (!s || !e) return true;
  return today >= s && today <= e;
}

export const ACCESS_DATE_RANGE_ERROR =
  "Access end date must be on or after the start date.";

export const ACCESS_DATE_PAIR_ERROR =
  "Set both access start and end dates, or clear both for no date restriction.";

/** Returns an error message when the range is invalid, otherwise null. */
export function validateAccessDateRange(
  start: string | null | undefined,
  end: string | null | undefined,
): string | null {
  const s = normalizeAccessDateYmd(start);
  const e = normalizeAccessDateYmd(end);
  if (!s && !e) return null;
  if (!s || !e) return ACCESS_DATE_PAIR_ERROR;
  if (e < s) return ACCESS_DATE_RANGE_ERROR;
  return null;
}
