import { NextResponse } from "next/server";
import { renderEan13LabelPng } from "@/lib/ean13-barcode-image";
import { isValidEan13 } from "@/lib/ean13";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ value: string }> },
) {
  const { value } = await context.params;
  if (!isValidEan13(value)) {
    return NextResponse.json({ message: "Invalid EAN-13 code." }, { status: 400 });
  }
  const url = new URL(request.url);
  const download =
    url.searchParams.get("download") === "1" || url.searchParams.get("download") === "true";
  try {
    const png = await renderEan13LabelPng(value);
    const headers: Record<string, string> = {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400",
    };
    if (download) {
      headers["Content-Disposition"] = `attachment; filename="EAN-${value}.png"`;
    }
    return new NextResponse(new Uint8Array(png), {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("GET /api/barcode/ean13/[value]:", error);
    return NextResponse.json({ message: "Could not render barcode." }, { status: 500 });
  }
}
