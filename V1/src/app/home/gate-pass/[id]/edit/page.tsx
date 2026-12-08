"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { HomeShell } from "../../../HomeShell";
import { navigateHomeMenu } from "../../../navigateHomeMenu";
import detail from "../../../transaction-detail.module.css";

export default function GatePassEditPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const [gatePassNumber, setGatePassNumber] = useState("");
  const [gatePassDate, setGatePassDate] = useState("");
  const [issueNumber, setIssueNumber] = useState("");
  const [itemName, setItemName] = useState("");
  const [issueQuantity, setIssueQuantity] = useState("");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [supplier, setSupplier] = useState("");
  const [returnType, setReturnType] = useState<"returnable" | "non-returnable">("returnable");
  const [returnDate, setReturnDate] = useState("");
  const [recipient, setRecipient] = useState("");
  const [contact, setContact] = useState("");
  const [locationDetails, setLocationDetails] = useState("");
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
        const res = await fetch("/api/gate-passes/" + id);
        const d = (await res.json()) as Record<string, string | null>;
        if (!res.ok) {
          throw new Error(String((d as { message?: string }).message ?? "Not found"));
        }
        if (!c) {
          setGatePassNumber(d.gate_pass_number ?? "");
          setGatePassDate((d.gate_pass_date ?? "").slice(0, 10));
          const linked = d.linked_issue_number;
          setIssueNumber((linked && linked.trim() !== "" ? linked : d.issue_number_text) ?? "");
          setItemName(d.item_name ?? "");
          setIssueQuantity(d.issue_quantity != null ? String(d.issue_quantity) : "");
          setReceiptNumber(d.receipt_number ?? "");
          setSupplier(d.supplier ?? "");
          const rt = d.return_type;
          setReturnType(rt === "non-returnable" ? "non-returnable" : "returnable");
          setReturnDate((d.return_date ?? "").slice(0, 10));
          setRecipient(d.recipient ?? "");
          setContact(d.contact ?? "");
          setLocationDetails(d.location_details ?? "");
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
      const res = await fetch("/api/gate-passes/" + id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gatePassDate,
          issueNumber,
          itemName,
          issueQuantity,
          receiptNumber,
          supplier,
          returnType,
          returnDate,
          recipient,
          contact,
          locationDetails,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setErr(data.message ?? "Save failed");
        return;
      }
      router.push("/home/gate-pass/" + id + "/view");
    } finally {
      setSaving(false);
    }
  }

  return (
    <HomeShell selectedMenu="Gate Pass" onSelectMenu={onMenu}>
      <div className={detail.page}>
        <div className={detail.toolbar}>
          <div className={detail.toolbarLeft}>
            <Link href={"/home/gate-pass/" + id + "/view"} className={detail.backLink}>
              ← Back to view
            </Link>
            <h1 className={detail.title}>Edit gate pass</h1>
            <p className={detail.subtitle}>Gate pass number is fixed</p>
          </div>
        </div>
        <div className={detail.card + " " + detail.cardAccent}>
          {loading ? (
            <p className={detail.loadingState}>Loading…</p>
          ) : (
            <form onSubmit={onSubmit}>
              <div className={detail.formGrid}>
                <label className={detail.formField}>
                  <span>Gate pass no.</span>
                  <input value={gatePassNumber} readOnly className={detail.inputReadOnly} />
                </label>
                <label className={detail.formField}>
                  <span>Gate pass date</span>
                  <input type="date" value={gatePassDate} onChange={(e) => setGatePassDate(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Issue number</span>
                  <input value={issueNumber} onChange={(e) => setIssueNumber(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Item name</span>
                  <input value={itemName} onChange={(e) => setItemName(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Issue quantity</span>
                  <input value={issueQuantity} onChange={(e) => setIssueQuantity(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Receipt number</span>
                  <input value={receiptNumber} onChange={(e) => setReceiptNumber(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Supplier</span>
                  <input value={supplier} onChange={(e) => setSupplier(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Recipient</span>
                  <input value={recipient} onChange={(e) => setRecipient(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Contact</span>
                  <input value={contact} onChange={(e) => setContact(e.target.value)} required />
                </label>
                <div className={detail.formField} style={{ gridColumn: "1 / -1" }}>
                  <span>Return type</span>
                  <div style={{ display: "flex", gap: 20, marginTop: 6 }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500 }}>
                      <input
                        type="radio"
                        name="returnType"
                        checked={returnType === "returnable"}
                        onChange={() => setReturnType("returnable")}
                      />
                      Returnable
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500 }}>
                      <input
                        type="radio"
                        name="returnType"
                        checked={returnType === "non-returnable"}
                        onChange={() => {
                          setReturnType("non-returnable");
                          setReturnDate("");
                        }}
                      />
                      Non-returnable
                    </label>
                  </div>
                </div>
                {returnType === "returnable" ? (
                  <label className={detail.formField}>
                    <span>Return date</span>
                    <input
                      type="date"
                      value={returnDate}
                      onChange={(e) => setReturnDate(e.target.value)}
                      required
                    />
                  </label>
                ) : null}
                <label className={detail.formField} style={{ gridColumn: "1 / -1" }}>
                  <span>Location details</span>
                  <textarea value={locationDetails} onChange={(e) => setLocationDetails(e.target.value)} rows={3} required />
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
                  <Link href={"/home/gate-pass/" + id + "/view"} className={detail.secondaryBtn}>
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
