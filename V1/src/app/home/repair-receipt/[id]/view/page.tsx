"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { HomeShell } from "../../../HomeShell";
import { navigateHomeMenu } from "../../../navigateHomeMenu";
import detail from "../../../transaction-detail.module.css";

type Row = Record<string, string | number | null>;

function val(v: unknown) {
  if (v === null || v === undefined || v === "") {
    return "—";
  }
  return String(v);
}

function d(v: unknown) {
  const s = val(v);
  return s === "—" ? s : s.length >= 10 ? s.slice(0, 10) : s;
}

export default function RepairReceiptViewPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const [row, setRow] = useState<Row | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const onMenu = useCallback((l: string) => navigateHomeMenu(router, l), [router]);

  useEffect(() => {
    if (!id) {
      return;
    }
    let c = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/repair-receipts/" + id);
        const data = (await res.json()) as Row & { message?: string };
        if (!res.ok) {
          throw new Error(String(data.message ?? "Not found"));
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

  return (
    <HomeShell selectedMenu="Repair-Receipt" onSelectMenu={onMenu}>
      <div className={detail.page}>
        <div className={detail.toolbar}>
          <div className={detail.toolbarLeft}>
            <Link href="/home?view=repair-receipt" className={detail.backLink}>
              ← Back to list
            </Link>
            <h1 className={detail.title}>Repair receipt</h1>
            <p className={detail.subtitle}>Return from repair</p>
          </div>
          <div className={detail.toolbarRight}>
            {row ? (
              <Link href={"/home/repair-receipt/" + id + "/edit"} className={detail.primaryBtn}>
                Edit
              </Link>
            ) : null}
          </div>
        </div>
        <div className={detail.card + " " + detail.cardAccent}>
          {loading ? (
            <p className={detail.loadingState}>Loading…</p>
          ) : err ? (
            <p className={detail.formError}>{err}</p>
          ) : row ? (
            <dl className={detail.grid}>
              <div className={detail.field}>
                <dt>Reference no.</dt>
                <dd>{val(row.ref_no)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Repair document</dt>
                <dd>{val(row.repair_number)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Received date</dt>
                <dd>{d(row.received_date)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Document date</dt>
                <dd>{d(row.document_date)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Supplier</dt>
                <dd>{val(row.supplier)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Receipt ref</dt>
                <dd>{val(row.receipt_ref)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Item code</dt>
                <dd>{val(row.item_code)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Part number</dt>
                <dd>{val(row.item_part_number)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Issue qty</dt>
                <dd>{val(row.issue_qty)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Repair qty</dt>
                <dd>{val(row.repair_qty)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Repair received quantity</dt>
                <dd>{val(row.received_qty)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Serial</dt>
                <dd>{val(row.item_serial_number)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Barcode</dt>
                <dd>{val(row.barcode)}</dd>
              </div>
              <div className={detail.field} style={{ gridColumn: "1 / -1" }}>
                <dt>Problem</dt>
                <dd>{val(row.problem_description)}</dd>
              </div>
              <div className={detail.field} style={{ gridColumn: "1 / -1" }}>
                <dt>Address</dt>
                <dd>{val(row.delivery_address)}</dd>
              </div>
              <div className={detail.field} style={{ gridColumn: "1 / -1" }}>
                <dt>Comments</dt>
                <dd>{val(row.comments)}</dd>
              </div>
            </dl>
          ) : null}
        </div>
      </div>
    </HomeShell>
  );
}
