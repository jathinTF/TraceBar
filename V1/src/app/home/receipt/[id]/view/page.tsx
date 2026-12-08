"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { HomeShell } from "../../../HomeShell";
import { navigateHomeMenu } from "../../../navigateHomeMenu";
import detail from "../../../transaction-detail.module.css";
import { ean13PngPayload } from "@/lib/ean13";

type Row = Record<string, string | number | null | unknown>;
type UnitRow = { unit_index: number; barcode: string };
type AttachmentRow = {
  id: string;
  kind: string;
  original_filename: string;
  content_type: string;
};

function val(v: unknown) {
  if (v === null || v === undefined || v === "") {
    return "—";
  }
  return String(v);
}

function dateStr(s: string | null | undefined) {
  if (!s) {
    return "—";
  }
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function normalizeAttachments(raw: unknown): AttachmentRow[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: AttachmentRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const o = item as Record<string, unknown>;
    const id = o.id != null ? String(o.id) : "";
    const original_filename = o.original_filename != null ? String(o.original_filename) : "";
    if (!id || !original_filename) {
      continue;
    }
    out.push({
      id,
      kind: o.kind != null ? String(o.kind) : "",
      original_filename,
      content_type:
        o.content_type != null ? String(o.content_type) : "application/octet-stream",
    });
  }
  return out;
}

