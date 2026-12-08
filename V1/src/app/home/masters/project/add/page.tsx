"use client";

import Link from "next/link";
import { FormEvent, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { HomeShell } from "../../../HomeShell";
import { navigateHomeMenu } from "../../../navigateHomeMenu";
import homeStyles from "../../../page.module.css";
import pj from "../project.module.css";

type ReceiptRow = {
  id: string;
  receipt_number: string;
  supplier_name: string;
  item_name: string;
  item_quantity: string | null;
  item_quantity_remaining: string | null;
  bill_date: string;
  received_date: string;
};

function parseQty(s: string | null | undefined): number {
  if (s == null || String(s).trim() === "") {
    return 0;
  }
  const n = Number(String(s).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function slugPreview(name: string): string {
  const t = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return t.slice(0, 42) || "your-project";
}

function formatClock(d: Date): string {
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export default function AddProjectPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("active");
  const [receiptSearch, setReceiptSearch] = useState("");
  const deferredSearch = useDeferredValue(receiptSearch);
  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [receiptsError, setReceiptsError] = useState<string | null>(null);
  const [receiptsSyncedAt, setReceiptsSyncedAt] = useState<Date | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onMenu = useCallback(
    (label: string) => {
      navigateHomeMenu(router, label);
    },
    [router],
  );

  const loadReceipts = useCallback(async () => {
    setReceiptsError(null);
    try {
      const res = await fetch("/api/receipts", { cache: "no-store" });
      const data = (await res.json()) as { message?: string; receipts?: ReceiptRow[] };
      if (!res.ok) {
        setReceiptsError(data.message ?? "Could not load receipts.");
        return;
      }
      setReceipts(data.receipts ?? []);
      setReceiptsSyncedAt(new Date());
    } catch {
      setReceiptsError("Could not load receipts.");
    }
  }, []);

  useEffect(() => {
    void loadReceipts();
  }, [loadReceipts]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadReceipts();
      }
    }, 12_000);
    return () => window.clearInterval(id);
  }, [loadReceipts]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") {
        void loadReceipts();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [loadReceipts]);

  const filteredReceipts = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) {
      return receipts;
    }
    return receipts.filter((r) => {
      return (
        r.receipt_number.toLowerCase().includes(q) ||
        r.supplier_name.toLowerCase().includes(q) ||
        r.item_name.toLowerCase().includes(q)
      );
    });
  }, [receipts, deferredSearch]);

  const live = useMemo(() => {
    const selected = receipts.filter((r) => selectedIds.has(r.id));
    const totalReceived = selected.reduce((acc, r) => acc + parseQty(r.item_quantity), 0);
    const totalRemaining = selected.reduce((acc, r) => acc + parseQty(r.item_quantity_remaining), 0);
    const suppliers = new Set(selected.map((r) => r.supplier_name));
    const descWords = description.trim() ? description.trim().split(/\s+/).filter(Boolean).length : 0;
    return {
      selected,
      totalReceived,
      totalRemaining,
      supplierCount: suppliers.size,
      descWords,
    };
  }, [receipts, selectedIds, description]);

  function toggleId(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          status,
          receiptIds: Array.from(selectedIds),
        }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) {
        setSubmitError(data.message ?? "Could not save project.");
        return;
      }
      router.push("/home/masters/project");
    } finally {
      setBusy(false);
    }
  }

  const nameLen = name.length;
  const slug = slugPreview(name);

  return (
    <HomeShell selectedMenu="Project" onSelectMenu={onMenu}>
      <header className={homeStyles.pageIntro}>
        <span className={homeStyles.kicker}>Masters</span>
        <h2 className={homeStyles.pageTitle}>Add project</h2>
        <p className={homeStyles.pageLead}>
          Define a project and attach receipts in one place. The live panel updates as you type, search, and tick rows — receipt
          data refreshes automatically every few seconds while you stay on this page.
        </p>
      </header>

      <form onSubmit={onSubmit}>
        {submitError ? <p className={pj.formError}>{submitError}</p> : null}

        <div className={pj.addGrid}>
          <div className={pj.formCard}>
            <div className={pj.field}>
              <label className={pj.fieldLabel} htmlFor="project-name">
                Project name
              </label>
              <input
                id="project-name"
                className={pj.input}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Line fit — Hangar B"
                maxLength={200}
                required
                autoComplete="off"
              />
              <p className={pj.fieldHint}>
                {nameLen} / 200 characters · folder-style key: <span className={pj.mono}>{slug}</span>
              </p>
            </div>

            <div className={pj.field}>
              <label className={pj.fieldLabel} htmlFor="project-desc">
                Description
              </label>
              <textarea
                id="project-desc"
                className={pj.textarea}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Scope, customer, or internal notes…"
                maxLength={4000}
              />
              <p className={pj.fieldHint}>
                {live.descWords} word{live.descWords === 1 ? "" : "s"} · streams into the summary card as you write
              </p>
            </div>

            <div className={pj.field}>
              <label className={pj.fieldLabel} htmlFor="project-status">
                Status
              </label>
              <select id="project-status" className={pj.select} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="active">Active</option>
                <option value="on_hold">On hold</option>
                <option value="closed">Closed</option>
              </select>
            </div>

            <div className={pj.field}>
              <label className={pj.fieldLabel} htmlFor="receipt-filter">
                Link receipts
              </label>
              <input
                id="receipt-filter"
                className={pj.input}
                value={receiptSearch}
                onChange={(e) => setReceiptSearch(e.target.value)}
                placeholder="Filter by receipt no., supplier, or item…"
                autoComplete="off"
              />
              {receiptsError ? <p className={pj.fieldHint} style={{ color: "#b91c1c" }}>{receiptsError}</p> : null}
              <div className={pj.receiptPicker} style={{ marginTop: 8 }}>
                {filteredReceipts.length === 0 ? (
                  <p style={{ margin: 12, fontSize: "0.8125rem", color: "#64748b" }}>No matching receipts.</p>
                ) : (
                  filteredReceipts.map((r) => (
                    <label key={r.id} className={pj.receiptRow}>
                      <input type="checkbox" checked={selectedIds.has(r.id)} onChange={() => toggleId(r.id)} />
                      <div className={pj.receiptMeta}>
                        <p className={pj.receiptTitle}>{r.item_name}</p>
                        <p className={pj.receiptSub}>
                          <span className={pj.mono}>{r.receipt_number}</span> · {r.supplier_name} · recv {r.received_date}
                        </p>
                      </div>
                    </label>
                  ))
                )}
              </div>
            </div>

            <div className={pj.modalActions}>
              <Link href="/home/masters/project" className={pj.btnGhost} style={{ textDecoration: "none" }}>
                Cancel
              </Link>
              <button type="submit" className={pj.btnPrimary} disabled={busy}>
                {busy ? "Saving…" : "Create project"}
              </button>
            </div>
          </div>

          <aside className={pj.liveCard} aria-label="Live project summary">
            <p className={pj.liveKicker}>Live workspace</p>
            <h3 className={pj.liveTitle}>{name.trim() || "Untitled project"}</h3>

            <div className={pj.livePulseRow}>
              <span className={pj.pulseDot} aria-hidden />
              <span>
                Receipts feed {receiptsSyncedAt ? <>synced {formatClock(receiptsSyncedAt)}</> : "loading…"} ·{" "}
                {receipts.length} in catalog
              </span>
            </div>

            <div className={pj.liveMetrics}>
              <div className={pj.metric}>
                <p className={pj.metricLabel}>Receipts linked</p>
                <p className={pj.metricValue}>{selectedIds.size}</p>
              </div>
              <div className={pj.metric}>
                <p className={pj.metricLabel}>Suppliers</p>
                <p className={pj.metricValue}>{live.supplierCount}</p>
              </div>
              <div className={pj.metric}>
                <p className={pj.metricLabel}>Qty received (sum)</p>
                <p className={pj.metricValue}>{live.totalReceived.toLocaleString()}</p>
              </div>
              <div className={pj.metric}>
                <p className={pj.metricLabel}>Qty remaining (sum)</p>
                <p className={pj.metricValue}>{selectedIds.size === 0 ? "—" : live.totalRemaining.toLocaleString()}</p>
              </div>
            </div>

            <p style={{ margin: "0 0 10px", fontSize: "0.75rem", color: "#94a3b8", lineHeight: 1.45 }}>
              Document code is issued on save (sequence <span className={pj.mono}>PRJ-*</span>), same pattern as stock receipts (
              <span className={pj.mono}>RCP-*</span>).
            </p>

            {live.selected.length === 0 ? (
              <p style={{ margin: 0, fontSize: "0.8125rem", color: "#64748b" }}>Select receipts to see a compact pick list.</p>
            ) : (
              <table className={pj.miniTable}>
                <thead>
                  <tr>
                    <th>Receipt</th>
                    <th>Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {live.selected.slice(0, 8).map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link href={`/home/receipt/${r.id}/view`} style={{ color: "#5eead4", textDecoration: "none" }}>
                          {r.receipt_number}
                        </Link>
                        <div style={{ fontSize: "0.65rem", color: "#94a3b8", marginTop: 2 }}>{r.item_name}</div>
                      </td>
                      <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{r.item_quantity ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {live.selected.length > 8 ? (
              <p style={{ margin: "10px 0 0", fontSize: "0.72rem", color: "#64748b" }}>
                +{live.selected.length - 8} more in this project
              </p>
            ) : null}
          </aside>
        </div>
      </form>
    </HomeShell>
  );
}
