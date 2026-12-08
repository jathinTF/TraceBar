"use client";

import { FormEvent, useCallback, useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu } from "../../navigateHomeMenu";
import styles from "../../page.module.css";

type ApiRow = {
  receiptId: string;
  receiptNumber: string;
  billDate: string;
  supplier: string;
  itemName: string;
  itemCode: string | null;
  receivedQty: string;
  withdrawalQty: string;
  balanceQty: string;
  unitPrice: string | null;
  itemValue: string;
};

type ApiResponse = {
  asOn: string;
  rows: ApiRow[];
  totalValue: string;
};

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

type SortKey =
  | "receiptNumber"
  | "billDate"
  | "supplier"
  | "itemName"
  | "itemCode"
  | "receivedQty"
  | "withdrawalQty"
  | "balanceQty"
  | "unitPrice"
  | "itemValue";

function todayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseNum(s: string | null | undefined): number {
  if (s === null || s === undefined || s === "") {
    return NaN;
  }
  return Number(String(s).replace(/,/g, ""));
}

function formatDisplayDate(ymd: string): string {
  if (ymd.length >= 10 && ymd[4] === "-") {
    const d = new Date(`${ymd.slice(0, 10)}T12:00:00`);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
    }
  }
  return ymd;
}

function formatQty(n: number): string {
  if (!Number.isFinite(n)) {
    return "—";
  }
  return n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 4 });
}

function formatRs(n: number): string {
  if (!Number.isFinite(n)) {
    return "—";
  }
  const s = n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `Rs.${s}`;
}

function rowSearchBlob(r: ApiRow): string {
  return [
    r.receiptNumber,
    formatDisplayDate(r.billDate),
    r.supplier,
    r.itemName,
    r.itemCode ?? "",
    r.receivedQty,
    r.withdrawalQty,
    r.balanceQty,
    r.unitPrice ?? "",
    r.itemValue,
  ]
    .join(" ")
    .toLowerCase();
}

function numericField(r: ApiRow, key: SortKey): number {
  switch (key) {
    case "receivedQty":
      return parseNum(r.receivedQty);
    case "withdrawalQty":
      return parseNum(r.withdrawalQty);
    case "balanceQty":
      return parseNum(r.balanceQty);
    case "unitPrice":
      return parseNum(r.unitPrice);
    case "itemValue":
      return parseNum(r.itemValue);
    default:
      return NaN;
  }
}