export default function ReceiptViewPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const [row, setRow] = useState<Row | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const onMenu = useCallback(
    (l: string) => navigateHomeMenu(router, l),
    [router],
  );

  useEffect(() => {
    if (!id) {
      return;
    }
    let c = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/receipts/${id}`, { cache: "no-store" });
        const data = (await res.json()) as Row & { message?: string; units?: UnitRow[] };
        if (!res.ok) {
          throw new Error(data.message ?? "Not found");
        }
        if (!c) {
          setRow(data);
        }
      } catch (e) {
        if (!c) {
          setErr(e instanceof Error ? e.message : "Error");
        }
      } finally {
        if (!c) {
          setLoading(false);
        }
      }
    })();
    return () => {
      c = true;
    };
  }, [id]);

  const units: UnitRow[] = Array.isArray(row?.units)
    ? (row!.units as UnitRow[]).filter(
        (u) => u && typeof u.unit_index === "number" && typeof u.barcode === "string",
      )
    : [];

  const attachments = row ? normalizeAttachments(row.attachments) : [];
  const productAttachments = attachments.filter((a) => a.kind === "product");
  const installationAttachments = attachments.filter((a) => a.kind === "installation");

  return (
    <HomeShell selectedMenu="Receipt" onSelectMenu={onMenu}>
      <div className={detail.page}>
        <div className={detail.toolbar}>
          <div className={detail.toolbarLeft}>
            <Link href="/home?view=receipt" className={detail.backLink}>
              ← Back to receipts
            </Link>
            <h1 className={detail.title}>Receipt</h1>
            <p className={detail.subtitle}>Receipt details</p>
          </div>
          <div className={detail.toolbarRight}>
            {row ? (
              <>
                {units.length > 0 ? (
                  <a
                    href={`/api/receipts/${id}/barcodes-zip`}
                    className={detail.secondaryBtn}
                    download
                  >
                    Download barcodes (ZIP)
                  </a>
                ) : null}
                <Link href={`/home/receipt/${id}/edit`} className={detail.primaryBtn}>
                  Edit
                </Link>
              </>
            ) : null}
          </div>
        </div>
        <div className={`${detail.card} ${detail.cardAccent}`}>
          {loading ? (
            <p className={detail.loadingState}>Loading…</p>
          ) : err ? (
            <p className={detail.formError}>{err}</p>
          ) : row ? (
            <dl className={detail.grid}>
              <div className={detail.field}>
                <dt>Receipt no.</dt>
                <dd>{val(row.receipt_number)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Supplier</dt>
                <dd>{val(row.supplier_name)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Bill number</dt>
                <dd>{val(row.bill_number)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Bill date</dt>
                <dd>{dateStr(row.bill_date as string)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Received date</dt>
                <dd>{dateStr(row.received_date as string)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Item quantity</dt>
                <dd>{val(row.item_quantity)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Unit price</dt>
                <dd>{val(row.unit_price)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Item code</dt>
                <dd>{val(row.item_code)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Item part number</dt>
                <dd>{val(row.item_part_number)}</dd>
              </div>
              {row.trace_kind ? (
                <div className={detail.field}>
                  <dt>Master trace</dt>
                  <dd>
                    <Link href="/home/masters/product">
                      {String(row.trace_kind).toUpperCase()} {val(row.trace_item_code)}
                    </Link>
                  </dd>
                </div>
              ) : null}
              <div className={detail.field}>
                <dt>Serial number</dt>
                <dd>{val(row.item_serial_number)}</dd>
              </div>
              <div className={detail.field} style={{ gridColumn: "1 / -1" }}>
                <dt>Delivery address</dt>
                <dd>{val(row.delivery_address)}</dd>
              </div>
            </dl>
          ) : null}
          {row ? (
            <div className={detail.attachmentSection}>
              <h2 className={detail.sectionTitle}>Attachments</h2>
              <p className={detail.sectionLead}>
                Files saved with this receipt. Add files when creating the receipt or from Edit.
              </p>

              <p className={detail.attachmentHeading}>Product</p>
              {productAttachments.length === 0 ? (
                <p className={detail.sectionLead} style={{ marginBottom: 18 }}>
                  No product attachments.
                </p>
              ) : (
                <ul className={detail.attachmentUl}>
                  {productAttachments.map((a) => (
                    <li key={a.id} className={detail.attachmentLi}>
                      <a
                        href={`/api/receipts/${id}/attachments/${a.id}`}
                        className={detail.barcodeDownloadLink}
                        download={a.original_filename}
                      >
                        {a.original_filename}
                      </a>
                    </li>
                  ))}
                </ul>
              )}

              <p className={detail.attachmentHeading} style={{ marginTop: 8 }}>
                Installation
              </p>
              {installationAttachments.length === 0 ? (
                <p className={detail.sectionLead}>No installation attachments.</p>
              ) : (
                <ul className={detail.attachmentUl}>
                  {installationAttachments.map((a) => (
                    <li key={a.id} className={detail.attachmentLi}>
                      <a
                        href={`/api/receipts/${id}/attachments/${a.id}`}
                        className={detail.barcodeDownloadLink}
                        download={a.original_filename}
                      >
                        {a.original_filename}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
          {row && units.length > 0 ? (
            <div style={{ marginTop: 28 }}>
              <h2 className={detail.sectionTitle}>Unit barcodes (EAN-13)</h2>
              <p className={detail.sectionLead}>
                One EAN-13 per unit ({units.length} total).                 Digits encode this receipt&apos;s number
                (middle six) and unit index (last five before the check digit). Use PNG for each unit or
                the ZIP for all; labels match a bordered, portrait layout with uniform bar height.
              </p>
              <div className={detail.tableWrap}>
                <table className={detail.unitTable}>
                  <thead>
                    <tr>
                      <th scope="col">Unit</th>
                      <th scope="col">Barcode</th>
                      <th scope="col">Download</th>
                    </tr>
                  </thead>
                  <tbody>
                    {units.map((u) => {
                      const pngCode =
                        row && row.receipt_number != null
                          ? ean13PngPayload(String(row.receipt_number), u.unit_index, u.barcode)
                          : null;
                      return (
                        <tr key={`${u.unit_index}-${u.barcode}`}>
                          <td>{u.unit_index}</td>
                          <td>
                            <div className={detail.ean13Cell}>
                              {pngCode ? (
                                <img
                                  src={`/api/barcode/ean13/${pngCode}`}
                                  alt={`EAN-13 barcode ${pngCode}`}
                                  width={302}
                                  className={detail.ean13BarcodeImg}
                                />
                              ) : null}
                              <code className={detail.barcodeCell}>{u.barcode}</code>
                            </div>
                          </td>
                          <td>
                            {pngCode ? (
                              <a
                                className={detail.barcodeDownloadLink}
                                href={`/api/barcode/ean13/${pngCode}?download=1`}
                                download={`EAN-${pngCode}.png`}
                              >
                                PNG
                              </a>
                            ) : (
                              <span className={detail.barcodeDownloadMuted}>—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </HomeShell>
  );
}
