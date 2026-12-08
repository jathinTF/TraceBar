import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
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

type IssueListRow = {
  id: string;
  issue_number: string;
  issue_name: string;
  item_name: string;
  issue_date: string;
  receipt_number: string;
  supplier_id: string;
  supplier_name: string;
  qty: string | number;
  item_part_number: string | null;
  item_code: string | null;
  item_serial_number: string | null;
  delivery_address: string | null;
  barcode: string | null;
};

export async function GET() {
  try {
    const result = await pool.query<IssueListRow>(
      `SELECT i.id,
              i.issue_number,
              i.issue_name,
              i.item_name,
              i.issue_date::text AS issue_date,
              r.receipt_number,
              r.supplier_id,
              s.name AS supplier_name,
              i.qty,
              i.item_part_number,
              r.item_code,
              r.item_serial_number,
              r.delivery_address,
              i.barcode
       FROM issue i
       JOIN receipt r ON r.id = i.receipt_id
       JOIN supplier s ON s.id = r.supplier_id
       ORDER BY i.created_at DESC
       LIMIT 500`,
    );
    return NextResponse.json({ issues: result.rows }, { status: 200 });
  } catch (error: unknown) {
    if (pgCode(error, "42703")) {
      try {
        const result = await pool.query<Omit<IssueListRow, "issue_name">>(
          `SELECT i.id,
                  i.issue_number,
                  i.item_name,
                  i.issue_date::text AS issue_date,
                  r.receipt_number,
                  r.supplier_id,
                  s.name AS supplier_name,
                  i.qty,
                  i.item_part_number,
                  r.item_code,
                  r.item_serial_number,
                  r.delivery_address,
                  i.barcode
           FROM issue i
           JOIN receipt r ON r.id = i.receipt_id
           JOIN supplier s ON s.id = r.supplier_id
           ORDER BY i.created_at DESC
           LIMIT 500`,
        );
        const issues: IssueListRow[] = result.rows.map((r) => ({ ...r, issue_name: "" }));
        return NextResponse.json({ issues }, { status: 200 });
      } catch (e) {
        console.error("GET /api/issues (fallback):", e);
      }
    }
    console.error("GET /api/issues:", error);
    return NextResponse.json({ message: "Could not load issues." }, { status: 500 });
  }
}

function parseQty(value: string | undefined): number | null {
  if (value === undefined || String(value).trim() === "") {
    return null;
  }
  const n = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      receiptNumber?: string;
      issueDate?: string;
      issueName?: string;
      itemName?: string;
      qty?: string;
      itemCode?: string;
      itemPartNumber?: string;
      barcode?: string;
    };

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

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const rec = await client.query<{ id: string; effective_qty: string }>(
        `SELECT r.id,
                (${RECEIPT_EFFECTIVE_RECEIVED_QTY_SQL})::text AS effective_qty
         FROM receipt r WHERE r.receipt_number = $1 LIMIT 1`,
        [receiptNumber],
      );
      if (rec.rowCount === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { message: `No receipt found with number "${receiptNumber}".` },
          { status: 400 },
        );
      }
      const issuedRes = await client.query<{ s: string }>(
        `SELECT COALESCE(SUM(qty), 0)::text AS s FROM issue WHERE receipt_id = $1`,
        [rec.rows[0].id],
      );
      const itemCap = parseNumericQty(rec.rows[0].effective_qty) ?? 0;
      const sumIssued = parseNumericQty(issuedRes.rows[0]?.s) ?? 0;
      const remaining = Math.max(0, itemCap - sumIssued);
      const qtyCheck = validateIssueQtyAtMost(qty, remaining);
      if (!qtyCheck.ok) {
        await client.query("ROLLBACK");
        return NextResponse.json({ message: qtyCheck.message }, { status: 400 });
      }

      let ins: { rows: { issue_number: string; id: string }[]; rowCount: number | null };
      try {
        ins = await client.query<{ issue_number: string; id: string }>(
          `INSERT INTO issue (
            receipt_id, issue_number, issue_name, issue_date, item_name, qty, item_code, item_part_number, barcode
          ) VALUES (
            $1,
            'ISS-' || nextval('tracebar_issue_seq')::text,
            $2,
            $3::date,
            $4,
            $5,
            $6,
            $7,
            $8
          ) RETURNING id, issue_number`,
          [
            rec.rows[0].id,
            issueName,
            issueDate,
            itemName,
            qty,
            body.itemCode?.trim() || null,
            body.itemPartNumber?.trim() || null,
            body.barcode?.trim() || null,
          ],
        );
      } catch (insertErr: unknown) {
        if (pgCode(insertErr, "42703")) {
          // Failed INSERT aborts the transaction; must ROLLBACK before any further commands.
          await client.query("ROLLBACK");
          await client.query("BEGIN");
          ins = await client.query<{ issue_number: string; id: string }>(
            `INSERT INTO issue (
              receipt_id, issue_number, issue_date, item_name, qty, item_code, item_part_number, barcode
            ) VALUES (
              $1,
              'ISS-' || nextval('tracebar_issue_seq')::text,
              $2::date,
              $3,
              $4,
              $5,
              $6,
              $7
            ) RETURNING id, issue_number`,
            [
              rec.rows[0].id,
              issueDate,
              itemName,
              qty,
              body.itemCode?.trim() || null,
              body.itemPartNumber?.trim() || null,
              body.barcode?.trim() || null,
            ],
          );
        } else {
          throw insertErr;
        }
      }
      await client.query("COMMIT");
      return NextResponse.json(
        { id: ins.rows[0].id, issueNumber: ins.rows[0].issue_number },
        { status: 201 },
      );
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (error: unknown) {
    console.error("POST /api/issues:", error);
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: string }).code === "23505"
    ) {
      return NextResponse.json(
        { message: "Issue number conflict. Retry save." },
        { status: 409 },
      );
    }
    return NextResponse.json({ message: "Could not save issue." }, { status: 500 });
  }
}
