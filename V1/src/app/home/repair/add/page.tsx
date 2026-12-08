"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu, pushHomeTransactionView } from "../../navigateHomeMenu";
import styles from "../../page.module.css";

type IssueFromApi = {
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
  item_serial_number: string | null;
  delivery_address: string | null;
  barcode: string | null;
};

type SupplierFromApi = { id: string; name: string };

const emptyForm = {
  documentNumber: "",
  documentDate: "",
  deliveryDate: "",
  supplier: "",
  receiptNumber: "",
  problemDescription: "",
  address: "",
  issueNum: "",
  itemName: "",
  itemCode: "",
  itemPartNumber: "",
  issueQuantity: "",
  repairQuantity: "",
  itemSerialNumber: "",
  barcode: "",
};

export default function AddRepairPage() {
  const router = useRouter();
  const [form, setForm] = useState(emptyForm);
  const [formKey, setFormKey] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSupplierId, setModalSupplierId] = useState("");
  const [issuesFromDb, setIssuesFromDb] = useState<IssueFromApi[]>([]);
  const [issuesLoaded, setIssuesLoaded] = useState(false);
  const [suppliersFromDb, setSuppliersFromDb] = useState<SupplierFromApi[]>([]);
  const [suppliersLoaded, setSuppliersLoaded] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [barcodeLookupError, setBarcodeLookupError] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setForm(emptyForm);
    setFormKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/issues");
        const data = (await res.json()) as { issues?: IssueFromApi[] };
        if (!cancelled && res.ok && Array.isArray(data.issues)) {
          setIssuesFromDb(data.issues);
        }
      } finally {
        if (!cancelled) {
          setIssuesLoaded(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/suppliers");
        const data = (await res.json()) as { suppliers?: SupplierFromApi[] };
        if (!cancelled && res.ok && Array.isArray(data.suppliers)) {
          setSuppliersFromDb(data.suppliers);
        }
      } finally {
        if (!cancelled) {
          setSuppliersLoaded(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/repairs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          issueNumber: form.issueNum,
          documentDate: form.documentDate,
          deliveryDate: form.deliveryDate,
          problemDescription: form.problemDescription,
          address: form.address,
          itemName: form.itemName,
          itemPartNumber: form.itemPartNumber,
          issueQuantity: form.issueQuantity,
          repairQuantity: form.repairQuantity,
          itemSerialNumber: form.itemSerialNumber,
          barcode: form.barcode,
          supplier: form.supplier,
          receiptNumber: form.receiptNumber,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setSubmitError(data.message ?? "Could not save repair.");
        return;
      }
      resetForm();
      pushHomeTransactionView(router, "repair");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectMenu = useCallback(
    (label: string) => {
      navigateHomeMenu(router, label);
    },
    [router],
  );

  const filteredIssueRows = useMemo(() => {
    if (!modalSupplierId) {
      return [];
    }
    return issuesFromDb.filter((row) => row.supplier_id === modalSupplierId);
  }, [modalSupplierId, issuesFromDb]);

  useEffect(() => {
    if (!modalOpen) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  const applyIssueRow = useCallback((row: IssueFromApi) => {
    const qty =
      typeof row.qty === "number"
        ? row.qty
        : Number(String(row.qty).replace(/,/g, ""));
    const qtyStr = Number.isFinite(qty) ? String(qty) : String(row.qty);
    setForm((prev) => ({
      ...prev,
      issueNum: row.issue_number,
      receiptNumber: row.receipt_number,
      supplier: row.supplier_name,
      address: row.delivery_address ?? "",
      itemName: row.item_name,
      itemCode: row.item_code ?? "",
      issueQuantity: qtyStr,
      repairQuantity: qtyStr,
      itemPartNumber: row.item_part_number ?? "",
      itemSerialNumber: row.item_serial_number ?? "",
      barcode: row.barcode ?? "",
    }));
    setBarcodeLookupError(null);
    setModalOpen(false);
  }, []);

  const tryFillRepairFromBarcode = useCallback(
    (raw: string) => {
      const code = raw.trim();
      if (!code) {
        setBarcodeLookupError(null);
        return;
      }
      const row = issuesFromDb.find((i) => (i.barcode ?? "").trim() === code);
      if (!row) {
        setBarcodeLookupError("No issue found for this barcode.");
        return;
      }
      setBarcodeLookupError(null);
      applyIssueRow({ ...row, barcode: code });
    },
    [issuesFromDb, applyIssueRow],
  );

  return (
    <HomeShell selectedMenu="Repair" onSelectMenu={handleSelectMenu}>
      <header className={styles.pageIntro}>
        <span className={styles.kicker}>Transactions</span>
        <h2 className={styles.pageTitle}>Add repair</h2>
        <p className={styles.pageLead}>Record a repair linked to an issue.</p>
      </header>

      <form
        key={formKey}
        className={`${styles.supplierForm} ${styles.issueForm}`}
        onSubmit={handleSubmit}
      >
        <div className={styles.issueFormToolbar}>
          <span aria-hidden="true" />
          <button
            type="button"
            className={styles.helpIconButton}
            onClick={() => setModalOpen(true)}
            aria-label="Open issue references"
            title="Issue references"
          >
            ?
          </button>
        </div>

        <div className={styles.formGrid}>
          <label className={styles.formField}>
            <span>Document Number</span>
            <input
              type="text"
              placeholder="Auto-generated"
              value={form.documentNumber}
              readOnly
              className={styles.inputReadOnly}
              aria-readonly="true"
            />
          </label>
          <label className={styles.formField}>
            <span>Document Date</span>
            <input
              type="date"
              value={form.documentDate}
              onChange={(e) => setForm((p) => ({ ...p, documentDate: e.target.value }))}
              required
            />
          </label>

          <label className={styles.formField}>
            <span>Delivery Date</span>
            <input
              type="date"
              value={form.deliveryDate}
              onChange={(e) => setForm((p) => ({ ...p, deliveryDate: e.target.value }))}
              required
            />
          </label>
          <label className={styles.formField}>
            <span>Supplier</span>
            <input
              type="text"
              value={form.supplier}
              onChange={(e) => setForm((p) => ({ ...p, supplier: e.target.value }))}
              required
            />
          </label>

          <label className={styles.formField}>
            <span>Receipt Number</span>
            <input
              type="text"
              value={form.receiptNumber}
              onChange={(e) => setForm((p) => ({ ...p, receiptNumber: e.target.value }))}
              required
            />
          </label>
          <label className={styles.formField}>
            <span>Problem Description</span>
            <textarea
              value={form.problemDescription}
              onChange={(e) => setForm((p) => ({ ...p, problemDescription: e.target.value }))}
              rows={4}
              required
            />
          </label>

          <label className={styles.formField}>
            <span>Address</span>
            <textarea
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              rows={4}
              required
            />
          </label>
          <label className={styles.formField}>
            <span>Issue Num</span>
            <input
              type="text"
              placeholder="Enter issue number"
              value={form.issueNum}
              onChange={(e) => setForm((p) => ({ ...p, issueNum: e.target.value }))}
              required
            />
          </label>

          <label className={styles.formField}>
            <span>Item Code</span>
            <input
              type="text"
              value={form.itemCode}
              readOnly
              className={styles.inputReadOnly}
              aria-readonly="true"
            />
          </label>
          <label className={styles.formField}>
            <span>Item Part Number</span>
            <input
              type="text"
              value={form.itemPartNumber}
              onChange={(e) => setForm((p) => ({ ...p, itemPartNumber: e.target.value }))}
              required
            />
          </label>

          <label className={styles.formField}>
            <span>Issue Quantity</span>
            <input
              type="text"
              inputMode="numeric"
              value={form.issueQuantity}
              onChange={(e) => setForm((p) => ({ ...p, issueQuantity: e.target.value }))}
              required
            />
          </label>
          <label className={styles.formField}>
            <span>Repair Quantity</span>
            <input
              type="text"
              inputMode="numeric"
              value={form.repairQuantity}
              onChange={(e) => setForm((p) => ({ ...p, repairQuantity: e.target.value }))}
              required
            />
          </label>

          <label className={styles.formField}>
            <span>Item Serial Number</span>
            <input
              type="text"
              value={form.itemSerialNumber}
              onChange={(e) => setForm((p) => ({ ...p, itemSerialNumber: e.target.value }))}
              required
            />
          </label>
          <label className={styles.formField}>
            <span>Barcode</span>
            <input
              type="text"
              placeholder="Scan or enter barcode"
              value={form.barcode}
              onChange={(e) => {
                setBarcodeLookupError(null);
                setForm((p) => ({ ...p, barcode: e.target.value }));
              }}
              onBlur={(e) => tryFillRepairFromBarcode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  tryFillRepairFromBarcode((e.target as HTMLInputElement).value);
                }
              }}
              required
            />
            {barcodeLookupError ? (
              <span className={styles.fieldHint} role="alert">
                {barcodeLookupError}
              </span>
            ) : null}
          </label>
        </div>

        {submitError ? (
          <p className={styles.formSubmitError} role="alert">
            {submitError}
          </p>
        ) : null}

        <div className={styles.formActions}>
          <button
            className={styles.primaryAction}
            type="submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Saving…" : "Submit"}
          </button>
          <button className={styles.secondaryAction} type="button" onClick={resetForm}>
            Reset
          </button>
          <Link href="/home?view=repair" className={styles.cancelDanger}>
            Cancel
          </Link>
        </div>
      </form>

      {modalOpen ? (
        <div
          className={styles.modalBackdrop}
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setModalOpen(false);
            }
          }}
        >
          <div
            className={styles.modalDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="repair-issue-ref-title"
            aria-describedby="repair-issue-ref-desc"
          >
            <header className={styles.modalHeader}>
              <div className={styles.modalHeaderText}>
                <h3 id="repair-issue-ref-title">Issue references</h3>
                <p id="repair-issue-ref-desc" className={styles.modalHeaderDesc}>
                  Pick a supplier, then click an issue row to fill the form.
                </p>
              </div>
              <button
                type="button"
                className={styles.modalCloseIcon}
                onClick={() => setModalOpen(false)}
                aria-label="Close"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </header>

            <div className={styles.modalBody}>
              <section className={styles.modalFilterCard} aria-label="Filter options">
                <div className={styles.modalFilterCardHeader}>
                  <span className={styles.modalFilterLabel}>Filter</span>
                  <span className={styles.modalFilterHint}>Select a supplier to load issues.</span>
                </div>
                <div className={styles.modalFilterRow}>
                  <label className={styles.modalRadio}>
                    <input type="radio" name="repair-issue-filter" checked onChange={() => {}} />
                    <span>By supplier</span>
                  </label>
                  <div className={styles.modalSelectWrap}>
                    <label htmlFor="repair-modal-supplier" className={styles.visuallyHidden}>
                      Supplier
                    </label>
                    <select
                      id="repair-modal-supplier"
                      className={styles.modalSelect}
                      value={modalSupplierId}
                      onChange={(e) => setModalSupplierId(e.target.value)}
                      disabled={!suppliersLoaded}
                    >
                      <option value="">
                        {!suppliersLoaded
                          ? "Loading suppliers…"
                          : suppliersFromDb.length === 0
                            ? "No suppliers in database"
                            : "Select Supplier"}
                      </option>
                      {suppliersFromDb.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              <section className={styles.modalTableSection} aria-label="Issue records">
                <div className={styles.modalTableToolbar}>
                  <span className={styles.modalTableTitle}>Records</span>
                  {modalSupplierId ? (
                    <span className={styles.modalTableCount}>
                      {filteredIssueRows.length} {filteredIssueRows.length === 1 ? "row" : "rows"}
                    </span>
                  ) : (
                    <span className={styles.modalTableCountMuted}>No supplier selected</span>
                  )}
                </div>
                <div className={styles.modalTableWrap}>
                  <table className={styles.modalDataTable}>
                    <thead>
                      <tr>
                        <th>Issue Num</th>
                        <th>Issue date</th>
                        <th>Supplier</th>
                        <th>Receipt Number</th>
                        <th>Item code</th>
                        <th className={styles.modalThNumeric}>Issue Qty</th>
                        <th>Item Part Number</th>
                        <th>Barcode</th>
                      </tr>
                    </thead>
                    <tbody>
                      {!modalSupplierId ? (
                        <tr>
                          <td colSpan={8} className={styles.modalTableEmptyCell}>
                            <div className={styles.modalTableEmpty}>
                              <span className={styles.modalEmptyIcon} aria-hidden="true">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
                                  <path d="M4 7h16M4 12h10M4 17h16" />
                                </svg>
                              </span>
                              <span className={styles.modalEmptyTitle}>Select a supplier</span>
                              <span className={styles.modalEmptyText}>
                                Pick a supplier above to load issues in the table.
                              </span>
                            </div>
                          </td>
                        </tr>
                      ) : !issuesLoaded ? (
                        <tr>
                          <td colSpan={8} className={styles.modalTableEmptyCell}>
                            <div className={styles.modalTableEmpty}>
                              <span className={styles.modalEmptyTitle}>Loading issues…</span>
                              <span className={styles.modalEmptyText}>
                                Fetching issue records from the database.
                              </span>
                            </div>
                          </td>
                        </tr>
                      ) : filteredIssueRows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className={styles.modalTableEmptyCell}>
                            <div className={styles.modalTableEmpty}>
                              <span className={styles.modalEmptyTitle}>No issues</span>
                              <span className={styles.modalEmptyText}>
                                There are no issue records for this supplier yet.
                              </span>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredIssueRows.map((row) => (
                          <tr key={row.id}>
                            <td>
                              <button
                                type="button"
                                className={styles.modalRowApply}
                                onClick={() => applyIssueRow(row)}
                              >
                                {row.issue_number}
                              </button>
                            </td>
                            <td>{row.issue_date}</td>
                            <td>{row.supplier_name}</td>
                            <td>
                              <span className={styles.modalCellMono}>{row.receipt_number}</span>
                            </td>
                            <td>
                              <span className={styles.modalCellMonoSm}>{row.item_code ?? "—"}</span>
                            </td>
                            <td className={styles.modalCellNumeric}>{row.qty}</td>
                            <td>
                              <span className={styles.modalCellMono}>{row.item_part_number ?? "—"}</span>
                            </td>
                            <td>
                              <span className={styles.modalCellMonoSm}>{row.barcode ?? "—"}</span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <footer className={styles.modalFooter}>
                <button type="button" className={styles.modalCloseBtn} onClick={() => setModalOpen(false)}>
                  Close
                </button>
              </footer>
            </div>
          </div>
        </div>
      ) : null}
    </HomeShell>
  );
}
