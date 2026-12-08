import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isUuid, pgFkViolation } from "@/lib/id-validation";

function parseNum(value: string | undefined): number | null {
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
    return NextResponse.json({ message: "Invalid repair id." }, { status: 400 });
  }
  try {
    const result = await pool.query(
      `SELECT rep.id, rep.issue_id, rep.repair_number, rep.document_date::text AS document_date,
              rep.delivery_date::text AS delivery_date, rep.problem_description, rep.repair_quantity,
              rep.issue_quantity, rep.address, rep.item_name, rep.item_part_number, rep.item_serial_number,
              rep.barcode, rep.status,
              i.issue_number,
              r.item_code
       FROM repair rep
       JOIN issue i ON i.id = rep.issue_id
       JOIN receipt r ON r.id = i.receipt_id
       WHERE rep.id = $1`,
      [id],
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Repair not found." }, { status: 404 });
    }
    return NextResponse.json(result.rows[0], { status: 200 });
  } catch (error) {
    console.error("GET /api/repairs/[id]:", error);
    return NextResponse.json({ message: "Could not load repair." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid repair id." }, { status: 400 });
  }
  try {
    const body = (await request.json()) as {
      issueNumber?: string;
      documentDate?: string;
      deliveryDate?: string;
      problemDescription?: string;
      address?: string;
      itemName?: string;
      itemPartNumber?: string;
      issueQuantity?: string;
      repairQuantity?: string;
      itemSerialNumber?: string;
      barcode?: string;
      status?: string;
    };

    const documentDate = body.documentDate?.trim();
    if (!documentDate) {
      return NextResponse.json({ message: "Document date is required." }, { status: 400 });
    }

    let issueId: string | undefined;
    const issueNumber = body.issueNumber?.trim();
    if (issueNumber) {
      const iss = await pool.query<{ id: string }>(
        `SELECT id FROM issue WHERE issue_number = $1 LIMIT 1`,
        [issueNumber],
      );
      if ((iss.rowCount ?? 0) === 0) {
        return NextResponse.json(
          { message: `No issue found with number "${issueNumber}".` },
          { status: 400 },
        );
      }
      issueId = iss.rows[0].id;
    }

    const existing = await pool.query<{ issue_id: string }>(
      `SELECT issue_id FROM repair WHERE id = $1`,
      [id],
    );
    if (existing.rowCount === 0) {
      return NextResponse.json({ message: "Repair not found." }, { status: 404 });
    }

    const finalIssueId = issueId ?? existing.rows[0].issue_id;

    const result = await pool.query(
      `UPDATE repair SET
        issue_id = $1,
        document_date = $2::date,
        delivery_date = $3::date,
        problem_description = $4,
        address = $5,
        item_name = $6,
        item_part_number = $7,
        repair_quantity = $8,
        issue_quantity = $9,
        item_serial_number = $10,
        barcode = $11,
        status = COALESCE(NULLIF(trim($12), ''), status)
       WHERE id = $13
       RETURNING id, repair_number`,
      [
        finalIssueId,
        documentDate,
        body.deliveryDate?.trim() || null,
        body.problemDescription?.trim() || null,
        body.address?.trim() || null,
        body.itemName?.trim() || null,
        body.itemPartNumber?.trim() || null,
        parseNum(body.repairQuantity),
        parseNum(body.issueQuantity),
        body.itemSerialNumber?.trim() || null,
        body.barcode?.trim() || null,
        body.status?.trim() || null,
        id,
      ],
    );
    return NextResponse.json(result.rows[0], { status: 200 });
  } catch (error) {
    console.error("PATCH /api/repairs/[id]:", error);
    return NextResponse.json({ message: "Could not update repair." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid repair id." }, { status: 400 });
  }
  try {
    const result = await pool.query(`DELETE FROM repair WHERE id = $1 RETURNING id`, [id]);
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Repair not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    if (pgFkViolation(error)) {
      return NextResponse.json(
        {
          message:
            "Cannot delete this repair while repair receipts still reference it.",
        },
        { status: 409 },
      );
    }
    console.error("DELETE /api/repairs/[id]:", error);
    return NextResponse.json({ message: "Could not delete repair." }, { status: 500 });
  }
}