function compareSort(a: ApiRow, b: ApiRow, key: SortKey, dir: "asc" | "desc"): number {
  const mul = dir === "asc" ? 1 : -1;
  if (key === "billDate") {
    const ad = a.billDate.slice(0, 10);
    const bd = b.billDate.slice(0, 10);
    return ad < bd ? -mul : ad > bd ? mul : 0;
  }
  if (key === "receivedQty" || key === "withdrawalQty" || key === "balanceQty" || key === "unitPrice" || key === "itemValue") {
    const va = numericField(a, key);
    const vb = numericField(b, key);
    const na = Number.isFinite(va) ? va : 0;
    const nb = Number.isFinite(vb) ? vb : 0;
    if (na < nb) {
      return -mul;
    }
    if (na > nb) {
      return mul;
    }
    return 0;
  }
  const as = String(a[key] ?? "").toLowerCase();
  const bs = String(b[key] ?? "").toLowerCase();
  return as < bs ? -mul : as > bs ? mul : 0;
}

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function StockStatementPage() {
  const router = useRouter();
  const dateFieldId = useId();
  const searchFieldId = useId();

  const [asOnDraft, setAsOnDraft] = useState(todayYmd);
  const [appliedAsOn, setAppliedAsOn] = useState<string | null>(null);
  const [rows, setRows] = useState<ApiRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZE_OPTIONS[0]);
  const [sortKey, setSortKey] = useState<SortKey>("billDate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const handleSelectMenu = useCallback(
    (label: string) => {
      navigateHomeMenu(router, label);
    },
    [router],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return rows;
    }
    return rows.filter((r) => rowSearchBlob(r).includes(q));
  }, [rows, search]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => compareSort(a, b, sortKey, sortDir));
    return copy;
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize) || 1);
  const safePage = Math.min(page, totalPages);
  const pageSlice = useMemo(() => {
    const p = Math.min(page, totalPages);
    const start = (p - 1) * pageSize;
    return sorted.slice(start, start + pageSize);
  }, [sorted, page, pageSize, totalPages]);

  const filteredTotalValue = useMemo(() => {
    let t = 0;
    for (const r of filtered) {
      const v = parseNum(r.itemValue);
      if (Number.isFinite(v)) {
        t += v;
      }
    }
    return t;
  }, [filtered]);

  useEffect(() => {
    setPage(1);
  }, [search, pageSize, appliedAsOn, rows.length, sortKey, sortDir]);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const asOn = asOnDraft.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOn)) {
      setError("Choose a valid date.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports/stock-statement?asOn=${encodeURIComponent(asOn)}`);
      const data = (await res.json()) as { message?: string } & Partial<ApiResponse>;
      if (!res.ok) {
        throw new Error(data.message ?? "Could not load report.");
      }
      setRows(data.rows ?? []);
      setAppliedAsOn(data.asOn ?? asOn);
    } catch (err) {
      setRows([]);
      setAppliedAsOn(null);
      setError(err instanceof Error ? err.message : "Could not load report.");
    } finally {
      setLoading(false);
    }
  }

  function exportCsv() {
    const headers = [
      "Sl No.",
      "Receipt Number",
      "Bill Date",
      "Supplier",
      "Item Name",
      "Item Code",
      "Received Qty",
      "Withdrawal Qty",
      "Balance Qty",
      "Unit Price",
      "Item Value",
    ];
    const lines = [headers.join(",")];
    sorted.forEach((r, i) => {
      const row = [
        String(i + 1),
        `"${r.receiptNumber.replace(/"/g, '""')}"`,
        formatDisplayDate(r.billDate),
        `"${r.supplier.replace(/"/g, '""')}"`,
        `"${r.itemName.replace(/"/g, '""')}"`,
        `"${String(r.itemCode ?? "").replace(/"/g, '""')}"`,
        r.receivedQty,
        r.withdrawalQty,
        r.balanceQty,
        r.unitPrice ?? "",
        r.itemValue,
      ];
      lines.push(row.join(","));
    });
    const name = `stock-statement-${appliedAsOn ?? "export"}.csv`;
    downloadCsv(name, lines.join("\n"));
  }

  const showingFrom = sorted.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const showingTo = sorted.length === 0 ? 0 : Math.min(safePage * pageSize, sorted.length);

  function SortTh({ label, k }: { label: string; k: SortKey }) {
    const active = sortKey === k;
    return (
      <th scope="col">
        <button type="button" className={styles.stockStatementSortBtn} onClick={() => toggleSort(k)}>
          <span>{label}</span>
          <span className={styles.stockStatementSortIcon} aria-hidden>
            {active ? (sortDir === "asc" ? "▲" : "▼") : "⇅"}
          </span>
        </button>
      </th>
    );
  }

  return (
    <HomeShell selectedMenu="Stock Statements" onSelectMenu={handleSelectMenu}>
      <div className={styles.stockStatementPage}>
        <div className={styles.stockStatementHeaderRow}>
          <h2 className={styles.stockStatementTitle}>Stock Statement</h2>
          <form className={styles.stockStatementFilterForm} onSubmit={onSubmit}>
            <label htmlFor={dateFieldId} className={styles.stockStatementAsOnLabel}>
              As On:
            </label>
            <input
              id={dateFieldId}
              type="date"
              className={styles.stockStatementDateInput}
              value={asOnDraft}
              onChange={(e) => setAsOnDraft(e.target.value)}
              required
            />
            <button type="submit" className={styles.stockStatementSubmit} disabled={loading}>
              {loading ? "Loading…" : "Submit"}
            </button>
          </form>
        </div>

        {error ? <p className={styles.itemSearchError}>{error}</p> : null}

        <div className={`${styles.tableListCard} ${styles.stockStatementCard}`}>
          <div className={styles.stockStatementToolbar}>
            <div className={styles.stockStatementExportGroup} aria-label="Export">
              <button type="button" className={styles.stockStatementIconBtn} title="Export CSV" onClick={exportCsv}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="8" y1="13" x2="16" y2="13" />
                  <line x1="8" y1="17" x2="16" y2="17" />
                </svg>
              </button>
              <button
                type="button"
                className={styles.stockStatementIconBtn}
                title="Print"
                onClick={() => window.print()}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                  <polyline points="6 9 6 2 18 2 18 9" />
                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                  <rect x="6" y="14" width="12" height="8" />
                </svg>
              </button>
            </div>
            <div className={styles.tableListToolbarSearch}>
              <label htmlFor={searchFieldId}>Search:</label>
              <input
                id={searchFieldId}
                type="search"
                className={styles.tableSearchInput}
                placeholder=""
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                disabled={!appliedAsOn}
                autoComplete="off"
              />
            </div>
            <div className={styles.tablePageSizeControl}>
              <span>Show</span>
              <select
                aria-label="Rows per page"
                value={String(pageSize)}
                onChange={(e) => setPageSize(Number(e.target.value))}
                disabled={!appliedAsOn}
              >
                {PAGE_SIZE_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <span>entries</span>
            </div>
          </div>

          <div className={styles.tableWrap}>
            <table className={`${styles.dataTable} ${styles.stockStatementTable}`}>
              <thead>
                <tr>
                  <th scope="col" className={styles.stockStatementSlCol}>
                    Sl No.
                  </th>
                  <SortTh label="Receipt Number" k="receiptNumber" />
                  <SortTh label="Bill Date" k="billDate" />
                  <SortTh label="Supplier" k="supplier" />
                  <SortTh label="Item Name" k="itemName" />
                  <SortTh label="Item code" k="itemCode" />
                  <SortTh label="Received Qty" k="receivedQty" />
                  <SortTh label="Withdrawal Qty" k="withdrawalQty" />
                  <SortTh label="Balance Qty" k="balanceQty" />
                  <SortTh label="Unit Price" k="unitPrice" />
                  <SortTh label="Item Value" k="itemValue" />
                </tr>
              </thead>
              <tbody>
                {!appliedAsOn ? (
                  <tr>
                    <td colSpan={11} className={styles.tableEmptyCell}>
                      Select <strong>As On</strong> and click <strong>Submit</strong> to load the report.
                    </td>
                  </tr>
                ) : pageSlice.length === 0 ? (
                  <tr>
                    <td colSpan={11} className={styles.tableEmptyCell}>
                      No stock statement found.
                    </td>
                  </tr>
                ) : (
                  pageSlice.map((r, idx) => {
                    const globalIdx = (safePage - 1) * pageSize + idx + 1;
                    const rec = parseNum(r.receivedQty);
                    const wdl = parseNum(r.withdrawalQty);
                    const bal = parseNum(r.balanceQty);
                    const up = parseNum(r.unitPrice);
                    const iv = parseNum(r.itemValue);
                    return (
                      <tr key={r.receiptId}>
                        <td>{globalIdx}</td>
                        <td>{r.receiptNumber}</td>
                        <td>{formatDisplayDate(r.billDate)}</td>
                        <td>{r.supplier}</td>
                        <td>{r.itemName}</td>
                        <td>{r.itemCode?.trim() ? r.itemCode : "—"}</td>
                        <td>{formatQty(rec)}</td>
                        <td>{formatQty(wdl)}</td>
                        <td>{formatQty(bal)}</td>
                        <td>{Number.isFinite(up) ? formatRs(up) : "—"}</td>
                        <td>{formatRs(iv)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {appliedAsOn ? (
                <tfoot>
                  <tr className={styles.stockStatementTotalRow}>
                    <td colSpan={10} className={styles.stockStatementTotalLabel}>
                      Total Value
                    </td>
                    <td>{formatRs(filteredTotalValue)}</td>
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>

          <div className={styles.tablePagination} role="navigation" aria-label="Table pagination">
            <span className={styles.tablePaginationInfo}>
              Showing {showingFrom} to {showingTo} of {sorted.length} entries
              {appliedAsOn ? ` (as on ${formatDisplayDate(appliedAsOn)})` : ""}
            </span>
            <div className={styles.tablePaginationActions}>
              <button
                type="button"
                className={styles.tablePaginationBtn}
                disabled={safePage <= 1 || sorted.length === 0}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <span className={styles.tablePaginationPage}>
                Page {sorted.length === 0 ? 0 : safePage} of {sorted.length === 0 ? 0 : totalPages}
              </span>
              <button
                type="button"
                className={styles.tablePaginationBtn}
                disabled={safePage >= totalPages || sorted.length === 0}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </HomeShell>
  );
}
