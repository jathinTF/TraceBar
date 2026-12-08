import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

type RepairListRow = {
  id: string;
  repair_number: string;
  item_name: string | null;
  document_date: string;
  delivery_date: string | null;
  supplier_id: string;
  supplier_name: string;
  receipt_number: string;
  issue_quantity: string | number | null;
  repair_quantity: string | number | null;
  item_part_number: string | null;
  item_code: string | null;
  item_serial_number: string | null;
  barcode: string | null;
  problem_description: string | null;
  address: string | null;
  status: string;
};

export async function GET() {
  try {
    const result = await pool.query<RepairListRow>(
      `SELECT rep.id,
              rep.repair_number,
              rep.item_name,
              rep.document_date::text AS document_date,
              rep.delivery_date::text AS delivery_date,
              r.supplier_id,
              s.name AS supplier_name,
              r.receipt_number,
              rep.issue_quantity,
              rep.repair_quantity,
              rep.item_part_number,
              r.item_code,
              rep.item_serial_number,
              rep.barcode,
              rep.problem_description,
              rep.address,
              rep.status
       FROM repair rep
       JOIN issue i ON i.id = rep.issue_id
       JOIN receipt r ON r.id = i.receipt_id
       JOIN supplier s ON s.id = r.supplier_id
       ORDER BY rep.created_at DESC
       LIMIT 500`,
    );
    return NextResponse.json({ repairs: result.rows }, { status: 200 });
  } catch (error) {
    console.error("GET /api/repairs:", error);
    return NextResponse.json({ message: "Could not load repairs." }, { status: 500 });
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
      supplier?: string;
      receiptNumber?: string;
    };

    const issueNumber = body.issueNumber?.trim();
    const documentDate = body.documentDate?.trim();

    if (!issueNumber || !documentDate) {
      return NextResponse.json(
        { message: "Issue number and document date are required." },
        { status: 400 },
      );
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const iss = await client.query<{ id: string }>(
        `SELECT id FROM issue WHERE issue_number = $1 LIMIT 1`,
        [issueNumber],
      );
      if (iss.rowCount === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { message: `No issue found with number "${issueNumber}".` },
          { status: 400 },
        );
      }

      const ins = await client.query<{ repair_number: string; id: string }>(
        `INSERT INTO repair (
          issue_id, repair_number, document_date, delivery_date, problem_description,
          repair_quantity, issue_quantity, address, item_name, item_part_number,
          item_serial_number, barcode, status
        ) VALUES (
          $1,
          'RPR-' || nextval('tracebar_repair_seq')::text,
          $2::date,
          $3::date,
          $4,
          $5,
          $6,
          $7,
          $8,
          $9,
          $10,
          $11,
          'open'
        ) RETURNING id, repair_number`,
        [
          iss.rows[0].id,
          documentDate,
          body.deliveryDate?.trim() || null,
          body.problemDescription?.trim() || null,
          parseNum(body.repairQuantity),
          parseNum(body.issueQuantity),
          body.address?.trim() || null,
          body.itemName?.trim() || null,
          body.itemPartNumber?.trim() || null,
          body.itemSerialNumber?.trim() || null,
          body.barcode?.trim() || null,
        ],
      );
      await client.query("COMMIT");
      return NextResponse.json(
        { id: ins.rows[0].id, repairNumber: ins.rows[0].repair_number },
        { status: 201 },
      );
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (error: unknown) {
    console.error("POST /api/repairs:", error);
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: string }).code === "23505"
    ) {
      return NextResponse.json(
        { message: "Repair number conflict. Retry save." },
        { status: 409 },
      );
    }
    return NextResponse.json({ message: "Could not save repair." }, { status: 500 });
  }
}
