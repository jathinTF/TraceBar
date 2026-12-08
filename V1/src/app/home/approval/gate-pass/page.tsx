"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { isManagerUserType } from "@/lib/user-type";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu } from "../../navigateHomeMenu";
import homeStyles from "../../page.module.css";
import styles from "./gate-pass-approval.module.css";

type GatePassRow = {
  id: string;
  gate_pass_number: string;
  gate_pass_date: string;
  issue_no: string;
  issue_date: string | null;
  item_name: string | null;
  issue_quantity: string | number | null;
  receipt_number: string | null;
  item_code: string | null;
  supplier: string | null;
  recipient: string | null;
  return_type: string;
  return_date: string | null;
  approval_status: string;
};

type StatusFilter = "all" | "pending" | "approved" | "rejected";

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50, 100] as const;

function formatReturnTypeDb(value: string): string {
  if (value === "returnable") {
    return "Returnable";
  }
  if (value === "non-returnable") {
    return "Non-Returnable";
  }
  return value;
}

function formatCellDate(ymd: string | null | undefined): string {
  if (!ymd) {
    return "—";
  }
  const raw = ymd.length >= 10 ? ymd.slice(0, 10) : ymd;
  if (raw.length >= 10 && raw[4] === "-") {
    const d = new Date(`${raw}T12:00:00`);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }
  }
  return raw;
}

function paginateRows<T>(rows: T[], page: number, pageSize: number) {
  const totalItems = rows.length;
  if (totalItems === 0) {
    return { items: [] as T[], page: 1, totalPages: 0, totalItems: 0 };
  }
  const totalPages = Math.ceil(totalItems / pageSize);
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: rows.slice(start, start + pageSize),
    page: safePage,
    totalPages,
    totalItems,
  };
}

function normalizeStatus(s: string): "pending" | "approved" | "rejected" | "other" {
  const t = s.trim().toLowerCase();
  if (t === "pending" || t === "approved" || t === "rejected") {
    return t;
  }
  return "other";
}

function statusLabel(s: string): string {
  const n = normalizeStatus(s);
  if (n === "other") {
    return s || "—";
  }
  return n.charAt(0).toUpperCase() + n.slice(1);
}

function statusBadgeClass(s: string): string {
  const n = normalizeStatus(s);
  if (n === "pending") {
    return `${styles.statusBadge} ${styles.statusPending}`;
  }
  if (n === "approved") {
    return `${styles.statusBadge} ${styles.statusApproved}`;
  }
  if (n === "rejected") {
    return `${styles.statusBadge} ${styles.statusRejected}`;
  }
  return `${styles.statusBadge} ${styles.statusOther}`;
}

function searchNorm(q: string): string {
  return q.trim().toLowerCase();
}

function rowSearchBlob(row: GatePassRow): string {
  return [
    row.gate_pass_number,
    formatCellDate(row.gate_pass_date),
    row.issue_no,
    formatCellDate(row.issue_date),
    row.receipt_number ?? "",
    row.item_code ?? "",
    row.item_name ?? "",
    row.supplier ?? "",
    formatReturnTypeDb(row.return_type),
    statusLabel(row.approval_status),
  ]
    .join(" ")
    .toLowerCase();
}

function IconEye() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function IconCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function IconX() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

