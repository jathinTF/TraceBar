"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useId, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { HomeShell } from "./HomeShell";
import { navigateHomeMenu, REPORT_MENU_BY_VIEW_SLUG, REPORT_VIEWS } from "./navigateHomeMenu";
import { InventoryReport, type ReportColumn } from "./reports/InventoryReport";
import { ReportPlaceholder } from "./reports/ReportPlaceholder";
import repReportStyles from "./reports/report-table.module.css";
import { RecordActionButtons } from "./RecordActionButtons";
import { DashboardRepairPie } from "./DashboardRepairPie";
import styles from "./page.module.css";

type DashboardInventoryItem = {
  id: string;
  receipt_number: string;
  supplier_name: string;
  item_name: string;
  item_code: string | null;
  item_quantity_remaining: string | null;
  unit_price: string | null;
  received_date: string;
};

type DashboardData = {
  totalItems: number;
  lowStock: number;
  recentlyAdded: number;
  inventoryValue: string;
  repairsPending: number;
  repairsCompleted: number;
  inventoryItems: DashboardInventoryItem[];
};

function formatDashboardMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return "—";
  }
  return n.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

function formatUnitPriceCell(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return "—";
  }
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

const TRANSACTION_MENUS = new Set([
  "Supplier",
  "Receipt",
  "Issue",
  "Repair",
  "Repair-Receipt",
  "Gate Pass",
]);

const REPORT_MENUS = new Set(Object.keys(REPORT_VIEWS));

const LIST_PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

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

type ListPaginationProps = {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (next: number) => void;
};

function ListPagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
}: ListPaginationProps) {
  if (totalItems === 0) {
    return null;
  }
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalItems);
  return (
    <div className={styles.tablePagination} role="navigation" aria-label="Table pagination">
      <span className={styles.tablePaginationInfo}>
        Showing {from}–{to} of {totalItems}
      </span>
      <div className={styles.tablePaginationActions}>
        <button
          type="button"
          className={styles.tablePaginationBtn}
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </button>
        <span className={styles.tablePaginationPage}>
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          className={styles.tablePaginationBtn}
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

type ListTableToolbarProps = {
  searchValue: string;
  onSearchChange: (value: string) => void;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  searchDisabled?: boolean;
};

function ListTableToolbar({
  searchValue,
  onSearchChange,
  pageSize,
  onPageSizeChange,
  searchDisabled,
}: ListTableToolbarProps) {
  const searchFieldId = useId();
  return (
    <div className={styles.tableListToolbar}>
      <div className={styles.tableListToolbarSearch}>
        <label htmlFor={searchFieldId}>Search</label>
        <input
          id={searchFieldId}
          type="search"
          className={styles.tableSearchInput}
          placeholder="Filter records…"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          disabled={searchDisabled}
          autoComplete="off"
        />
      </div>
      <div className={styles.tablePageSizeControl}>
        <span>Show</span>
        <select
          aria-label="Rows per page"
          value={String(pageSize)}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
        >
          {LIST_PAGE_SIZE_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <span>entries</span>
      </div>
    </div>
  );
}

type SupplierListRow = {
  id: string;
  name: string;
  contact_person: string | null;
  contact_number: string | null;
  email: string | null;
  city: string | null;
  country: string | null;
};

type ReceiptListRow = {
  id: string;
  supplier_id?: string;
  bill_number: string;
  receipt_number: string;
  supplier_name: string;
  item_name: string;
  item_quantity?: string | null;
  item_quantity_remaining?: string | null;
  item_code?: string | null;
  item_part_number?: string | null;
  bill_date: string;
  received_date: string;
  barcode?: string | null;
  attachment_count?: number;
};

type IssueListRow = {
  id: string;
  issue_number: string;
  issue_name: string;
  item_name: string;
  issue_date: string;
  receipt_number: string;
  supplier_id: string;
  supplier_name: string;
  qty: string | number;
  item_code: string | null;
  item_part_number: string | null;
  barcode: string | null;
};

type RepairListRow = {
  id: string;
  repair_number: string;
  item_name: string | null;
  document_date: string;
  delivery_date?: string | null;
  supplier_name: string;
  status: string;
  supplier_id?: string;
  receipt_number?: string;
  issue_quantity?: string | number | null;
  repair_quantity?: string | number | null;
  item_code: string | null;
  item_part_number?: string | null;
  item_serial_number?: string | null;
  barcode?: string | null;
  problem_description?: string | null;
  address?: string | null;
};

type RepairReceiptListRow = {
  id: string;
  ref_no: string;
  document_num: string;
  received_date: string;
  supplier_name: string;
  item_name: string | null;
  item_code: string | null;
  received_qty: string | number;
};

type GatePassListRow = {
  id: string;
  gate_pass_number: string;
  gate_pass_date: string;
  issue_no: string;
  issue_date?: string | null;
  item_name?: string | null;
  issue_quantity?: string | number | null;
  receipt_number?: string | null;
  item_code?: string | null;
  supplier?: string | null;
  recipient: string | null;
  return_type: string;
  return_date?: string | null;
  approval_status?: string;
};

function formatListDate(value: string | null | undefined): string {
  if (!value) {
    return "—";
  }
  if (value.length >= 10 && value[4] === "-") {
    return value.slice(0, 10);
  }
  return value;
}

function formatReturnTypeDb(value: string): string {
  if (value === "returnable") {
    return "Returnable";
  }
  if (value === "non-returnable") {
    return "Non-Returnable";
  }
  return value;
}

function formatGatePassApprovalStatus(value: string | null | undefined): string {
  if (!value?.trim()) {
    return "—";
  }
  const t = value.trim().toLowerCase();
  if (t === "pending") {
    return "Pending";
  }
  if (t === "approved") {
    return "Approved";
  }
  if (t === "rejected") {
    return "Rejected";
  }
  return value.trim();
}

function gatePassApprovalStatusClass(value: string | null | undefined): string {
  const t = (value ?? "").trim().toLowerCase();
  if (t === "pending") {
    return `${styles.gatePassStatus} ${styles.gatePassStatusPending}`;
  }
  if (t === "approved") {
    return `${styles.gatePassStatus} ${styles.gatePassStatusApproved}`;
  }
  if (t === "rejected") {
    return `${styles.gatePassStatus} ${styles.gatePassStatusRejected}`;
  }
  return `${styles.gatePassStatus} ${styles.gatePassStatusUnknown}`;
}

function formatQty(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : String(value);
}

function formatQty3(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return "—";
  }
  return n.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

function formatRepairStatus(status: string): string {
  if (!status) {
    return "—";
  }
  return status
    .split(/[\s_]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function searchNorm(q: string): string {
  return q.trim().toLowerCase();
}

function filterSupplierRows(rows: SupplierListRow[], q: string): SupplierListRow[] {
  const n = searchNorm(q);
  if (!n) return rows;
  return rows.filter((row) => {
    const blob = [
      row.name,
      row.contact_person,
      row.contact_number,
      row.email,
      row.city,
      row.country,
    ]
      .map((v) => (v ?? "").toString())
      .join(" ")
      .toLowerCase();
    return blob.includes(n);
  });
}

function filterReceiptRows(rows: ReceiptListRow[], q: string): ReceiptListRow[] {
  const n = searchNorm(q);
  if (!n) return rows;
  return rows.filter((row) => {
    const blob = [
      row.bill_number,
      row.receipt_number,
      row.supplier_name,
      row.item_name,
      row.item_code ?? "",
      row.item_part_number ?? "",
      formatListDate(row.bill_date),
      formatListDate(row.received_date),
    ]
      .join(" ")
      .toLowerCase();
    return blob.includes(n);
  });
}

function filterIssueRows(rows: IssueListRow[], q: string): IssueListRow[] {
  const n = searchNorm(q);
  if (!n) return rows;
  return rows.filter((row) => {
    const blob = [
      row.issue_number,
      row.issue_name,
      formatListDate(row.issue_date),
      row.receipt_number,
      row.supplier_name,
      row.item_name,
      row.item_code ?? "",
      formatQty(row.qty),
    ]
      .join(" ")
      .toLowerCase();
    return blob.includes(n);
  });
}

function filterRepairRows(rows: RepairListRow[], q: string): RepairListRow[] {
  const n = searchNorm(q);
  if (!n) return rows;
  return rows.filter((row) => {
    const blob = [
      row.repair_number,
      formatListDate(row.document_date),
      row.supplier_name,
      row.item_name ?? "",
      row.item_code ?? "",
      formatRepairStatus(row.status),
    ]
      .join(" ")
      .toLowerCase();
    return blob.includes(n);
  });
}

function filterRepairReceiptRows(
  rows: RepairReceiptListRow[],
  q: string,
): RepairReceiptListRow[] {
  const n = searchNorm(q);
  if (!n) return rows;
  return rows.filter((row) => {
    const blob = [
      row.ref_no,
      row.document_num,
      formatListDate(row.received_date),
      row.supplier_name,
      row.item_name ?? "",
      row.item_code ?? "",
      formatQty(row.received_qty),
    ]
      .join(" ")
      .toLowerCase();
    return blob.includes(n);
  });
}

function filterGatePassRows(rows: GatePassListRow[], q: string): GatePassListRow[] {
  const n = searchNorm(q);
  if (!n) return rows;
  return rows.filter((row) => {
    const blob = [
      row.gate_pass_number,
      formatListDate(row.gate_pass_date),
      row.issue_no,
      row.item_name ?? "",
      formatQty(row.issue_quantity),
      row.receipt_number ?? "",
      row.item_code ?? "",
      row.supplier ?? "",
      row.recipient ?? "",
      formatReturnTypeDb(row.return_type),
      formatListDate(row.return_date),
      formatGatePassApprovalStatus(row.approval_status),
    ]
      .join(" ")
      .toLowerCase();
    return blob.includes(n);
  });
}

function isUnderRepairStatus(status: string): boolean {
  const s = status.toLowerCase();
  return s === "open" || s === "in_progress";
}

function HomePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selectedMenu, setSelectedMenu] = useState("Dashboard");

  const [supplierRows, setSupplierRows] = useState<SupplierListRow[]>([]);
  const [receiptRows, setReceiptRows] = useState<ReceiptListRow[]>([]);
  const [issueRows, setIssueRows] = useState<IssueListRow[]>([]);
  const [repairRows, setRepairRows] = useState<RepairListRow[]>([]);
  const [repairReceiptRows, setRepairReceiptRows] = useState<RepairReceiptListRow[]>([]);
  const [gatePassRows, setGatePassRows] = useState<GatePassListRow[]>([]);
  const [reportSuppliers, setReportSuppliers] = useState<SupplierListRow[]>([]);
  const [reportRepairs, setReportRepairs] = useState<RepairListRow[]>([]);
  const [reportReceipts, setReportReceipts] = useState<ReceiptListRow[]>([]);
  const [reportIssues, setReportIssues] = useState<IssueListRow[]>([]);
  const [reportGatePasses, setReportGatePasses] = useState<GatePassListRow[]>([]);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [listVersion, setListVersion] = useState(0);
  const [listPage, setListPage] = useState(1);
  const [listSearch, setListSearch] = useState("");
  const [listPageSize, setListPageSize] = useState<number>(LIST_PAGE_SIZE_OPTIONS[0]);
  const [gatePassSubmittedNotice, setGatePassSubmittedNotice] = useState(false);

  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const bumpList = useCallback(() => {
    setListVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    setListSearch("");
  }, [selectedMenu]);

  useEffect(() => {
    setListPage(1);
  }, [selectedMenu, listSearch, listPageSize]);

  useEffect(() => {
    if (selectedMenu !== "Dashboard") {
      return;
    }
    let cancelled = false;
    setDashboardLoading(true);
    setDashboardError(null);
    fetch("/api/dashboard")
      .then(async (res) => {
        const data = (await res.json()) as { message?: string } & Partial<DashboardData>;
        if (!res.ok) {
          throw new Error(data.message ?? "Could not load dashboard.");
        }
        return data as DashboardData;
      })
      .then((data) => {
        if (!cancelled) {
          setDashboardData(data);
          setDashboardLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setDashboardData(null);
          setDashboardError(err instanceof Error ? err.message : "Could not load dashboard.");
          setDashboardLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedMenu]);

  const supplierFiltered = useMemo(
    () => filterSupplierRows(supplierRows, listSearch),
    [supplierRows, listSearch],
  );
  const receiptFiltered = useMemo(
    () => filterReceiptRows(receiptRows, listSearch),
    [receiptRows, listSearch],
  );
  const issueFiltered = useMemo(
    () => filterIssueRows(issueRows, listSearch),
    [issueRows, listSearch],
  );
  const repairFiltered = useMemo(
    () => filterRepairRows(repairRows, listSearch),
    [repairRows, listSearch],
  );
  const repairReceiptFiltered = useMemo(
    () => filterRepairReceiptRows(repairReceiptRows, listSearch),
    [repairReceiptRows, listSearch],
  );
  const gatePassFiltered = useMemo(
    () => filterGatePassRows(gatePassRows, listSearch),
    [gatePassRows, listSearch],
  );

  const activeFilteredCount = useMemo(() => {
    switch (selectedMenu) {
      case "Supplier":
        return supplierFiltered.length;
      case "Receipt":
        return receiptFiltered.length;
      case "Issue":
        return issueFiltered.length;
      case "Repair":
        return repairFiltered.length;
      case "Repair-Receipt":
        return repairReceiptFiltered.length;
      case "Gate Pass":
        return gatePassFiltered.length;
      default:
        return 0;
    }
  }, [
    selectedMenu,
    supplierFiltered,
    receiptFiltered,
    issueFiltered,
    repairFiltered,
    repairReceiptFiltered,
    gatePassFiltered,
  ]);

  useEffect(() => {
    if (!TRANSACTION_MENUS.has(selectedMenu)) {
      return;
    }
    if (activeFilteredCount === 0) {
      return;
    }
    const totalPages = Math.ceil(activeFilteredCount / listPageSize);
    if (listPage > totalPages) {
      setListPage(totalPages);
    }
  }, [selectedMenu, activeFilteredCount, listPageSize, listPage]);

  useEffect(() => {
    const view = searchParams.get("view");
    const reportMenu = view ? REPORT_MENU_BY_VIEW_SLUG[view] : undefined;
    if (reportMenu) {
      setSelectedMenu(reportMenu);
      return;
    }
    if (view === "supplier") {
      setSelectedMenu("Supplier");
      return;
    }
    if (view === "receipt") {
      setSelectedMenu("Receipt");
      return;
    }
    if (view === "issue") {
      setSelectedMenu("Issue");
      return;
    }
    if (view === "repair") {
      setSelectedMenu("Repair");
      return;
    }
    if (view === "repair-receipt") {
      setSelectedMenu("Repair-Receipt");
      return;
    }
    if (view === "gate-pass") {
      setSelectedMenu("Gate Pass");
      return;
    }
  }, [searchParams]);

  useEffect(() => {
    if (selectedMenu !== "Gate Pass") {
      setGatePassSubmittedNotice(false);
      return;
    }
    try {
      if (typeof window !== "undefined" && sessionStorage.getItem("tracebar_gp_submitted_pending") === "1") {
        sessionStorage.removeItem("tracebar_gp_submitted_pending");
        setGatePassSubmittedNotice(true);
      }
    } catch {
      /* ignore */
    }
  }, [selectedMenu]);

  useEffect(() => {
    if (!TRANSACTION_MENUS.has(selectedMenu)) {
      setListLoading(false);
      setListError(null);
      return;
    }

    const ac = new AbortController();
    setListLoading(true);
    setListError(null);

    (async () => {
      try {
        if (selectedMenu === "Supplier") {
          setSupplierRows([]);
          const res = await fetch("/api/suppliers", { signal: ac.signal });
          const data = (await res.json()) as { suppliers?: SupplierListRow[]; message?: string };
          if (!res.ok) {
            throw new Error(data.message ?? "Could not load suppliers.");
          }
          setSupplierRows(Array.isArray(data.suppliers) ? data.suppliers : []);
          return;
        }
        if (selectedMenu === "Receipt") {
          setReceiptRows([]);
          const res = await fetch("/api/receipts", { signal: ac.signal });
          const data = (await res.json()) as { receipts?: ReceiptListRow[]; message?: string };
          if (!res.ok) {
            throw new Error(data.message ?? "Could not load receipts.");
          }
          setReceiptRows(Array.isArray(data.receipts) ? data.receipts : []);
          return;
        }
        if (selectedMenu === "Issue") {
          setIssueRows([]);
          const res = await fetch("/api/issues", { signal: ac.signal });
          const data = (await res.json()) as { issues?: IssueListRow[]; message?: string };
          if (!res.ok) {
            throw new Error(data.message ?? "Could not load issues.");
          }
          setIssueRows(Array.isArray(data.issues) ? data.issues : []);
          return;
        }
        if (selectedMenu === "Repair") {
          setRepairRows([]);
          const res = await fetch("/api/repairs", { signal: ac.signal });
          const data = (await res.json()) as { repairs?: RepairListRow[]; message?: string };
          if (!res.ok) {
            throw new Error(data.message ?? "Could not load repairs.");
          }
          setRepairRows(Array.isArray(data.repairs) ? data.repairs : []);
          return;
        }
        if (selectedMenu === "Repair-Receipt") {
          setRepairReceiptRows([]);
          const res = await fetch("/api/repair-receipts", { signal: ac.signal });
          const data = (await res.json()) as {
            repairReceipts?: RepairReceiptListRow[];
            message?: string;
          };
          if (!res.ok) {
            throw new Error(data.message ?? "Could not load repair receipts.");
          }
          setRepairReceiptRows(Array.isArray(data.repairReceipts) ? data.repairReceipts : []);
          return;
        }
        if (selectedMenu === "Gate Pass") {
          setGatePassRows([]);
          const res = await fetch("/api/gate-passes", { signal: ac.signal });
          const data = (await res.json()) as { gatePasses?: GatePassListRow[]; message?: string };
          if (!res.ok) {
            throw new Error(data.message ?? "Could not load gate passes.");
          }
          setGatePassRows(Array.isArray(data.gatePasses) ? data.gatePasses : []);
        }
      } catch (e: unknown) {
        if (e instanceof Error && e.name === "AbortError") {
          return;
        }
        setListError(e instanceof Error ? e.message : "Failed to load list.");
      } finally {
        if (!ac.signal.aborted) {
          setListLoading(false);
        }
      }
    })();

    return () => ac.abort();
  }, [selectedMenu, listVersion]);

  useEffect(() => {
    if (!REPORT_MENUS.has(selectedMenu)) {
      return;
    }
    if (selectedMenu === "Stock Statements" || selectedMenu === "Item Search") {
      setReportLoading(false);
      setReportError(null);
      return;
    }

    const ac = new AbortController();
    setReportLoading(true);
    setReportError(null);
    setReportRepairs([]);
    setReportReceipts([]);
    setReportIssues([]);
    setReportGatePasses([]);

    (async () => {
      try {
        const supRes = await fetch("/api/suppliers", { signal: ac.signal });
        const supData = (await supRes.json()) as { suppliers?: SupplierListRow[]; message?: string };
        if (!supRes.ok) {
          throw new Error(supData.message ?? "Could not load suppliers.");
        }
        setReportSuppliers(Array.isArray(supData.suppliers) ? supData.suppliers : []);

        if (selectedMenu === "Under Repair") {
          const res = await fetch("/api/repairs", { signal: ac.signal });
          const data = (await res.json()) as { repairs?: RepairListRow[]; message?: string };
          if (!res.ok) {
            throw new Error(data.message ?? "Could not load repairs.");
          }
          setReportRepairs(Array.isArray(data.repairs) ? data.repairs : []);
          return;
        }
        if (selectedMenu === "Stock Receipts") {
          const res = await fetch("/api/receipts", { signal: ac.signal });
          const data = (await res.json()) as { receipts?: ReceiptListRow[]; message?: string };
          if (!res.ok) {
            throw new Error(data.message ?? "Could not load receipts.");
          }
          setReportReceipts(Array.isArray(data.receipts) ? data.receipts : []);
          return;
        }
        if (selectedMenu === "Stock Issues") {
          const res = await fetch("/api/issues", { signal: ac.signal });
          const data = (await res.json()) as { issues?: IssueListRow[]; message?: string };
          if (!res.ok) {
            throw new Error(data.message ?? "Could not load issues.");
          }
          setReportIssues(Array.isArray(data.issues) ? data.issues : []);
          return;
        }
        if (selectedMenu === "Gate Pass Report") {
          const res = await fetch("/api/gate-passes", { signal: ac.signal });
          const data = (await res.json()) as { gatePasses?: GatePassListRow[]; message?: string };
          if (!res.ok) {
            throw new Error(data.message ?? "Could not load gate passes.");
          }
          setReportGatePasses(Array.isArray(data.gatePasses) ? data.gatePasses : []);
        }
      } catch (e: unknown) {
        if (e instanceof Error && e.name === "AbortError") {
          return;
        }
        setReportError(e instanceof Error ? e.message : "Failed to load report.");
      } finally {
        if (!ac.signal.aborted) {
          setReportLoading(false);
        }
      }
    })();

    return () => ac.abort();
  }, [selectedMenu]);

  const handleSelectMenu = useCallback(
    (label: string) => {
      setSelectedMenu(label);
      navigateHomeMenu(router, label);
    },
    [router],
  );

  const isSupplierView = selectedMenu === "Supplier";
  const isReceiptView = selectedMenu === "Receipt";
  const isIssueView = selectedMenu === "Issue";
  const isRepairView = selectedMenu === "Repair";
  const isRepairReceiptView = selectedMenu === "Repair-Receipt";
  const isGatePassView = selectedMenu === "Gate Pass";

  const supplierPaged = paginateRows(supplierFiltered, listPage, listPageSize);
  const receiptPaged = paginateRows(receiptFiltered, listPage, listPageSize);
  const issuePaged = paginateRows(issueFiltered, listPage, listPageSize);
  const repairPaged = paginateRows(repairFiltered, listPage, listPageSize);
  const repairReceiptPaged = paginateRows(repairReceiptFiltered, listPage, listPageSize);
  const gatePassPaged = paginateRows(gatePassFiltered, listPage, listPageSize);

  const listTableToolbar = (
    <ListTableToolbar
      searchValue={listSearch}
      onSearchChange={setListSearch}
      pageSize={listPageSize}
      onPageSizeChange={setListPageSize}
      searchDisabled={listLoading}
    />
  );

  const supplierOptions = useMemo(
    () => reportSuppliers.map((s) => ({ id: s.id, name: s.name })),
    [reportSuppliers],
  );

  const underRepairReportRows = useMemo(
    () => reportRepairs.filter((r) => isUnderRepairStatus(r.status)),
    [reportRepairs],
  );

  const underRepairColumns = useMemo(
    (): ReportColumn<RepairListRow>[] => [
      {
        id: "sl",
        label: "Sl No.",
        sortFn: (row) => row.repair_number,
        csvFn: (_r, idx) => String(idx + 1),
        render: (_r, slNo) => slNo,
      },
      {
        id: "icode",
        label: "Item code",
        sortFn: (row) => row.item_code ?? "",
        csvFn: (row) => row.item_code ?? "",
        render: (row) => row.item_code ?? "—",
      },
      {
        id: "rqty",
        label: "Repair Qty",
        sortFn: (row) => Number(row.repair_quantity) || 0,
        csvFn: (row) => formatQty3(row.repair_quantity),
        render: (row) => <span className={repReportStyles.tdRight}>{formatQty3(row.repair_quantity)}</span>,
      },
      {
        id: "sup",
        label: "Supplier",
        sortFn: (row) => row.supplier_name,
        csvFn: (row) => row.supplier_name,
        render: (row) => row.supplier_name,
      },
      {
        id: "rd",
        label: "Repair Date",
        sortFn: (row) => row.document_date,
        csvFn: (row) => formatListDate(row.document_date),
        render: (row) => formatListDate(row.document_date),
      },
      {
        id: "edd",
        label: "Exp Del Date",
        sortFn: (row) => row.delivery_date ?? "",
        csvFn: (row) => formatListDate(row.delivery_date),
        render: (row) => {
          const d = formatListDate(row.delivery_date);
          if (d === "—") return "—";
          return <span className={repReportStyles.dateBadge}>{d}</span>;
        },
      },
    ],
    [],
  );

  const stockReceiptColumns = useMemo(
    (): ReportColumn<ReceiptListRow>[] => [
      {
        id: "sl",
        label: "Sl No.",
        sortFn: (row) => row.receipt_number,
        csvFn: (_r, idx) => String(idx + 1),
        render: (_r, slNo) => slNo,
      },
      {
        id: "rno",
        label: "Receipt No.",
        sortFn: (row) => row.receipt_number,
        csvFn: (row) => row.receipt_number,
        render: (row) => row.receipt_number,
      },
      {
        id: "bill",
        label: "Bill No.",
        sortFn: (row) => row.bill_number,
        csvFn: (row) => row.bill_number,
        render: (row) => row.bill_number,
      },
      {
        id: "icode",
        label: "Item code",
        sortFn: (row) => row.item_code ?? "",
        csvFn: (row) => row.item_code ?? "",
        render: (row) => row.item_code ?? "—",
      },
      {
        id: "qty",
        label: "Qty",
        sortFn: (row) => Number(row.item_quantity) || 0,
        csvFn: (row) => formatQty3(row.item_quantity),
        render: (row) => <span className={repReportStyles.tdRight}>{formatQty3(row.item_quantity)}</span>,
      },
      {
        id: "sup",
        label: "Supplier",
        sortFn: (row) => row.supplier_name,
        csvFn: (row) => row.supplier_name,
        render: (row) => row.supplier_name,
      },
      {
        id: "bd",
        label: "Bill Date",
        sortFn: (row) => row.bill_date,
        csvFn: (row) => formatListDate(row.bill_date),
        render: (row) => formatListDate(row.bill_date),
      },
      {
        id: "rcd",
        label: "Received Date",
        sortFn: (row) => row.received_date,
        csvFn: (row) => formatListDate(row.received_date),
        render: (row) => formatListDate(row.received_date),
      },
    ],
    [],
  );

  const stockIssueColumns = useMemo(
    (): ReportColumn<IssueListRow>[] => [
      {
        id: "sl",
        label: "Sl No.",
        sortFn: (row) => row.issue_number,
        csvFn: (_r, idx) => String(idx + 1),
        render: (_r, slNo) => slNo,
      },
      {
        id: "ino",
        label: "Issue No.",
        sortFn: (row) => row.issue_number,
        csvFn: (row) => row.issue_number,
        render: (row) => row.issue_number,
      },
      {
        id: "iname",
        label: "Issue Name",
        sortFn: (row) => row.issue_name,
        csvFn: (row) => row.issue_name,
        render: (row) => row.issue_name || "—",
      },
      {
        id: "icode",
        label: "Item code",
        sortFn: (row) => row.item_code ?? "",
        csvFn: (row) => row.item_code ?? "",
        render: (row) => row.item_code ?? "—",
      },
      {
        id: "qty",
        label: "Qty",
        sortFn: (row) => Number(row.qty) || 0,
        csvFn: (row) => formatQty3(row.qty),
        render: (row) => <span className={repReportStyles.tdRight}>{formatQty3(row.qty)}</span>,
      },
      {
        id: "sup",
        label: "Supplier",
        sortFn: (row) => row.supplier_name,
        csvFn: (row) => row.supplier_name,
        render: (row) => row.supplier_name,
      },
      {
        id: "rno",
        label: "Receipt No.",
        sortFn: (row) => row.receipt_number,
        csvFn: (row) => row.receipt_number,
        render: (row) => row.receipt_number,
      },
      {
        id: "idt",
        label: "Issue Date",
        sortFn: (row) => row.issue_date,
        csvFn: (row) => formatListDate(row.issue_date),
        render: (row) => formatListDate(row.issue_date),
      },
    ],
    [],
  );

  const gatePassReportColumns = useMemo(
    (): ReportColumn<GatePassListRow>[] => [
      {
        id: "sl",
        label: "Sl No.",
        sortFn: (row) => row.gate_pass_number,
        csvFn: (_r, idx) => String(idx + 1),
        render: (_r, slNo) => slNo,
      },
      {
        id: "gp",
        label: "Gate Pass No.",
        sortFn: (row) => row.gate_pass_number,
        csvFn: (row) => row.gate_pass_number,
        render: (row) => row.gate_pass_number,
      },
      {
        id: "gpd",
        label: "Date",
        sortFn: (row) => row.gate_pass_date,
        csvFn: (row) => formatListDate(row.gate_pass_date),
        render: (row) => formatListDate(row.gate_pass_date),
      },
      {
        id: "ino",
        label: "Issue No.",
        sortFn: (row) => row.issue_no,
        csvFn: (row) => row.issue_no,
        render: (row) => row.issue_no || "—",
      },
      {
        id: "item",
        label: "Item Name",
        sortFn: (row) => row.item_name ?? "",
        csvFn: (row) => row.item_name ?? "",
        render: (row) => row.item_name ?? "—",
      },
      {
        id: "icode",
        label: "Item code",
        sortFn: (row) => row.item_code ?? "",
        csvFn: (row) => row.item_code ?? "",
        render: (row) => row.item_code ?? "—",
      },
      {
        id: "qty",
        label: "Issue Qty",
        sortFn: (row) => Number(row.issue_quantity) || 0,
        csvFn: (row) => formatQty3(row.issue_quantity),
        render: (row) => <span className={repReportStyles.tdRight}>{formatQty3(row.issue_quantity)}</span>,
      },
      {
        id: "rno",
        label: "Receipt No.",
        sortFn: (row) => row.receipt_number ?? "",
        csvFn: (row) => row.receipt_number ?? "",
        render: (row) => row.receipt_number || "—",
      },
      {
        id: "sup",
        label: "Supplier",
        sortFn: (row) => row.supplier ?? "",
        csvFn: (row) => row.supplier ?? "",
        render: (row) => row.supplier ?? "—",
      },
      {
        id: "recip",
        label: "Recipient",
        sortFn: (row) => row.recipient ?? "",
        csvFn: (row) => row.recipient ?? "",
        render: (row) => row.recipient ?? "—",
      },
      {
        id: "rt",
        label: "Return Type",
        sortFn: (row) => row.return_type,
        csvFn: (row) => formatReturnTypeDb(row.return_type),
        render: (row) => formatReturnTypeDb(row.return_type),
      },
      {
        id: "retd",
        label: "Return Date",
        sortFn: (row) => row.return_date ?? "",
        csvFn: (row) => formatListDate(row.return_date),
        render: (row) => {
          const d = formatListDate(row.return_date);
          if (d === "—") return "—";
          return <span className={repReportStyles.dateBadge}>{d}</span>;
        },
      },
    ],
    [],
  );

  const reportPanel = (() => {
    if (!REPORT_MENUS.has(selectedMenu)) {
      return null;
    }
    if (selectedMenu === "Stock Statements") {
      return <ReportPlaceholder title="Stock Statements" />;
    }
    if (selectedMenu === "Item Search") {
      return <ReportPlaceholder title="Item Search" />;
    }
    if (selectedMenu === "Under Repair") {
      return (
        <InventoryReport
          title="Items Under Repair"
          exportBaseName="items-under-repair"
          loading={reportLoading}
          error={reportError}
          rows={underRepairReportRows}
          suppliers={supplierOptions}
          columns={underRepairColumns}
          getSupplierId={(r) => r.supplier_id}
          getPrimaryDate={(r) => r.document_date}
          getSearchBlob={(r) =>
            [
              r.repair_number,
              r.item_name ?? "",
              r.item_code ?? "",
              formatQty3(r.repair_quantity),
              r.supplier_name,
              formatListDate(r.document_date),
              formatListDate(r.delivery_date),
            ]
              .join(" ")
              .toLowerCase()
          }
          rowKey={(r) => r.id}
          emptyMessage="No items are currently under repair."
        />
      );
    }
    if (selectedMenu === "Stock Receipts") {
      return (
        <InventoryReport
          title="Stock Receipts"
          exportBaseName="stock-receipts"
          loading={reportLoading}
          error={reportError}
          rows={reportReceipts}
          suppliers={supplierOptions}
          columns={stockReceiptColumns}
          getSupplierId={(r) => r.supplier_id}
          getPrimaryDate={(r) => r.received_date}
          getSearchBlob={(r) =>
            [
              r.receipt_number,
              r.bill_number,
              r.item_name,
              r.item_code ?? "",
              formatQty3(r.item_quantity),
              r.supplier_name,
              formatListDate(r.bill_date),
              formatListDate(r.received_date),
            ]
              .join(" ")
              .toLowerCase()
          }
          rowKey={(r) => r.id}
          emptyMessage="No stock receipts in the database yet."
        />
      );
    }
    if (selectedMenu === "Stock Issues") {
      return (
        <InventoryReport
          title="Stock Issues"
          exportBaseName="stock-issues"
          loading={reportLoading}
          error={reportError}
          rows={reportIssues}
          suppliers={supplierOptions}
          columns={stockIssueColumns}
          getSupplierId={(r) => r.supplier_id}
          getPrimaryDate={(r) => r.issue_date}
          getSearchBlob={(r) =>
            [
              r.issue_number,
              r.issue_name,
              r.item_name,
              r.item_code ?? "",
              formatQty3(r.qty),
              r.supplier_name,
              r.receipt_number,
              formatListDate(r.issue_date),
            ]
              .join(" ")
              .toLowerCase()
          }
          rowKey={(r) => r.id}
          emptyMessage="No stock issues in the database yet."
        />
      );
    }
    if (selectedMenu === "Gate Pass Report") {
      return (
        <InventoryReport
          title="Gate Pass"
          exportBaseName="gate-passes"
          loading={reportLoading}
          error={reportError}
          rows={reportGatePasses}
          suppliers={supplierOptions}
          columns={gatePassReportColumns}
          getSupplierName={(r) => r.supplier}
          getPrimaryDate={(r) => r.gate_pass_date}
          getSearchBlob={(r) =>
            [
              r.gate_pass_number,
              formatListDate(r.gate_pass_date),
              r.issue_no,
              r.item_name ?? "",
              r.item_code ?? "",
              formatQty3(r.issue_quantity),
              r.receipt_number ?? "",
              r.supplier ?? "",
              r.recipient ?? "",
              formatReturnTypeDb(r.return_type),
              formatListDate(r.return_date),
            ]
              .join(" ")
              .toLowerCase()
          }
          rowKey={(r) => r.id}
          emptyMessage="No gate passes in the database yet."
        />
      );
    }
    return null;
  })();

  return (
    <HomeShell selectedMenu={selectedMenu} onSelectMenu={handleSelectMenu}>
      {isSupplierView ? (
        <section className={styles.supplierSection}>
          <header className={styles.supplierHeader}>
            <div className={styles.pageHeading}>
              <span className={styles.kicker}>Transactions</span>
              <h2 className={styles.pageTitle}>Supplier list</h2>
            </div>
            <Link className={styles.primaryAction} href="/home/supplier/add">
              Add Supplier
            </Link>
          </header>

          <div className={styles.tableListCard}>
            {listTableToolbar}
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Supplier Name</th>
                    <th>Contact Person</th>
                    <th>Contact Number</th>
                    <th>Email</th>
                    <th>City</th>
                    <th>Country</th>
                    <th className={styles.thActions}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {listLoading ? (
                    <tr>
                      <td colSpan={7} className={styles.tableEmptyCell}>
                        Loading…
                      </td>
                    </tr>
                  ) : listError ? (
                    <tr>
                      <td colSpan={7} className={styles.tableEmptyCell}>
                        {listError}
                      </td>
                    </tr>
                  ) : supplierRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={styles.tableEmptyCell}>
                        No suppliers in the database yet.
                      </td>
                    </tr>
                  ) : supplierFiltered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={styles.tableEmptyCell}>
                        No records match your search.
                      </td>
                    </tr>
                  ) : (
                    supplierPaged.items.map((row) => (
                      <tr key={row.id}>
                        <td>{row.name}</td>
                        <td>{row.contact_person ?? "—"}</td>
                        <td>{row.contact_number ?? "—"}</td>
                        <td>{row.email ?? "—"}</td>
                        <td>{row.city ?? "—"}</td>
                        <td>{row.country ?? "—"}</td>
                        <td className={styles.thActions}>
                          <RecordActionButtons
                            viewHref={`/home/supplier/${row.id}/view`}
                            editHref={`/home/supplier/${row.id}/edit`}
                            deleteUrl={`/api/suppliers/${row.id}`}
                            recordTitle={row.name}
                            onDeleted={bumpList}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!listLoading && !listError && (
              <ListPagination
                page={supplierPaged.page}
                totalPages={supplierPaged.totalPages}
                totalItems={supplierPaged.totalItems}
                pageSize={listPageSize}
                onPageChange={setListPage}
              />
            )}
          </div>
        </section>
      ) : isReceiptView ? (
        <section className={styles.supplierSection}>
          <header className={styles.supplierHeader}>
            <div className={styles.pageHeading}>
              <span className={styles.kicker}>Transactions</span>
              <h2 className={styles.pageTitle}>Receipt list</h2>
            </div>
            <Link className={styles.primaryAction} href="/home/receipt/add">
              Add Receipt
            </Link>
          </header>

          <div className={styles.tableListCard}>
            {listTableToolbar}
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Bill Number</th>
                    <th>Receipt No.</th>
                    <th>Supplier</th>
                    <th>Item code</th>
                    <th>Bill Date</th>
                    <th>Received Date</th>
                    <th>Attachments</th>
                    <th className={styles.thActions}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {listLoading ? (
                    <tr>
                      <td colSpan={8} className={styles.tableEmptyCell}>
                        Loading…
                      </td>
                    </tr>
                  ) : listError ? (
                    <tr>
                      <td colSpan={8} className={styles.tableEmptyCell}>
                        {listError}
                      </td>
                    </tr>
                  ) : receiptRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className={styles.tableEmptyCell}>
                        No receipts in the database yet.
                      </td>
                    </tr>
                  ) : receiptFiltered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className={styles.tableEmptyCell}>
                        No records match your search.
                      </td>
                    </tr>
                  ) : (
                    receiptPaged.items.map((row) => (
                      <tr key={row.id}>
                        <td>{row.bill_number}</td>
                        <td>{row.receipt_number}</td>
                        <td>{row.supplier_name}</td>
                        <td>{row.item_code ?? "—"}</td>
                        <td>{formatListDate(row.bill_date)}</td>
                        <td>{formatListDate(row.received_date)}</td>
                        <td>{Number(row.attachment_count ?? 0)}</td>
                        <td className={styles.thActions}>
                          <RecordActionButtons
                            viewHref={`/home/receipt/${row.id}/view`}
                            editHref={`/home/receipt/${row.id}/edit`}
                            deleteUrl={`/api/receipts/${row.id}`}
                            recordTitle={row.receipt_number}
                            onDeleted={bumpList}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!listLoading && !listError && (
              <ListPagination
                page={receiptPaged.page}
                totalPages={receiptPaged.totalPages}
                totalItems={receiptPaged.totalItems}
                pageSize={listPageSize}
                onPageChange={setListPage}
              />
            )}
          </div>
        </section>
      ) : isIssueView ? (
        <section className={styles.supplierSection}>
          <header className={styles.supplierHeader}>
            <div className={styles.pageHeading}>
              <span className={styles.kicker}>Transactions</span>
              <h2 className={styles.pageTitle}>Issue list</h2>
            </div>
            <Link className={styles.primaryAction} href="/home/issue/add">
              Add issue
            </Link>
          </header>

          <div className={styles.tableListCard}>
            {listTableToolbar}
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Issue No.</th>
                    <th>Issue name</th>
                    <th>Issue Date</th>
                    <th>Receipt No.</th>
                    <th>Item code</th>
                    <th>Quantity</th>
                    <th className={styles.thActions}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {listLoading ? (
                    <tr>
                      <td colSpan={7} className={styles.tableEmptyCell}>
                        Loading…
                      </td>
                    </tr>
                  ) : listError ? (
                    <tr>
                      <td colSpan={7} className={styles.tableEmptyCell}>
                        {listError}
                      </td>
                    </tr>
                  ) : issueRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={styles.tableEmptyCell}>
                        No issues in the database yet.
                      </td>
                    </tr>
                  ) : issueFiltered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={styles.tableEmptyCell}>
                        No records match your search.
                      </td>
                    </tr>
                  ) : (
                    issuePaged.items.map((row) => (
                      <tr key={row.id}>
                        <td>{row.issue_number}</td>
                        <td>{row.issue_name || "—"}</td>
                        <td>{formatListDate(row.issue_date)}</td>
                        <td>{row.receipt_number}</td>
                        <td>{row.item_code ?? "—"}</td>
                        <td>{formatQty(row.qty)}</td>
                        <td className={styles.thActions}>
                          <RecordActionButtons
                            viewHref={`/home/issue/${row.id}/view`}
                            editHref={`/home/issue/${row.id}/edit`}
                            deleteUrl={`/api/issues/${row.id}`}
                            recordTitle={row.issue_number}
                            onDeleted={bumpList}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!listLoading && !listError && (
              <ListPagination
                page={issuePaged.page}
                totalPages={issuePaged.totalPages}
                totalItems={issuePaged.totalItems}
                pageSize={listPageSize}
                onPageChange={setListPage}
              />
            )}
          </div>
        </section>
                  ) : isRepairView ? (
        <section className={styles.supplierSection}>
          <header className={styles.supplierHeader}>
            <div className={styles.pageHeading}>
              <span className={styles.kicker}>Transactions</span>
              <h2 className={styles.pageTitle}>Repair list</h2>
            </div>
            <Link className={styles.primaryAction} href="/home/repair/add">
              Add Repair
            </Link>
          </header>

          <div className={styles.tableListCard}>
            {listTableToolbar}
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Repair No.</th>
                    <th>Document Date</th>
                    <th>Supplier</th>
                    <th>Item code</th>
                    <th>Status</th>
                    <th className={styles.thActions}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {listLoading ? (
                    <tr>
                      <td colSpan={6} className={styles.tableEmptyCell}>
                        Loading…
                      </td>
                    </tr>
                  ) : listError ? (
                    <tr>
                      <td colSpan={6} className={styles.tableEmptyCell}>
                        {listError}
                      </td>
                    </tr>
                  ) : repairRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className={styles.tableEmptyCell}>
                        No repairs in the database yet.
                      </td>
                    </tr>
                  ) : repairFiltered.length === 0 ? (
                    <tr>
                      <td colSpan={6} className={styles.tableEmptyCell}>
                        No records match your search.
                      </td>
                    </tr>
                  ) : (
                    repairPaged.items.map((row) => (
                      <tr key={row.id}>
                        <td>{row.repair_number}</td>
                        <td>{formatListDate(row.document_date)}</td>
                        <td>{row.supplier_name}</td>
                        <td>{row.item_code ?? "—"}</td>
                        <td>{formatRepairStatus(row.status)}</td>
                        <td className={styles.thActions}>
                          <RecordActionButtons
                            viewHref={`/home/repair/${row.id}/view`}
                            editHref={`/home/repair/${row.id}/edit`}
                            deleteUrl={`/api/repairs/${row.id}`}
                            recordTitle={row.repair_number}
                            onDeleted={bumpList}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!listLoading && !listError && (
              <ListPagination
                page={repairPaged.page}
                totalPages={repairPaged.totalPages}
                totalItems={repairPaged.totalItems}
                pageSize={listPageSize}
                onPageChange={setListPage}
              />
            )}
          </div>
        </section>
      ) : isRepairReceiptView ? (
        <section className={styles.supplierSection}>
          <header className={styles.supplierHeader}>
            <div className={styles.pageHeading}>
              <span className={styles.kicker}>Transactions</span>
              <h2 className={styles.pageTitle}>Repair receipt list</h2>
            </div>
            <Link className={styles.primaryAction} href="/home/repair-receipt/add">
              Add repair receipt
            </Link>
          </header>

          <div className={styles.tableListCard}>
            {listTableToolbar}
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Reference No.</th>
                    <th>Document Num</th>
                    <th>Received date</th>
                    <th>Supplier</th>
                    <th>Item code</th>
                    <th>Received Qty</th>
                    <th className={styles.thActions}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {listLoading ? (
                    <tr>
                      <td colSpan={7} className={styles.tableEmptyCell}>
                        Loading…
                      </td>
                    </tr>
                  ) : listError ? (
                    <tr>
                      <td colSpan={7} className={styles.tableEmptyCell}>
                        {listError}
                      </td>
                    </tr>
                  ) : repairReceiptRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={styles.tableEmptyCell}>
                        No repair receipts in the database yet.
                      </td>
                    </tr>
                  ) : repairReceiptFiltered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={styles.tableEmptyCell}>
                        No records match your search.
                      </td>
                    </tr>
                  ) : (
                    repairReceiptPaged.items.map((row) => (
                      <tr key={row.id}>
                        <td>{row.ref_no}</td>
                        <td>{row.document_num}</td>
                        <td>{formatListDate(row.received_date)}</td>
                        <td>{row.supplier_name || "—"}</td>
                        <td>{row.item_code ?? "—"}</td>
                        <td>{formatQty(row.received_qty)}</td>
                        <td className={styles.thActions}>
                          <RecordActionButtons
                            viewHref={`/home/repair-receipt/${row.id}/view`}
                            editHref={`/home/repair-receipt/${row.id}/edit`}
                            deleteUrl={`/api/repair-receipts/${row.id}`}
                            recordTitle={row.ref_no}
                            onDeleted={bumpList}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!listLoading && !listError && (
              <ListPagination
                page={repairReceiptPaged.page}
                totalPages={repairReceiptPaged.totalPages}
                totalItems={repairReceiptPaged.totalItems}
                pageSize={listPageSize}
                onPageChange={setListPage}
              />
            )}
          </div>
        </section>
      ) : isGatePassView ? (
        <section className={styles.supplierSection}>
          <header className={styles.supplierHeader}>
            <div className={styles.pageHeading}>
              <span className={styles.kicker}>Transactions</span>
              <h2 className={styles.pageTitle}>Gate pass list</h2>
            </div>
            <Link className={styles.primaryAction} href="/home/gate-pass/add">
              Add gate pass
            </Link>
          </header>

          {gatePassSubmittedNotice ? (
            <p className={styles.userAdminAlertSuccess} role="status">
              Gate pass saved. It is <strong>pending manager approval</strong> and appears in Approval → Gate Pass Approval for
              managers.
            </p>
          ) : null}

          <div className={styles.tableListCard}>
            {listTableToolbar}
            <div className={styles.tableWrap}>
              <table className={styles.dataTable}>
                <thead>
                  <tr>
                    <th>Gate pass #</th>
                    <th>Date</th>
                    <th>Issue #</th>
                    <th>Item code</th>
                    <th>Recipient</th>
                    <th>Return type</th>
                    <th>Approval</th>
                    <th className={styles.thActions}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {listLoading ? (
                    <tr>
                      <td colSpan={8} className={styles.tableEmptyCell}>
                        Loading…
                      </td>
                    </tr>
                  ) : listError ? (
                    <tr>
                      <td colSpan={8} className={styles.tableEmptyCell}>
                        {listError}
                      </td>
                    </tr>
                  ) : gatePassRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className={styles.tableEmptyCell}>
                        No gate passes in the database yet.
                      </td>
                    </tr>
                  ) : gatePassFiltered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className={styles.tableEmptyCell}>
                        No records match your search.
                      </td>
                    </tr>
                  ) : (
                    gatePassPaged.items.map((row) => (
                      <tr key={row.id}>
                        <td>{row.gate_pass_number}</td>
                        <td>{formatListDate(row.gate_pass_date)}</td>
                        <td>{row.issue_no || "—"}</td>
                        <td>{row.item_code ?? "—"}</td>
                        <td>{row.recipient ?? "—"}</td>
                        <td>{formatReturnTypeDb(row.return_type)}</td>
                        <td>
                          <span className={gatePassApprovalStatusClass(row.approval_status)}>
                            {formatGatePassApprovalStatus(row.approval_status)}
                          </span>
                        </td>
                        <td className={styles.thActions}>
                          <RecordActionButtons
                            viewHref={`/home/gate-pass/${row.id}/view`}
                            editHref={`/home/gate-pass/${row.id}/edit`}
                            deleteUrl={`/api/gate-passes/${row.id}`}
                            recordTitle={row.gate_pass_number}
                            onDeleted={bumpList}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {!listLoading && !listError && (
              <ListPagination
                page={gatePassPaged.page}
                totalPages={gatePassPaged.totalPages}
                totalItems={gatePassPaged.totalItems}
                pageSize={listPageSize}
                onPageChange={setListPage}
              />
            )}
          </div>
        </section>
      ) : reportPanel ? (
        <div className={styles.supplierSection}>{reportPanel}</div>
      ) : (
        <>
          <header className={styles.pageIntro}>
            <span className={styles.kicker}>{selectedMenu}</span>
            <h2 className={styles.pageTitle}>Welcome back, Admin</h2>
            <p className={styles.pageLead}>Receipt and repair totals at a glance.</p>
          </header>

          {dashboardError ? (
            <p className={styles.pageLead} style={{ color: "#b91c1c" }}>
              {dashboardError}
            </p>
          ) : null}

          <section className={styles.grid} aria-busy={dashboardLoading}>
            <article className={styles.card}>
              <p>Total items</p>
              <h3>
                {dashboardLoading
                  ? "…"
                  : (dashboardData?.totalItems ?? 0).toLocaleString()}
              </h3>
              <p className={styles.cardMetricHint}>Receipt line SKUs in the system</p>
            </article>
            <article className={styles.card}>
              <p>Low stock</p>
              <h3>
                {dashboardLoading ? "…" : (dashboardData?.lowStock ?? 0).toLocaleString()}
              </h3>
              <p className={styles.cardMetricHint}>On hand: qty &gt; 0 and ≤ 10</p>
            </article>
            <article className={styles.card}>
              <p>Recently added</p>
              <h3>
                {dashboardLoading
                  ? "…"
                  : (dashboardData?.recentlyAdded ?? 0).toLocaleString()}
              </h3>
              <p className={styles.cardMetricHint}>New receipt lines (last 30 days)</p>
            </article>
            <article className={styles.card}>
              <p>Inventory value</p>
              <h3>
                {dashboardLoading
                  ? "…"
                  : formatDashboardMoney(dashboardData?.inventoryValue ?? 0)}
              </h3>
              <p className={styles.cardMetricHint}>On-hand qty × unit price</p>
            </article>
          </section>

          <div className={styles.dashboardLower}>
            <div className={styles.tableListCard}>
              <h3 className={styles.dashboardSectionHeader}>Inventory items</h3>
              <div className={styles.tableWrap}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th>Receipt no.</th>
                      <th>Supplier</th>
                      <th>Item code</th>
                      <th>On hand</th>
                      <th>Unit price</th>
                      <th>Received</th>
                      <th className={styles.thActions}>View</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboardLoading ? (
                      <tr>
                        <td colSpan={7} className={styles.tableEmptyCell}>
                          Loading…
                        </td>
                      </tr>
                    ) : dashboardError ? (
                      <tr>
                        <td colSpan={7} className={styles.tableEmptyCell}>
                          Could not load inventory rows.
                        </td>
                      </tr>
                    ) : !dashboardData?.inventoryItems.length ? (
                      <tr>
                        <td colSpan={7} className={styles.tableEmptyCell}>
                          No receipt lines yet.
                        </td>
                      </tr>
                    ) : (
                      dashboardData.inventoryItems.map((row) => (
                        <tr key={row.id}>
                          <td>{row.receipt_number}</td>
                          <td>{row.supplier_name}</td>
                          <td>{row.item_code ?? "—"}</td>
                          <td>{formatQty(row.item_quantity_remaining)}</td>
                          <td>{formatUnitPriceCell(row.unit_price)}</td>
                          <td>{formatListDate(row.received_date)}</td>
                          <td className={styles.thActions}>
                            <Link className={styles.dashboardInventoryLink} href={`/home/receipt/${row.id}/view`}>
                              Open
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className={styles.dashboardPieCard}>
              <h3 className={styles.dashboardSectionHeader} style={{ alignSelf: "stretch", marginBottom: 0 }}>
                Repairs
              </h3>
              {dashboardLoading ? (
                <div className={styles.dashboardPieEmpty}>Loading…</div>
              ) : (
                <>
                  <DashboardRepairPie
                    pending={dashboardData?.repairsPending ?? 0}
                    completed={dashboardData?.repairsCompleted ?? 0}
                  />
                  {!dashboardError && dashboardData ? (
                    <div className={styles.dashboardPieLegend}>
                      <div className={styles.dashboardPieLegendRow}>
                        <span className={styles.dashboardPieLegendLabel}>
                          <span className={styles.dashboardPieSwatch} style={{ background: "#6366f1" }} aria-hidden />
                          Pending repairs
                        </span>
                        <span>{dashboardData.repairsPending.toLocaleString()}</span>
                      </div>
                      <div className={styles.dashboardPieLegendRow}>
                        <span className={styles.dashboardPieLegendLabel}>
                          <span className={styles.dashboardPieSwatch} style={{ background: "#10b981" }} aria-hidden />
                          Repair completed
                        </span>
                        <span>{dashboardData.repairsCompleted.toLocaleString()}</span>
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </>
      )}
    </HomeShell>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className={styles.appShell}>
          <p className={styles.brandSub} style={{ padding: 24 }}>
            Loading…
          </p>
        </main>
      }
    >
      <HomePageContent />
    </Suspense>
  );
}
