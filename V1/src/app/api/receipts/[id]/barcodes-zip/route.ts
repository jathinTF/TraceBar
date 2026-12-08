import JSZip from "jszip";
import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isUuid } from "@/lib/id-validation";
import { renderEan13LabelPng } from "@/lib/ean13-barcode-image";
import { ean13PngPayload } from "@/lib/ean13";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid receipt id." }, { status: 400 });
  }

  try {
    const hdr = await pool.query<{ receipt_number: string }>(
      `SELECT receipt_number FROM receipt WHERE id = $1`,
      [id],
    );
    if (hdr.rowCount === 0) {
      return NextResponse.json({ message: "Receipt not found." }, { status: 404 });
    }
    const receiptNumber = hdr.rows[0].receipt_number;

    const units = await pool.query<{ unit_index: number; barcode: string }>(
      `SELECT unit_index, barcode FROM receipt_unit WHERE receipt_id = $1 ORDER BY unit_index`,
      [id],
    );
    if (units.rowCount === 0) {
      return NextResponse.json({ message: "No units on this receipt." }, { status: 404 });
    }

    const zip = new JSZip();
    const folder = zip.folder("barcodes");
    if (!folder) {
      return NextResponse.json({ message: "Could not create archive." }, { status: 500 });
    }

    const slug = receiptNumber.replace(/[^a-zA-Z0-9-]+/g, "_");
    let added = 0;

    for (const u of units.rows) {
      const code = ean13PngPayload(receiptNumber, u.unit_index, u.barcode);
      if (!code) {
        continue;
      }
      const png = await renderEan13LabelPng(code);
      const name = `${slug}_unit-${String(u.unit_index).padStart(4, "0")}_${code}.png`;
      folder.file(name, png);
      added += 1;
    }

    if (added === 0) {
      return NextResponse.json({ message: "No EAN-13 barcodes could be generated." }, { status: 400 });
    }

    const buf = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
    });

    const filename = `${slug}-barcodes.zip`.replace(/[^\w.-]+/g, "_");
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("GET /api/receipts/[id]/barcodes-zip:", error);
    return NextResponse.json({ message: "Could not build barcode archive." }, { status: 500 });
  }
}
