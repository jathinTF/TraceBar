"use client";

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import styles from "../page.module.css";
import rep from "./report-table.module.css";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export type ReportColumn<T> = {
  id: string;
  label: string;
  sortable?: boolean;
  sortFn: (row: T) => string | number;
  csvFn: (row: T, csvRowIndex: number) => string;
  render: (row: T, slNo: number) => React.ReactNode;
};

type FilterMode = "supplier" | "dates";

export type InventoryReportProps<T> = {
  title: string;
  exportBaseName: string;
  loading: boolean;
  error: string | null;
  rows: T[];
  suppliers: { id: string; name: string }[];
  columns: ReportColumn<T>[];
  /** Match dropdown supplier by receipt join id (receipts, issues, repairs). */
  getSupplierId?: (row: T) => string | undefined;
  /** Match dropdown supplier by name (e.g. gate pass rows with denormalized supplier text). */
  getSupplierName?: (row: T) => string | null | undefined;
  getPrimaryDate: (row: T) => string;
  getSearchBlob: (row: T) => string;
  rowKey: (row: T) => string;
  emptyMessage: string;
};

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

function searchNorm(q: string): string {
  return q.trim().toLowerCase();
}

function csvEscape(value: string): string {
  const s = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function compareSort(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") {
    return a - b;
  }
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

export function InventoryReport<T>({
  title,
  exportBaseName,
  loading,
  error,
  rows,
  suppliers,
  columns,
  getSupplierId,
  getSupplierName,
  getPrimaryDate,
  getSearchBlob,
  rowKey,
  emptyMessage,
}: InventoryReportProps<T>) {
  const searchFieldId = useId();
  const filterModeGroupId = useId();

  const [filterMode, setFilterMode] = useState<FilterMode>("supplier");
  const [supplierFilterId, setSupplierFilterId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [sortCol, setSortCol] = useState<string>(columns[0]?.id ?? "");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZE_OPTIONS[0]);

  useEffect(() => {
    setPage(1);
  }, [filterMode, supplierFilterId, fromDate, toDate, search, pageSize, rows.length]);

  useEffect(() => {
    if (!columns.some((c) => c.id === sortCol) && columns[0]) {
      setSortCol(columns[0].id);
    }
  }, [columns, sortCol]);

  const filtered = useMemo(() => {
    let out = rows;
    if (filterMode === "supplier") {
      if (supplierFilterId) {
        const selectedName = suppliers.find((s) => s.id === supplierFilterId)?.name?.trim().toLowerCase() ?? "";
        if (getSupplierName) {
          out = out.filter((r) => {
            const n = (getSupplierName(r) ?? "").trim().toLowerCase();
            return n !== "" && n === selectedName;
          });
        } else if (getSupplierId) {
          out = out.filter((r) => getSupplierId(r) === supplierFilterId);
        }
      }
    } else {
      const from = fromDate.trim();
      const to = toDate.trim();
      if (from || to) {
        out = out.filter((r) => {
          const d = getPrimaryDate(r);
          if (!d || d.length < 10) return false;
          const key = d.slice(0, 10);
          if (from && key < from) return false;
          if (to && key > to) return false;
          return true;
        });
      }
    }
    const n = searchNorm(search);
    if (n) {
      out = out.filter((r) => getSearchBlob(r).includes(n));
    }
    return out;
  }, [
    rows,
    filterMode,
    supplierFilterId,
    fromDate,
    toDate,
    search,
    getSupplierId,
    getSupplierName,
    suppliers,
    getPrimaryDate,
    getSearchBlob,
  ]);

  const sorted = useMemo(() => {
    const col = columns.find((c) => c.id === sortCol);
    if (!col) {
      return filtered;
    }
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => dir * compareSort(col.sortFn(a), col.sortFn(b)));
  }, [filtered, columns, sortCol, sortDir]);

  const totalItems = sorted.length;
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize);

  useEffect(() => {
    if (totalPages === 0) return;
    setPage((p) => Math.min(p, totalPages));
  }, [totalPages]);

  const safePage = totalPages === 0 ? 1 : Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  const pageRows = sorted.slice(start, start + pageSize);

  const toggleSort = useCallback(
    (id: string) => {
      const col = columns.find((c) => c.id === id);
      if (!col || col.sortable === false) return;
      if (sortCol === id) {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      } else {
        setSortCol(id);
        setSortDir("asc");
      }
    },
    [columns, sortCol],
  );

  const buildCsv = useCallback(
    (includeBom: boolean) => {
      const header = columns.map((c) => c.label).join(",");
      const lines = sorted.map((row, idx) =>
        columns.map((c) => csvEscape(c.csvFn(row, idx))).join(","),
      );
      const body = [header, ...lines].join("\r\n");
      return (includeBom ? "\ufeff" : "") + body;
    },
    [columns, sorted],
  );

  const downloadTextFile = useCallback(
    (filename: string, bom: boolean, mime: string) => {
      const text = buildCsv(bom);
      const blob = new Blob([text], { type: mime });
      downloadBlob(blob, filename);
    },
    [buildCsv],
  );

  const downloadPdf = useCallback(() => {
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    const head = [columns.map((c) => c.label)];
    const body = sorted.map((row, idx) => columns.map((c) => c.csvFn(row, idx)));
    autoTable(doc, {
      head,
      body,
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [55, 65, 81] },
      margin: { top: 36, left: 28, right: 28, bottom: 36 },
      tableWidth: "auto",
      horizontalPageBreak: true,
    });
    doc.save(`${exportBaseName}.pdf`);
  }, [columns, sorted, exportBaseName]);

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  const sortHint = (id: string) => {
    if (id !== sortCol) return "↕";
    return sortDir === "asc" ? "↑" : "↓";
  };

  const from = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = Math.min(safePage * pageSize, totalItems);

  return (
    <section className={rep.reportSection}>
      <h2 className={rep.reportTitle}>{title}</h2>

      <div className={rep.reportFilters}>
        <div className={rep.reportFilterRow}>
          <label className={rep.reportRadioLabel}>
            <input
              type="radio"
              name={filterModeGroupId}
              checked={filterMode === "supplier"}
              onChange={() => setFilterMode("supplier")}
            />
            Supplier wise
          </label>
          <select
            className={rep.reportSupplierSelect}
            aria-label="Supplier filter"
            value={supplierFilterId}
            onChange={(e) => setSupplierFilterId(e.target.value)}
            disabled={filterMode !== "supplier" || loading}
          >
            <option value="">All Suppliers</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className={rep.reportFilterRow}>
          <label className={rep.reportRadioLabel}>
            <input
              type="radio"
              name={filterModeGroupId}
              checked={filterMode === "dates"}
              onChange={() => setFilterMode("dates")}
            />
            Between dates
          </label>
          <div className={rep.reportDateFields}>
            <label>
              From:
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                disabled={filterMode !== "dates" || loading}
              />
            </label>
            <label>
              To:
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                disabled={filterMode !== "dates" || loading}
              />
            </label>
          </div>
        </div>
      </div>

      <div className={styles.tableListCard}>
        <div className={rep.reportToolbarRow}>
          <div className={rep.reportExportGroup}>
            <button
              type="button"
              className={rep.reportExportBtn}
              title="Download Excel (.xls)"
              disabled={loading || !!error || totalItems === 0}
              onClick={() =>
                downloadTextFile(`${exportBaseName}.xls`, true, "application/vnd.ms-excel;charset=utf-8")
              }
              aria-label="Download Excel"
            >
              <span className={rep.reportExportBtnLabel}>XLS</span>
            </button>
            <button
              type="button"
              className={rep.reportExportBtn}
              title="Download CSV"
              disabled={loading || !!error || totalItems === 0}
              onClick={() =>
                downloadTextFile(`${exportBaseName}.csv`, false, "text/csv;charset=utf-8")
              }
              aria-label="Download CSV"
            >
              <span className={rep.reportExportBtnLabel}>CSV</span>
            </button>
            <button
              type="button"
              className={rep.reportExportBtn}
              title="Download PDF"
              disabled={loading || !!error || totalItems === 0}
              onClick={downloadPdf}
              aria-label="Download PDF"
            >
              <span className={rep.reportExportBtnLabel}>PDF</span>
            </button>
            <button
              type="button"
              className={rep.reportExportBtn}
              title="Print"
              disabled={loading || !!error || totalItems === 0}
              onClick={handlePrint}
              aria-label="Print"
            >
              <span className={rep.reportExportBtnLabel}>Print</span>
            </button>
          </div>
          <div className={rep.reportSearch}>
            <label htmlFor={searchFieldId}>Search:</label>
            <input
              id={searchFieldId}
              type="search"
              className={rep.reportSearchInput}
              placeholder="Filter…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              disabled={loading}
              autoComplete="off"
            />
          </div>
        </div>

        <div className={rep.reportTableWrap}>
          <table className={rep.reportTable}>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th
                    key={c.id}
                    className={c.sortable === false ? undefined : rep.thSortable}
                    onClick={() => (c.sortable === false ? undefined : toggleSort(c.id))}
                    aria-sort={
                      c.sortable === false
                        ? undefined
                        : sortCol === c.id
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                    }
                  >
                    {c.label}
                    {c.sortable === false ? null : (
                      <span className={rep.thSortHint} aria-hidden>
                        {sortHint(c.id)}
                      </span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={columns.length} className={rep.reportEmptyCell}>
                    Loading…
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={columns.length} className={rep.reportEmptyCell}>
                    {error}
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className={rep.reportEmptyCell}>
                    {emptyMessage}
                  </td>
                </tr>
              ) : totalItems === 0 ? (
                <tr>
                  <td colSpan={columns.length} className={rep.reportEmptyCell}>
                    No records match your filters or search.
                  </td>
                </tr>
              ) : (
                pageRows.map((row, i) => {
                  const slNo = start + i + 1;
                  return (
                    <tr key={rowKey(row)}>
                      {columns.map((c) => (
                        <td key={c.id}>{c.render(row, slNo)}</td>
                      ))}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && !error && totalItems > 0 ? (
          <div className={styles.tablePagination}>
            <span className={styles.tablePaginationInfo}>
              Showing {from} to {to} of {totalItems} entries
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
              <div className={rep.reportPageSize}>
                <span>Show</span>
                <select
                  aria-label="Rows per page"
                  value={String(pageSize)}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                >
                  {PAGE_SIZE_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <span>entries</span>
              </div>
              <div className={styles.tablePaginationActions}>
                <button
                  type="button"
                  className={styles.tablePaginationBtn}
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <span className={styles.tablePaginationPage}>{safePage}</span>
                <button
                  type="button"
                  className={styles.tablePaginationBtn}
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
