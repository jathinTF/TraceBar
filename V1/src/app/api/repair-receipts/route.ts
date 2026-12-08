import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { ensureRepairReceiptExtendedColumns } from "@/lib/ensure-repairreceipt-schema";

type RepairReceiptListRow = {
  id: string;
  ref_no: string;
  document_num: string;
  received_date: string;
  supplier_name: string;
  item_name: string | null;
  item_code: string | null;
  received_qty: string | number;
};

export async function GET() {
  try {
    await ensureRepairReceiptExtendedColumns();
    const result = await pool.query<RepairReceiptListRow>(
      `SELECT rr.id,
              rr.ref_no,
              rep.repair_number AS document_num,
              rr.received_date::text AS received_date,
              COALESCE(NULLIF(trim(rr.supplier), ''), s.name, '') AS supplier_name,
              rr.item_name,
              r.item_code,
              rr.received_qty
       FROM repairreceipt rr
       JOIN repair rep ON rep.id = rr.repair_id
       JOIN issue i ON i.id = rep.issue_id
       JOIN receipt r ON r.id = i.receipt_id
       JOIN supplier s ON s.id = r.supplier_id
       ORDER BY rr.created_at DESC
       LIMIT 500`,
    );
    return NextResponse.json({ repairReceipts: result.rows }, { status: 200 });
  } catch (error) {
    console.error("GET /api/repair-receipts:", error);
    return NextResponse.json(
      { message: "Could not load repair receipts." },
      { status: 500 },
    );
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
      repairNumber?: string;
      receivedDate?: string;
      receivedQty?: string;
      itemName?: string;
      documentDate?: string;
      supplier?: string;
      receipt?: string;
      problemDescription?: string;
      address?: string;
      itemPartNumber?: string;
      issueQuantity?: string;
      itemSerialNumber?: string;
      barcode?: string;
      repairQuantity?: string;
      comments?: string;
    };

    const repairNumber = body.repairNumber?.trim();
    const receivedDate = body.receivedDate?.trim();
    const receivedQty = parseNum(body.receivedQty ?? "");

    if (!repairNumber || !receivedDate || receivedQty === null) {
      return NextResponse.json(
        { message: "Repair document, received date, and received quantity are required." },
        { status: 400 },
      );
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await ensureRepairReceiptExtendedColumns(client);
      const rep = await client.query<{ id: string }>(
        `SELECT id FROM repair WHERE repair_number = $1 LIMIT 1`,
        [repairNumber],
      );
      if (rep.rowCount === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { message: `No repair found with number "${repairNumber}".` },
          { status: 400 },
        );
      }

      const refRes = await client.query<{ n: string }>(
        `SELECT 'RR-' || nextval('tracebar_repair_rcpt_seq')::text AS n`,
      );
      const refNo = refRes.rows[0].n;

      const ins = await client.query<{ id: string; ref_no: string }>(
        `INSERT INTO repairreceipt (
          repair_id, ref_no, received_date, received_qty, item_name,
          supplier, receipt_ref, problem_description, delivery_address,
          item_part_number, item_serial_number, barcode, issue_qty, repair_qty,
          comments, document_date
        ) VALUES (
          $1, $2, $3::date, $4, $5,
          $6, $7, $8, $9,
          $10, $11, $12, $13, $14,
          $15, $16::date
        ) RETURNING id, ref_no`,
        [
          rep.rows[0].id,
          refNo,
          receivedDate,
          receivedQty,
          body.itemName?.trim() || null,
          body.supplier?.trim() || null,
          body.receipt?.trim() || null,
          body.problemDescription?.trim() || null,
          body.address?.trim() || null,
          body.itemPartNumber?.trim() || null,
          body.itemSerialNumber?.trim() || null,
          body.barcode?.trim() || null,
          parseNum(body.issueQuantity),
          parseNum(body.repairQuantity),
          body.comments?.trim() || null,
          body.documentDate?.trim() || null,
        ],
      );
      await client.query("COMMIT");
      return NextResponse.json(
        { id: ins.rows[0].id, refNo: ins.rows[0].ref_no },
        { status: 201 },
      );
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (error: unknown) {
    console.error("POST /api/repair-receipts:", error);
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: string }).code === "23505"
    ) {
      return NextResponse.json(
        { message: "Reference number conflict. Retry save." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { message: "Could not save repair receipt." },
      { status: 500 },
    );
  }
}
