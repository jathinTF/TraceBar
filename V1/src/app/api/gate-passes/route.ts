import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { ensureGatePassApprovalStatus, ensureGatePassReturnDateNullable } from "@/lib/ensure-gate-pass-schema";

type GatePassListRow = {
  id: string;
  gate_pass_number: string;
  gate_pass_date: string;
  issue_no: string;
  issue_date: string | null;
  item_name: string | null;
  issue_quantity: string | number | null;
  receipt_number: string | null;
  item_code: string | null;
  supplier: string | null;
  recipient: string | null;
  return_type: string;
  return_date: string | null;
  approval_status: string;
};

export async function GET() {
  try {
    await ensureGatePassApprovalStatus();
    const result = await pool.query<GatePassListRow>(
      `SELECT g.id,
              g.gate_pass_number,
              g.gate_pass_date::text AS gate_pass_date,
              COALESCE(i.issue_number, g.issue_number_text, '') AS issue_no,
              i.issue_date::text AS issue_date,
              COALESCE(g.item_name, i.item_name, '') AS item_name,
              COALESCE(g.issue_quantity, i.qty)::text AS issue_quantity,
              COALESCE(g.receipt_number, r.receipt_number, '') AS receipt_number,
              r.item_code AS item_code,
              g.supplier,
              g.recipient,
              g.return_type,
              g.return_date::text AS return_date,
              g.approval_status
       FROM gate_pass g
       LEFT JOIN issue i ON i.id = g.issue_id
       LEFT JOIN receipt r ON r.id = i.receipt_id
       ORDER BY g.created_at DESC
       LIMIT 500`,
    );
    return NextResponse.json({ gatePasses: result.rows }, { status: 200 });
  } catch (error) {
    console.error("GET /api/gate-passes:", error);
    return NextResponse.json({ message: "Could not load gate passes." }, { status: 500 });
  }
}

function parseNum(value: string | undefined): number | null {
  if (value === undefined || String(value).trim() === "") {
    return null;
  }
  const n = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      gatePassDate?: string;
      issueNumber?: string;
      itemName?: string;
      issueQuantity?: string;
      receiptNumber?: string;
      supplier?: string;
      returnType?: string;
      returnDate?: string;
      recipient?: string;
      contact?: string;
      locationDetails?: string;
    };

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
    await ensureGatePassApprovalStatus();

    const issueNumberText = body.issueNumber?.trim() || null;
    let issueId: string | null = null;
    if (issueNumberText) {
      const iss = await pool.query<{ id: string }>(
        `SELECT id FROM issue WHERE issue_number = $1 LIMIT 1`,
        [issueNumberText],
      );
      if ((iss.rowCount ?? 0) > 0) {
        issueId = iss.rows[0].id;
      }
    }

    const gpRes = await pool.query<{ n: string }>(
      `SELECT 'GP-' || nextval('tracebar_gate_pass_seq')::text AS n`,
    );
    const gatePassNumber = gpRes.rows[0].n;

    const ins = await pool.query<{ id: string; gate_pass_number: string }>(
      `INSERT INTO gate_pass (
        issue_id, gate_pass_number, gate_pass_date, issue_number_text, item_name, issue_quantity,
        receipt_number, supplier, return_type, return_date, recipient, contact, location_details,
        approval_status
      ) VALUES (
        $1, $2, $3::date, $4, $5, $6,
        $7, $8, $9, $10::date, $11, $12, $13,
        'pending'
      ) RETURNING id, gate_pass_number`,
      [
        issueId,
        gatePassNumber,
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
      ],
    );

    return NextResponse.json(
      { id: ins.rows[0].id, gatePassNumber: ins.rows[0].gate_pass_number },
      { status: 201 },
    );
  } catch (error: unknown) {
    console.error("POST /api/gate-passes:", error);
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code: string }).code)
        : "";
    if (code === "23505") {
      return NextResponse.json(
        { message: "Gate pass number conflict. Retry save." },
        { status: 409 },
      );
    }
    if (code === "42P01") {
      return NextResponse.json(
        {
          message:
            'Database setup incomplete: table "gate_pass" is missing. Run database/migration-gate-pass.sql against your Postgres database (or apply the gate_pass section from database/init.sql).',
        },
        { status: 500 },
      );
    }
    return NextResponse.json({ message: "Could not save gate pass." }, { status: 500 });
  }
}
