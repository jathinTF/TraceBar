"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { HomeShell } from "../../../HomeShell";
import { navigateHomeMenu } from "../../../navigateHomeMenu";
import detail from "../../../transaction-detail.module.css";

const STATUS_OPTS = ["open", "in_progress", "received", "closed"];

export default function RepairEditPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const [repairNumber, setRepairNumber] = useState("");
  const [issueNumber, setIssueNumber] = useState("");
  const [documentDate, setDocumentDate] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [problemDescription, setProblemDescription] = useState("");
  const [address, setAddress] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemCode, setItemCode] = useState("");
  const [itemPartNumber, setItemPartNumber] = useState("");
  const [issueQuantity, setIssueQuantity] = useState("");
  const [repairQuantity, setRepairQuantity] = useState("");
  const [itemSerialNumber, setItemSerialNumber] = useState("");
  const [barcode, setBarcode] = useState("");
  const [status, setStatus] = useState("open");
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
        const res = await fetch("/api/repairs/" + id);
        const d = (await res.json()) as Record<string, string | null>;
        if (!res.ok) {
          throw new Error(String((d as { message?: string }).message ?? "Not found"));
        }
        if (!c) {
          setRepairNumber(d.repair_number ?? "");
          setIssueNumber(d.issue_number ?? "");
          setDocumentDate((d.document_date ?? "").slice(0, 10));
          setDeliveryDate((d.delivery_date ?? "").slice(0, 10));
          setProblemDescription(d.problem_description ?? "");
          setAddress(d.address ?? "");
          setItemName(d.item_name ?? "");
          setItemCode(d.item_code ?? "");
          setItemPartNumber(d.item_part_number ?? "");
          setIssueQuantity(d.issue_quantity != null ? String(d.issue_quantity) : "");
          setRepairQuantity(d.repair_quantity != null ? String(d.repair_quantity) : "");
          setItemSerialNumber(d.item_serial_number ?? "");
          setBarcode(d.barcode ?? "");
          setStatus(d.status ?? "open");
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
      const res = await fetch("/api/repairs/" + id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          issueNumber,
          documentDate,
          deliveryDate,
          problemDescription,
          address,
          itemName,
          itemPartNumber,
          issueQuantity,
          repairQuantity,
          itemSerialNumber,
          barcode,
          status,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setErr(data.message ?? "Save failed");
        return;
      }
      router.push("/home/repair/" + id + "/view");
    } finally {
      setSaving(false);
    }
  }

  return (
    <HomeShell selectedMenu="Repair" onSelectMenu={onMenu}>
      <div className={detail.page}>
        <div className={detail.toolbar}>
          <div className={detail.toolbarLeft}>
            <Link href={"/home/repair/" + id + "/view"} className={detail.backLink}>
              ← Back to view
            </Link>
            <h1 className={detail.title}>Edit repair</h1>
            <p className={detail.subtitle}>Repair number is fixed</p>
          </div>
        </div>
        <div className={detail.card + " " + detail.cardAccent}>
          {loading ? (
            <p className={detail.loadingState}>Loading…</p>
          ) : (
            <form onSubmit={onSubmit}>
              <div className={detail.formGrid}>
                <label className={detail.formField}>
                  <span>Repair no.</span>
                  <input value={repairNumber} readOnly className={detail.inputReadOnly} />
                </label>
                <label className={detail.formField}>
                  <span>Issue no.</span>
                  <input value={issueNumber} onChange={(e) => setIssueNumber(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Status</span>
                  <select value={status} onChange={(e) => setStatus(e.target.value)} required>
                    {STATUS_OPTS.map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={detail.formField}>
                  <span>Document date</span>
                  <input type="date" value={documentDate} onChange={(e) => setDocumentDate(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Delivery date</span>
                  <input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
                </label>
                <label className={detail.formField}>
                  <span>Item code</span>
                  <input value={itemCode} readOnly className={detail.inputReadOnly} />
                </label>
                <label className={detail.formField}>
                  <span>Part number</span>
                  <input value={itemPartNumber} onChange={(e) => setItemPartNumber(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Issue qty</span>
                  <input value={issueQuantity} onChange={(e) => setIssueQuantity(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Repair qty</span>
                  <input value={repairQuantity} onChange={(e) => setRepairQuantity(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Serial</span>
                  <input value={itemSerialNumber} onChange={(e) => setItemSerialNumber(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Barcode</span>
                  <input value={barcode} onChange={(e) => setBarcode(e.target.value)} required />
                </label>
                <label className={detail.formField} style={{ gridColumn: "1 / -1" }}>
                  <span>Problem description</span>
                  <textarea value={problemDescription} onChange={(e) => setProblemDescription(e.target.value)} rows={3} required />
                </label>
                <label className={detail.formField} style={{ gridColumn: "1 / -1" }}>
                  <span>Address</span>
                  <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={3} required />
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
                  <Link href={"/home/repair/" + id + "/view"} className={detail.secondaryBtn}>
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
