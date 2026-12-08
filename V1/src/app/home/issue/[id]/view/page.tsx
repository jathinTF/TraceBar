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

function donly(v: unknown) {
  const s = val(v);
  if (s === "—") {
    return s;
  }
  return s.length >= 10 ? s.slice(0, 10) : s;
}

export default function IssueViewPage() {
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
        const res = await fetch("/api/issues/" + id);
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
    <HomeShell selectedMenu="Issue" onSelectMenu={onMenu}>
      <div className={detail.page}>
        <div className={detail.toolbar}>
          <div className={detail.toolbarLeft}>
            <Link href="/home?view=issue" className={detail.backLink}>
              ← Back to issues
            </Link>
            <h1 className={detail.title}>Issue</h1>
            <p className={detail.subtitle}>Issue details</p>
          </div>
          <div className={detail.toolbarRight}>
            {row ? (
              <Link href={"/home/issue/" + id + "/edit"} className={detail.primaryBtn}>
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
                <dt>Issue no.</dt>
                <dd>{val(row.issue_number)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Issue name</dt>
                <dd>{val(row.issue_name)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Receipt no.</dt>
                <dd>{val(row.receipt_number)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Issue date</dt>
                <dd>{donly(row.issue_date)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Quantity</dt>
                <dd>{val(row.qty)}</dd>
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
                <dt>Barcode</dt>
                <dd>{val(row.barcode)}</dd>
              </div>
            </dl>
          ) : null}
        </div>
      </div>
    </HomeShell>
  );
}
