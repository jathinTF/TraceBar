"use client";

import { FormEvent, useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu } from "../../navigateHomeMenu";
import styles from "../../page.module.css";

type ItemSearchResponse = {
  barcode: string;
  receipt: {
    itemName: string;
    itemCode?: string | null;
    itemPartNumber?: string | null;
    date: string;
    quantity: string | null;
    unitCost: string | null;
    totalCost: string | null;
    supplier: string;
  } | null;
  issue: { date: string; quantity: string } | null;
  repair: { docNo: string; docDate: string; quantity: string | null } | null;
  repairReceipt: { refNo: string; receivedOn: string; receivedQty: string } | null;
};

function formatShortDate(value: string | null | undefined): string {
  if (!value) {
    return "—";
  }
  const ymd = value.length >= 10 && value[4] === "-" ? value.slice(0, 10) : value;
  const d = new Date(`${ymd}T12:00:00`);
  if (Number.isNaN(d.getTime())) {
    return value;
  }
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatQty(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  const n = Number(String(value).replace(/,/g, ""));
  if (!Number.isFinite(n)) {
    return String(value);
  }
  return n.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 4 });
}

function formatMoney(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  const n = Number(String(value).replace(/,/g, ""));
  if (!Number.isFinite(n)) {
    return String(value);
  }
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <p className={styles.itemSearchRow}>
      <span className={styles.itemSearchLabel}>{label}</span>
      <span className={styles.itemSearchValue}>{value}</span>
    </p>
  );
}

export default function ItemSearchPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [submittedBarcode, setSubmittedBarcode] = useState("");
  const [data, setData] = useState<ItemSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectMenu = useCallback(
    (label: string) => {
      navigateHomeMenu(router, label);
    },
    [router],
  );

  async function runSearch(barcode: string) {
    const b = barcode.trim();
    if (!b) {
      setError("Enter a barcode to search.");
      setData(null);
      setSubmittedBarcode("");
      return;
    }
    setLoading(true);
    setError(null);
    setSubmittedBarcode(b);
    try {
      const res = await fetch(`/api/item-search?barcode=${encodeURIComponent(b)}`);
      const payload = (await res.json()) as { message?: string } & Partial<ItemSearchResponse>;
      if (!res.ok) {
        throw new Error(payload.message ?? "Search failed.");
      }
      setData(payload as ItemSearchResponse);
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : "Search failed.");
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void runSearch(query);
  }

  const hasAny =
    data &&
    (data.receipt || data.issue || data.repair || data.repairReceipt);

  return (
    <HomeShell selectedMenu="Item Search" onSelectMenu={handleSelectMenu}>
      <div className={styles.itemSearchPage}>
        <h2 className={styles.itemSearchTitle}>Item Search</h2>

        <form className={styles.itemSearchForm} onSubmit={onSubmit}>
          <input
            type="text"
            className={styles.itemSearchInput}
            placeholder="Scan or enter barcode"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            aria-label="Barcode"
          />
          <button type="submit" className={styles.itemSearchSubmit} disabled={loading}>
            {loading ? "Searching…" : "Search"}
          </button>
        </form>

        {error ? <p className={styles.itemSearchError}>{error}</p> : null}

        {submittedBarcode && !loading && !error && data && !hasAny ? (
          <p className={styles.itemSearchEmpty}>No records found for this barcode.</p>
        ) : null}

        {data && hasAny ? (
          <div className={styles.itemSearchCards}>
            {data.receipt ? (
              <article className={`${styles.itemSearchCard} ${styles.itemSearchCardReceipt}`}>
                <h3 className={styles.itemSearchCardTitle}>Receipt</h3>
                <div className={styles.itemSearchCardBody}>
                  <Row
                    label="Item code:"
                    value={data.receipt.itemCode?.trim() ? data.receipt.itemCode : "—"}
                  />
                  <Row
                    label="Part number:"
                    value={data.receipt.itemPartNumber?.trim() ? data.receipt.itemPartNumber : "—"}
                  />
                  <Row label="Date:" value={formatShortDate(data.receipt.date)} />
                  <Row label="Quantity:" value={formatQty(data.receipt.quantity)} />
                  <Row label="Unit Cost:" value={formatMoney(data.receipt.unitCost)} />
                  <Row label="Total Cost:" value={formatMoney(data.receipt.totalCost)} />
                  <Row label="Supplier:" value={data.receipt.supplier} />
                </div>
                <div className={styles.itemSearchCardRule} />
              </article>
            ) : null}

            {data.issue ? (
              <article className={`${styles.itemSearchCard} ${styles.itemSearchCardIssue}`}>
                <h3 className={styles.itemSearchCardTitle}>Issue</h3>
                <div className={styles.itemSearchCardBody}>
                  <Row label="Date:" value={formatShortDate(data.issue.date)} />
                  <Row label="Quantity:" value={formatQty(data.issue.quantity)} />
                </div>
                <div className={styles.itemSearchCardRule} />
              </article>
            ) : null}

            {data.repair ? (
              <article className={`${styles.itemSearchCard} ${styles.itemSearchCardRepair}`}>
                <h3 className={styles.itemSearchCardTitle}>Repair</h3>
                <div className={styles.itemSearchCardBody}>
                  <Row label="Doc No:" value={data.repair.docNo} />
                  <Row label="Doc Date:" value={formatShortDate(data.repair.docDate)} />
                  <Row label="Quantity:" value={formatQty(data.repair.quantity)} />
                </div>
                <div className={styles.itemSearchCardRule} />
              </article>
            ) : null}

            {data.repairReceipt ? (
              <article className={`${styles.itemSearchCard} ${styles.itemSearchCardRepairRcpt}`}>
                <h3 className={styles.itemSearchCardTitle}>Repair Receipt</h3>
                <div className={styles.itemSearchCardBody}>
                  <Row label="Ref No:" value={data.repairReceipt.refNo} />
                  <Row label="Received On:" value={formatShortDate(data.repairReceipt.receivedOn)} />
                  <Row label="Received Qty:" value={formatQty(data.repairReceipt.receivedQty)} />
                </div>
                <div className={styles.itemSearchCardRule} />
              </article>
            ) : null}
          </div>
        ) : null}
      </div>
    </HomeShell>
  );
}
