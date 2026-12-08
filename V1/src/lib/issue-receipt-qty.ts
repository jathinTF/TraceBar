/**
 * Parse a quantity from API / form strings (allows commas).
 */
export function parseNumericQty(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  const n = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * Ensures issue qty does not exceed an upper bound (e.g. remaining on receipt).
 * If maxQty is null, validation is skipped.
 */
export function validateIssueQtyAtMost(
  issueQty: number,
  maxQty: number | null,
): { ok: true } | { ok: false; message: string } {
  if (maxQty === null || !Number.isFinite(maxQty)) {
    return { ok: true };
  }
  if (issueQty > maxQty) {
    return {
      ok: false,
      message: `Issue quantity cannot be greater than available quantity (${maxQty}).`,
    };
  }
  return { ok: true };
}
