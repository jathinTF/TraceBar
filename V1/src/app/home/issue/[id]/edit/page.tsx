"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { HomeShell } from "../../../HomeShell";
import { navigateHomeMenu } from "../../../navigateHomeMenu";
import detail from "../../../transaction-detail.module.css";

export default function IssueEditPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const [issueNumber, setIssueNumber] = useState("");
  const [issueName, setIssueName] = useState("");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [itemName, setItemName] = useState("");
  const [qty, setQty] = useState("");
  const [itemCode, setItemCode] = useState("");
  const [itemPartNumber, setItemPartNumber] = useState("");
  const [barcode, setBarcode] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const onMenu = useCallback((l: string) => navigateHomeMenu(router, l), [router]);

  useEffect(() => {
    if (!id) {
      return;
    }
    let c = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/issues/${id}`);
        const d = (await res.json()) as Record<string, string | null>;
        if (!res.ok) {
          throw new Error((d as { message?: string }).message ?? "Not found");
        }
        if (!c) {
          setIssueNumber(d.issue_number ?? "");
          setIssueName(String(d.issue_name ?? ""));
          setReceiptNumber(d.receipt_number ?? "");
          setIssueDate((d.issue_date ?? "").slice(0, 10));
          setItemName(d.item_name ?? "");
          setQty(d.qty != null ? String(d.qty) : "");
          setItemCode(d.item_code ?? "");
          setItemPartNumber(d.item_part_number ?? "");
          setBarcode(d.barcode ?? "");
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

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/issues/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receiptNumber,
          issueDate,
          issueName,
          itemName,
          qty,
          itemCode,
          itemPartNumber,
          barcode,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setErr(data.message ?? "Save failed");
        return;
      }
      router.push(`/home/issue/${id}/view`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <HomeShell selectedMenu="Issue" onSelectMenu={onMenu}>
      <div className={detail.page}>
        <div className={detail.toolbar}>
          <div className={detail.toolbarLeft}>
            <Link href={`/home/issue/${id}/view`} className={detail.backLink}>
              ← Back to view
            </Link>
            <h1 className={detail.title}>Edit issue</h1>
            <p className={detail.subtitle}>Issue number is fixed. You can change the receipt link.</p>
          </div>
        </div>
        <div className={`${detail.card} ${detail.cardAccent}`}>
          {loading ? (
            <p className={detail.loadingState}>Loading…</p>
          ) : (
            <form onSubmit={onSubmit}>
              <div className={detail.formGrid}>
                <label className={detail.formField}>
                  <span>Issue no.</span>
                  <input value={issueNumber} readOnly className={detail.inputReadOnly} />
                </label>
                <label className={detail.formField}>
                  <span>Issue name</span>
                  <input value={issueName} onChange={(e) => setIssueName(e.target.value)} />
                </label>
                <label className={detail.formField}>
                  <span>Receipt no.</span>
                  <input value={receiptNumber} onChange={(e) => setReceiptNumber(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Issue date</span>
                  <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Quantity</span>
                  <input value={qty} onChange={(e) => setQty(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Item code</span>
                  <input value={itemCode} onChange={(e) => setItemCode(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Part number</span>
                  <input value={itemPartNumber} onChange={(e) => setItemPartNumber(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Barcode</span>
                  <input value={barcode} onChange={(e) => setBarcode(e.target.value)} required />
                </label>
              </div>
              {err ? (
                <p className={detail.formError} role="alert">
                  {err}
                </p>
              ) : null}
              <div className={detail.toolbar} style={{ marginTop: 20, marginBottom: 0 }}>
                <div />
                <div className={detail.toolbarRight}>
                  <Link href={`/home/issue/${id}/view`} className={detail.secondaryBtn}>
                    Cancel
                  </Link>
                  <button type="submit" className={detail.primaryBtn} disabled={saving}>
                    {saving ? "Saving…" : "Save changes"}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </HomeShell>
  );
}
