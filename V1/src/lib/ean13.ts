/**
 * TraceBar receipt unit EAN-13 layout (12 payload digits + check digit):
 * - Digit 1: fixed `2` (internal / in-store style prefix).
 * - Digits 2–7: numeric part of receipt no. `RCP-NNNNN`, taken as `NNNNN % 1_000_000`, zero-padded to 6 (identifies this receipt line / stock receipt).
 * - Digits 8–12: unit index (1…99_999), zero-padded to 5 (which physical unit on that receipt).
 *
 * **Uniqueness:** Codes are unique per (receipt, unit). Two different receipts can only collide if their
 * numeric parts differ by a multiple of 1_000_000 *and* share the same unit index (unlikely with normal `RCP-` sequencing).
 *
 * **Old global-sequence scheme:** A plain counter modulo 10^12 would eventually repeat and hit the unique `barcode` constraint;
 * this structured scheme does not “run out” of digit space—it encodes receipt + unit in a fixed pattern instead.
 */
export function ean13ForReceiptUnit(receiptNumber: string, unitIndex: number): string {
  if (!Number.isInteger(unitIndex) || unitIndex < 1 || unitIndex > 99_999) {
    throw new Error("unit_index must be an integer from 1 to 99999");
  }
  const m = /^RCP-(\d+)$/i.exec(receiptNumber.trim());
  if (!m) {
    throw new Error(`Receipt number must look like RCP-12345 (got: ${receiptNumber})`);
  }
  const seqMod = Number(BigInt(m[1]) % BigInt(1_000_000));
  const rseq6 = String(seqMod).padStart(6, "0");
  const u5 = String(unitIndex).padStart(5, "0");
  return ean13FromBody(`2${rseq6}${u5}`);
}

/** GS1 EAN-13 check digit for the first 12 digits (0-based positions: odd index ×3). */
export function ean13CheckDigit(first12: string): string {
  if (!/^\d{12}$/.test(first12)) {
    throw new Error("EAN-13 check requires exactly 12 digits");
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const d = first12.charCodeAt(i) - 48;
    sum += i % 2 === 0 ? d : d * 3;
  }
  return String((10 - (sum % 10)) % 10);
}

/** Append check digit to a 12-digit numeric body (internal serial space). */
export function ean13FromBody(twelve: string): string {
  return twelve + ean13CheckDigit(twelve);
}

export function isValidEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) {
    return false;
  }
  return ean13CheckDigit(code.slice(0, 12)) === code[12];
}

/** PNG / ZIP: prefer stored EAN-13; otherwise derive from receipt + unit. */
export function ean13PngPayload(
  receiptNumber: string,
  unitIndex: number,
  storedBarcode: string,
): string | null {
  if (isValidEan13(storedBarcode)) {
    return storedBarcode;
  }
  try {
    return ean13ForReceiptUnit(receiptNumber, unitIndex);
  } catch {
    return null;
  }
}
