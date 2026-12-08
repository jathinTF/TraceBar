import { pool } from "@/lib/db";
import { isUuid } from "@/lib/id-validation";

export type ReceiptTraceInsert = {
  traceKind: string;
  traceProductId: string | null;
  traceNodeId: string | null;
};

export async function resolveReceiptTrace(
  traceKindInput: string | undefined,
  traceIdInput: string | undefined,
): Promise<
  | { ok: true; trace: null }
  | { ok: true; trace: ReceiptTraceInsert }
  | { ok: false; status: number; message: string }
> {
  const tk = traceKindInput?.trim();
  const tid = traceIdInput?.trim();
  if (!tk && !tid) {
    return { ok: true, trace: null };
  }
  if (!tk || !tid) {
    return {
      ok: false,
      status: 400,
      message: "traceKind and traceId must both be provided when linking a receipt to a master row.",
    };
  }
  if (!isUuid(tid)) {
    return { ok: false, status: 400, message: "Invalid trace id." };
  }

  if (tk === "product") {
    const r = await pool.query(`SELECT id FROM product_record WHERE id = $1`, [tid]);
    if (r.rowCount === 0) {
      return { ok: false, status: 400, message: "Linked product was not found." };
    }
    return {
      ok: true,
      trace: { traceKind: tk, traceProductId: tid, traceNodeId: null },
    };
  }

  if (tk === "node" || tk === "ss" || tk === "lru" || tk === "sru") {
    const r = await pool.query(`SELECT id FROM product_node WHERE id = $1`, [tid]);
    if (r.rowCount === 0) {
      return { ok: false, status: 400, message: "Linked product tree node was not found." };
    }
    return {
      ok: true,
      trace: { traceKind: "node", traceProductId: null, traceNodeId: tid },
    };
  }

  return { ok: false, status: 400, message: "Invalid trace kind." };
}
