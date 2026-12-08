import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isUuid, pgFkViolation } from "@/lib/id-validation";
import { parseNumericQty, validateIssueQtyAtMost } from "@/lib/issue-receipt-qty";
import { RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL } from "@/lib/receipt-effective-qty-sql";

function pgCode(error: unknown, code: string) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: string }).code === code
  );
}

function parseQty(value: string | undefined): number | null {
  if (value === undefined || String(value).trim() === "") {
    return null;
  }
  const n = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid issue id." }, { status: 400 });
  }
  try {
    const result = await pool.query(
      `SELECT i.id, i.receipt_id, i.issue_number, i.issue_name, i.issue_date::text AS issue_date, i.item_name, i.qty,
              i.item_code, i.item_part_number, i.barcode, r.receipt_number
       FROM issue i
       JOIN receipt r ON r.id = i.receipt_id
       WHERE i.id = $1`,
      [id],
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Issue not found." }, { status: 404 });
    }
    return NextResponse.json(result.rows[0], { status: 200 });
  } catch (error: unknown) {
    if (pgCode(error, "42703")) {
      try {
        const result = await pool.query(
          `SELECT i.id, i.receipt_id, i.issue_number, i.issue_date::text AS issue_date, i.item_name, i.qty,
                  i.item_code, i.item_part_number, i.barcode, r.receipt_number
           FROM issue i
           JOIN receipt r ON r.id = i.receipt_id
           WHERE i.id = $1`,
          [id],
        );
        if (result.rowCount === 0) {
          return NextResponse.json({ message: "Issue not found." }, { status: 404 });
        }
        return NextResponse.json({ ...result.rows[0], issue_name: "" }, { status: 200 });
      } catch (e) {
        console.error("GET /api/issues/[id] (fallback):", e);
      }
    }
    console.error("GET /api/issues/[id]:", error);
    return NextResponse.json({ message: "Could not load issue." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid issue id." }, { status: 400 });
  }
  try {
    const body = (await request.json()) as Record<string, string | undefined>;
    const receiptNumber = body.receiptNumber?.trim();
    const issueDate = body.issueDate?.trim();
    const issueName = body.issueName?.trim() ?? "";
    const itemName = body.itemName?.trim();
    const qty = parseQty(body.qty ?? "");
    if (!receiptNumber || !issueDate || !itemName || qty === null) {
      return NextResponse.json(
        {
          message: "Receipt number, issue date, item name, and quantity are required.",
        },
        { status: 400 },
      );
    }
    const rec = await pool.query<{ id: string; effective_qty: string }>(
      `SELECT r.id,
              (${RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL})::text AS effective_qty
       FROM receipt r WHERE r.receipt_number = $1 LIMIT 1`,
      [receiptNumber],
    );
    if (rec.rowCount === 0) {
      return NextResponse.json(
        { message: `No receipt found with number "${receiptNumber}".` },
        { status: 400 },
      );
    }
    const issuedRes = await pool.query<{ s: string }>(
      `SELECT COALESCE(SUM(qty), 0)::text AS s FROM issue WHERE receipt_id = $1 AND id <> $2`,
      [rec.rows[0].id, id],
    );
    const itemCap = parseNumericQty(rec.rows[0].effective_qty) ?? 0;
    const sumOthers = parseNumericQty(issuedRes.rows[0]?.s) ?? 0;
    const remaining = Math.max(0, itemCap - sumOthers);
    const qtyCheck = validateIssueQtyAtMost(qty, remaining);
    if (!qtyCheck.ok) {
      return NextResponse.json({ message: qtyCheck.message }, { status: 400 });
    }
    let result: { rows: { id: string; issue_number: string }[]; rowCount: number | null };
    try {
      result = await pool.query(
        `UPDATE issue SET receipt_id = $1, issue_date = $2::date, issue_name = $3, item_name = $4, qty = $5,
          item_code = $6, item_part_number = $7, barcode = $8
         WHERE id = $9 RETURNING id, issue_number`,
        [
          rec.rows[0].id,
          issueDate,
          issueName,
          itemName,
          qty,
          body.itemCode?.trim() || null,
          body.itemPartNumber?.trim() || null,
          body.barcode?.trim() || null,
          id,
        ],
      );
    } catch (e: unknown) {
      if (pgCode(e, "42703")) {
        result = await pool.query(
          `UPDATE issue SET receipt_id = $1, issue_date = $2::date, item_name = $3, qty = $4,
            item_code = $5, item_part_number = $6, barcode = $7
           WHERE id = $8 RETURNING id, issue_number`,
          [
            rec.rows[0].id,
            issueDate,
            itemName,
            qty,
            body.itemCode?.trim() || null,
            body.itemPartNumber?.trim() || null,
            body.barcode?.trim() || null,
            id,
          ],
        );
      } else {
        throw e;
      }
    }
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Issue not found." }, { status: 404 });
    }
    return NextResponse.json(result.rows[0], { status: 200 });
  } catch (error) {
    console.error("PATCH /api/issues/[id]:", error);
    return NextResponse.json({ message: "Could not update issue." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid issue id." }, { status: 400 });
  }
  try {
    const result = await pool.query(`DELETE FROM issue WHERE id = $1 RETURNING id`, [id]);
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Issue not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    if (pgFkViolation(error)) {
      return NextResponse.json(
        {
          message:
            "Cannot delete this issue while repairs or gate passes still reference it.",
        },
        { status: 409 },
      );
    }
    console.error("DELETE /api/issues/[id]:", error);
    return NextResponse.json({ message: "Could not delete issue." }, { status: 500 });
  }
}
