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

function rt(v: unknown) {
  const s = val(v);
  if (s === "returnable") {
    return "Returnable";
  }
  if (s === "non-returnable") {
    return "Non-Returnable";
  }
  return s;
}

export default function GatePassViewPage() {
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
        const res = await fetch("/api/gate-passes/" + id);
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

  const issueDisplay =
    row && val(row.linked_issue_number) !== "—"
      ? val(row.linked_issue_number)
      : row
        ? val(row.issue_number_text)
        : "—";

  return (
    <HomeShell selectedMenu="Gate Pass" onSelectMenu={onMenu}>
      <div className={detail.page}>
        <div className={detail.toolbar}>
          <div className={detail.toolbarLeft}>
            <Link href="/home?view=gate-pass" className={detail.backLink}>
              ← Back to gate passes
            </Link>
            <h1 className={detail.title}>Gate pass</h1>
            <p className={detail.subtitle}>Gate pass details</p>
          </div>
          <div className={detail.toolbarRight}>
            {row ? (
              <Link href={"/home/gate-pass/" + id + "/edit"} className={detail.primaryBtn}>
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
                <dt>Gate pass no.</dt>
                <dd>{val(row.gate_pass_number)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Date</dt>
                <dd>{d(row.gate_pass_date)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Issue no.</dt>
                <dd>{issueDisplay}</dd>
              </div>
              <div className={detail.field}>
                <dt>Return type</dt>
                <dd>{rt(row.return_type)}</dd>
              </div>
              {row.return_type !== "non-returnable" ? (
                <div className={detail.field}>
                  <dt>Return date</dt>
                  <dd>{d(row.return_date)}</dd>
                </div>
              ) : null}
              <div className={detail.field}>
                <dt>Recipient</dt>
                <dd>{val(row.recipient)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Contact</dt>
                <dd>{val(row.contact)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Item name</dt>
                <dd>{val(row.item_name)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Issue quantity</dt>
                <dd>{val(row.issue_quantity)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Receipt no.</dt>
                <dd>{val(row.receipt_number)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Supplier</dt>
                <dd>{val(row.supplier)}</dd>
              </div>
              <div className={detail.field} style={{ gridColumn: "1 / -1" }}>
                <dt>Location details</dt>
                <dd>{val(row.location_details)}</dd>
              </div>
            </dl>
          ) : null}
        </div>
      </div>
    </HomeShell>
  );
}
