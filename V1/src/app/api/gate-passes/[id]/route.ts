import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isUuid } from "@/lib/id-validation";
import { ensureGatePassReturnDateNullable } from "@/lib/ensure-gate-pass-schema";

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
    return NextResponse.json({ message: "Invalid id." }, { status: 400 });
  }
  try {
    const sql =
      "SELECT g.id, g.issue_id, g.gate_pass_number, g.gate_pass_date::text AS gate_pass_date, " +
      "g.issue_number_text, g.item_name, g.issue_quantity, g.receipt_number, g.supplier, " +
      "g.return_type, g.return_date::text AS return_date, g.recipient, g.contact, g.location_details, " +
      "i.issue_number AS linked_issue_number " +
      "FROM gate_pass g LEFT JOIN issue i ON i.id = g.issue_id WHERE g.id = $1";
    const result = await pool.query(sql, [id]);
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Gate pass not found." }, { status: 404 });
    }
    return NextResponse.json(result.rows[0], { status: 200 });
  } catch (error) {
    console.error("GET /api/gate-passes/[id]:", error);
    return NextResponse.json({ message: "Could not load gate pass." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid id." }, { status: 400 });
  }
  try {
    const body = (await request.json()) as Record<string, string | undefined>;
    const gatePassDate = body.gatePassDate?.trim();
    const returnType = body.returnType?.trim();
    const returnDateRaw = body.returnDate?.trim();
    if (!gatePassDate || !returnType) {
      return NextResponse.json(
        { message: "Gate pass date and return type are required." },
        { status: 400 },
      );
    }
    if (returnType !== "returnable" && returnType !== "non-returnable") {
      return NextResponse.json({ message: "Invalid return type." }, { status: 400 });
    }
    if (returnType === "returnable" && !returnDateRaw) {
      return NextResponse.json(
        { message: "Return date is required when return type is returnable." },
        { status: 400 },
      );
    }
    const returnDateForDb = returnType === "returnable" ? returnDateRaw ?? null : null;

    await ensureGatePassReturnDateNullable();
    const issueNumberText = body.issueNumber?.trim() || null;
    let issueId: string | null = null;
    if (issueNumberText) {
      const iss = await pool.query<{ id: string }>(
        "SELECT id FROM issue WHERE issue_number = $1 LIMIT 1",
        [issueNumberText],
      );
      if ((iss.rowCount ?? 0) > 0) {
        issueId = iss.rows[0].id;
      }
    }
    const result = await pool.query(
      "UPDATE gate_pass SET issue_id = $1, gate_pass_date = $2::date, issue_number_text = $3, " +
        "item_name = $4, issue_quantity = $5, receipt_number = $6, supplier = $7, return_type = $8, " +
        "return_date = $9::date, recipient = $10, contact = $11, location_details = $12 " +
        "WHERE id = $13 RETURNING id, gate_pass_number",
      [
        issueId,
        gatePassDate,
        issueNumberText,
        body.itemName?.trim() || null,
        parseNum(body.issueQuantity),
        body.receiptNumber?.trim() || null,
        body.supplier?.trim() || null,
        returnType,
        returnDateForDb,
        body.recipient?.trim() || null,
        body.contact?.trim() || null,
        body.locationDetails?.trim() || null,
        id,
      ],
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Gate pass not found." }, { status: 404 });
    }
    return NextResponse.json(result.rows[0], { status: 200 });
  } catch (error) {
    console.error("PATCH /api/gate-passes/[id]:", error);
    return NextResponse.json({ message: "Could not update gate pass." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid id." }, { status: 400 });
  }
  try {
    const result = await pool.query("DELETE FROM gate_pass WHERE id = $1 RETURNING id", [id]);
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Gate pass not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("DELETE /api/gate-passes/[id]:", error);
    return NextResponse.json({ message: "Could not delete gate pass." }, { status: 500 });
  }
}