export default function GatePassApprovalPage() {
  const router = useRouter();
  const statusFilterId = useId();
  const searchFieldId = useId();

  const [accessOk, setAccessOk] = useState<boolean | null>(null);
  const [rows, setRows] = useState<GatePassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(5);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleSelectMenu = useCallback(
    (label: string) => {
      navigateHomeMenu(router, label);
    },
    [router],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/me");
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        if (!res.ok) {
          if (!cancelled) {
            setAccessOk(false);
            router.replace("/home");
          }
          return;
        }
        const data = (await res.json()) as { userType?: string };
        const ok = isManagerUserType(String(data.userType ?? ""));
        if (!cancelled) {
          setAccessOk(ok);
          if (!ok) {
            router.replace("/home");
          }
        }
      } catch {
        if (!cancelled) {
          setAccessOk(false);
          router.replace("/home");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const loadRows = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/gate-passes");
      const data = (await res.json()) as { gatePasses?: GatePassRow[]; message?: string };
      if (!res.ok) {
        throw new Error(data.message ?? "Could not load gate passes.");
      }
      setRows(Array.isArray(data.gatePasses) ? data.gatePasses : []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load gate passes.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (accessOk !== true) {
      return;
    }
    void loadRows();
  }, [accessOk, loadRows]);

  const filtered = useMemo(() => {
    let list = rows;
    if (statusFilter !== "all") {
      list = list.filter((r) => normalizeStatus(r.approval_status) === statusFilter);
    }
    const n = searchNorm(search);
    if (n) {
      list = list.filter((r) => rowSearchBlob(r).includes(n));
    }
    return list;
  }, [rows, statusFilter, search]);

  const paged = useMemo(() => paginateRows(filtered, page, pageSize), [filtered, page, pageSize]);

  useEffect(() => {
    if (filtered.length === 0) {
      return;
    }
    const totalPages = Math.ceil(filtered.length / pageSize);
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [filtered.length, page, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, search, pageSize]);

  async function setApproval(rowId: string, status: "approved" | "rejected") {
    const ok = window.confirm(
      status === "approved" ? "Approve this gate pass?" : "Reject this gate pass?",
    );
    if (!ok) {
      return;
    }
    setBusyId(rowId);
    try {
      const res = await fetch(`/api/gate-passes/${rowId}/approval`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        window.alert(data.message ?? "Could not update approval.");
        return;
      }
      await loadRows();
    } finally {
      setBusyId(null);
    }
  }

  if (accessOk !== true) {
    return (
      <HomeShell selectedMenu="Gate Pass Approval" onSelectMenu={handleSelectMenu}>
        <p className={homeStyles.pageLead}>{accessOk === false ? "Redirecting…" : "Loading…"}</p>
      </HomeShell>
    );
  }

  const from = paged.totalItems === 0 ? 0 : (paged.page - 1) * pageSize + 1;
  const to = paged.totalItems === 0 ? 0 : Math.min(paged.page * pageSize, paged.totalItems);

  return (
    <HomeShell selectedMenu="Gate Pass Approval" onSelectMenu={handleSelectMenu}>
      <section className={`${homeStyles.supplierSection} ${styles.approvalSection}`}>
        <div className={styles.pageHeadingBlock}>
          <span className={styles.kicker}>Approval</span>
          <h2 className={styles.title}>Gate Pass Approval</h2>
        </div>

        <div className={homeStyles.tableListCard}>
          <div className={styles.approvalToolbar}>
            <div className={styles.approvalToolbarLeft}>
              <label htmlFor={statusFilterId}>Filter by Status:</label>
              <select
                id={statusFilterId}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              >
                <option value="all">All</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
            <div className={styles.approvalToolbarRight}>
              <div className={styles.pageSizeControl}>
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
              <div className={styles.approvalSearch}>
                <label htmlFor={searchFieldId}>Search</label>
                <input
                  id={searchFieldId}
                  type="search"
                  placeholder="Search…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  autoComplete="off"
                />
              </div>
            </div>
          </div>

          <div className={homeStyles.tableWrap}>
            <table className={homeStyles.dataTable}>
              <thead>
                <tr>
                  <th>SNO</th>
                  <th>Gate Pass No.</th>
                  <th>Gate Pass Date</th>
                  <th>Issue No.</th>
                  <th>Issue Date</th>
                  <th>Receipt No.</th>
                  <th>Item code</th>
                  <th>Item Name</th>
                  <th>Supplier</th>
                  <th>Return Type</th>
                  <th>Status</th>
                  <th className={homeStyles.thActions}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={12} className={homeStyles.tableEmptyCell}>
                      Loading…
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={12} className={homeStyles.tableEmptyCell}>
                      {error}
                    </td>
                  </tr>
                ) : paged.totalItems === 0 ? (
                  <tr>
                    <td colSpan={12} className={homeStyles.tableEmptyCell}>
                      No gate passes match the current filters.
                    </td>
                  </tr>
                ) : (
                  paged.items.map((row, idx) => {
                    const sno = (paged.page - 1) * pageSize + idx + 1;
                    const pending = normalizeStatus(row.approval_status) === "pending";
                    const busy = busyId === row.id;
                    return (
                      <tr key={row.id}>
                        <td>{sno}</td>
                        <td>{row.gate_pass_number}</td>
                        <td>{formatCellDate(row.gate_pass_date)}</td>
                        <td>{row.issue_no || "—"}</td>
                        <td>{formatCellDate(row.issue_date)}</td>
                        <td>{row.receipt_number || "—"}</td>
                        <td>{row.item_code?.trim() ? row.item_code : "—"}</td>
                        <td>{row.item_name ?? "—"}</td>
                        <td>{row.supplier ?? "—"}</td>
                        <td>{formatReturnTypeDb(row.return_type)}</td>
                        <td>
                          <span className={statusBadgeClass(row.approval_status)}>{statusLabel(row.approval_status)}</span>
                        </td>
                        <td className={homeStyles.thActions}>
                          <div className={styles.actionIcons}>
                            <Link
                              href={`/home/gate-pass/${row.id}/view`}
                              className={styles.viewLink}
                              aria-label={`View gate pass ${row.gate_pass_number}`}
                            >
                              <IconEye />
                            </Link>
                            {pending ? (
                              <>
                                <button
                                  type="button"
                                  className={`${styles.iconAction} ${styles.iconApprove}`}
                                  disabled={busy}
                                  aria-label="Approve"
                                  onClick={() => void setApproval(row.id, "approved")}
                                >
                                  <IconCheck />
                                </button>
                                <button
                                  type="button"
                                  className={`${styles.iconAction} ${styles.iconReject}`}
                                  disabled={busy}
                                  aria-label="Reject"
                                  onClick={() => void setApproval(row.id, "rejected")}
                                >
                                  <IconX />
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {!loading && !error && paged.totalItems > 0 ? (
            <div className={homeStyles.tablePagination} role="navigation" aria-label="Table pagination">
              <span className={homeStyles.tablePaginationInfo}>
                Showing {from} to {to} of {paged.totalItems} gate passes
              </span>
              <div className={homeStyles.tablePaginationActions}>
                <button
                  type="button"
                  className={homeStyles.tablePaginationBtn}
                  disabled={paged.page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </button>
                <span className={homeStyles.tablePaginationPage}>
                  Page {paged.page} of {paged.totalPages}
                </span>
                <button
                  type="button"
                  className={homeStyles.tablePaginationBtn}
                  disabled={paged.page >= paged.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </HomeShell>
  );
}
