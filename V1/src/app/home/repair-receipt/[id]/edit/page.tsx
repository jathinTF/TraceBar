"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { HomeShell } from "../../../HomeShell";
import { navigateHomeMenu } from "../../../navigateHomeMenu";
import detail from "../../../transaction-detail.module.css";

export default function RepairReceiptEditPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const [refNo, setRefNo] = useState("");
  const [repairNumber, setRepairNumber] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [receivedQty, setReceivedQty] = useState("");
  const [documentDate, setDocumentDate] = useState("");
  const [supplier, setSupplier] = useState("");
  const [receiptRef, setReceiptRef] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemCode, setItemCode] = useState("");
  const [itemPartNumber, setItemPartNumber] = useState("");
  const [issueQuantity, setIssueQuantity] = useState("");
  const [repairQuantity, setRepairQuantity] = useState("");
  const [itemSerialNumber, setItemSerialNumber] = useState("");
  const [barcode, setBarcode] = useState("");
  const [problemDescription, setProblemDescription] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [comments, setComments] = useState("");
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
        const res = await fetch("/api/repair-receipts/" + id);
        const d = (await res.json()) as Record<string, string | null>;
        if (!res.ok) {
          throw new Error(String((d as { message?: string }).message ?? "Not found"));
        }
        if (!c) {
          setRefNo(d.ref_no ?? "");
          setRepairNumber(d.repair_number ?? "");
          setReceivedDate((d.received_date ?? "").slice(0, 10));
          setReceivedQty(d.received_qty != null ? String(d.received_qty) : "");
          setDocumentDate((d.document_date ?? "").slice(0, 10));
          setSupplier(d.supplier ?? "");
          setReceiptRef(d.receipt_ref ?? "");
          setItemName(d.item_name ?? "");
          setItemCode(d.item_code ?? "");
          setItemPartNumber(d.item_part_number ?? "");
          setIssueQuantity(d.issue_qty != null ? String(d.issue_qty) : "");
          setRepairQuantity(d.repair_qty != null ? String(d.repair_qty) : "");
          setItemSerialNumber(d.item_serial_number ?? "");
          setBarcode(d.barcode ?? "");
          setProblemDescription(d.problem_description ?? "");
          setDeliveryAddress(d.delivery_address ?? "");
          setComments(d.comments ?? "");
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
      const res = await fetch("/api/repair-receipts/" + id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receivedDate,
          receivedQty,
          documentDate,
          supplier,
          receiptRef,
          itemName,
          itemPartNumber,
          issueQuantity,
          repairQuantity,
          itemSerialNumber,
          barcode,
          problemDescription,
          deliveryAddress,
          comments,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setErr(data.message ?? "Save failed");
        return;
      }
      router.push("/home/repair-receipt/" + id + "/view");
    } finally {
      setSaving(false);
    }
  }

  return (
    <HomeShell selectedMenu="Repair-Receipt" onSelectMenu={onMenu}>
      <div className={detail.page}>
        <div className={detail.toolbar}>
          <div className={detail.toolbarLeft}>
            <Link href={"/home/repair-receipt/" + id + "/view"} className={detail.backLink}>
              ← Back to view
            </Link>
            <h1 className={detail.title}>Edit repair receipt</h1>
            <p className={detail.subtitle}>Reference and repair number cannot be changed.</p>
          </div>
        </div>
        <div className={detail.card + " " + detail.cardAccent}>
          {loading ? (
            <p className={detail.loadingState}>Loading…</p>
          ) : (
            <form onSubmit={onSubmit}>
              <div className={detail.formGrid}>
                <label className={detail.formField}>
                  <span>Reference no.</span>
                  <input value={refNo} readOnly className={detail.inputReadOnly} />
                </label>
                <label className={detail.formField}>
                  <span>Repair document</span>
                  <input value={repairNumber} readOnly className={detail.inputReadOnly} />
                </label>
                <label className={detail.formField}>
                  <span>Received date</span>
                  <input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Document date</span>
                  <input type="date" value={documentDate} onChange={(e) => setDocumentDate(e.target.value)} />
                </label>
                <label className={detail.formField}>
                  <span>Supplier</span>
                  <input value={supplier} onChange={(e) => setSupplier(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Receipt ref</span>
                  <input value={receiptRef} onChange={(e) => setReceiptRef(e.target.value)} required />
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
                  <span>Repair received quantity</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={receivedQty}
                    onChange={(e) => setReceivedQty(e.target.value)}
                    required
                  />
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
                  <textarea value={problemDescription} onChange={(e) => setProblemDescription(e.target.value)} rows={2} required />
                </label>
                <label className={detail.formField} style={{ gridColumn: "1 / -1" }}>
                  <span>Address</span>
                  <textarea value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} rows={2} required />
                </label>
                <label className={detail.formField} style={{ gridColumn: "1 / -1" }}>
                  <span>Comments</span>
                  <textarea value={comments} onChange={(e) => setComments(e.target.value)} rows={2} />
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
                  <Link href={"/home/repair-receipt/" + id + "/view"} className={detail.secondaryBtn}>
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
