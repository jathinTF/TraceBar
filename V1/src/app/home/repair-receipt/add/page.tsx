"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu, pushHomeTransactionView } from "../../navigateHomeMenu";
import styles from "../../page.module.css";

type RepairRefRow = {
  id: string;
  repair_number: string;
  item_name: string | null;
  document_date: string;
  supplier_id: string;
  supplier_name: string;
  receipt_number: string;
  item_code: string | null;
  issue_quantity: string | number | null;
  repair_quantity: string | number | null;
  item_part_number: string | null;
  item_serial_number: string | null;
  barcode: string | null;
  problem_description: string | null;
  address: string | null;
  status: string;
};

type SupplierFromApi = { id: string; name: string };

const emptyForm = {
  documentNum: "",
  supplier: "",
  problemDescription: "",
  itemName: "",
  itemCode: "",
  issueQuantity: "",
  barcode: "",
  repairReceivedDate: "",
  comments: "",
  documentDate: "",
  receipt: "",
  address: "",
  itemPartNumber: "",
  itemSerialNumber: "",
  repairQuantity: "",
  repairReceivedQuantity: "",
  referenceNumber: "",
};

function qtyToFormString(q: string | number | null | undefined): string {
  if (q === null || q === undefined || q === "") {
    return "";
  }
  if (typeof q === "number") {
    return Number.isFinite(q) ? String(q) : "";
  }
  const n = Number(String(q).replace(/,/g, ""));
  return Number.isFinite(n) ? String(n) : String(q);
}

export default function AddRepairReceiptPage() {
  const router = useRouter();
  const [form, setForm] = useState(emptyForm);
  const [formKey, setFormKey] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSupplierId, setModalSupplierId] = useState("");
  const [repairsFromDb, setRepairsFromDb] = useState<RepairRefRow[]>([]);
  const [repairsLoaded, setRepairsLoaded] = useState(false);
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
        const res = await fetch("/api/repairs");
        const data = (await res.json()) as { repairs?: RepairRefRow[] };
        if (!cancelled && res.ok && Array.isArray(data.repairs)) {
          setRepairsFromDb(data.repairs);
        }
      } finally {
        if (!cancelled) {
          setRepairsLoaded(true);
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
      const res = await fetch("/api/repair-receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repairNumber: form.documentNum,
          receivedDate: form.repairReceivedDate,
          receivedQty: form.repairReceivedQuantity,
          itemName: form.itemName,
          documentDate: form.documentDate,
          supplier: form.supplier,
          receipt: form.receipt,
          problemDescription: form.problemDescription,
          address: form.address,
          itemPartNumber: form.itemPartNumber,
          issueQuantity: form.issueQuantity,
          itemSerialNumber: form.itemSerialNumber,
          barcode: form.barcode,
          repairQuantity: form.repairQuantity,
          comments: form.comments,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setSubmitError(data.message ?? "Could not save repair receipt.");
        return;
      }
      resetForm();
      pushHomeTransactionView(router, "repair-receipt");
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

  const filteredRepairRows = useMemo(() => {
    if (!modalSupplierId) {
      return [];
    }
    return repairsFromDb.filter((row) => row.supplier_id === modalSupplierId);
  }, [modalSupplierId, repairsFromDb]);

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

  const applyRepairRefRow = useCallback((row: RepairRefRow) => {
    const repairQtyStr = qtyToFormString(row.repair_quantity);
    setForm((prev) => ({
      ...prev,
      documentNum: row.repair_number,
      documentDate: row.document_date.slice(0, 10),
      supplier: row.supplier_name,
      receipt: row.receipt_number,
      problemDescription: row.problem_description ?? "",
      address: row.address ?? "",
      itemName: row.item_name ?? "",
      itemCode: row.item_code ?? "",
      issueQuantity: qtyToFormString(row.issue_quantity),
      repairQuantity: repairQtyStr,
      itemPartNumber: row.item_part_number ?? "",
      itemSerialNumber: row.item_serial_number ?? "",
      barcode: row.barcode ?? "",
    }));
    setBarcodeLookupError(null);
    setModalOpen(false);
  }, []);

  const tryFillRepairReceiptFromBarcode = useCallback(
    (raw: string) => {
      const code = raw.trim();
      if (!code) {
        setBarcodeLookupError(null);
        return;
      }
      const row = repairsFromDb.find((r) => (r.barcode ?? "").trim() === code);
      if (!row) {
        setBarcodeLookupError("No repair found for this barcode.");
        return;
      }
      setBarcodeLookupError(null);
      applyRepairRefRow({ ...row, barcode: code });
    },
    [repairsFromDb, applyRepairRefRow],
  );

  return (
    <HomeShell selectedMenu="Repair-Receipt" onSelectMenu={handleSelectMenu}>
      <header className={styles.pageIntro}>
        <span className={styles.kicker}>Transactions</span>
        <h2 className={styles.pageTitle}>Repair receipt</h2>
        <p className={styles.pageLead}>Log items received back after repair.</p>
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
            aria-label="Open repair references"
            title="Repair references"
          >
            ?
          </button>
        </div>

        <div className={styles.formGrid}>
          <label className={styles.formField}>
            <span>Document Num</span>
            <input
              type="text"
              placeholder="Enter repair number"
              value={form.documentNum}
              onChange={(e) => setForm((p) => ({ ...p, documentNum: e.target.value }))}
              required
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
            <span>Supplier</span>
            <input
              type="text"
              value={form.supplier}
              onChange={(e) => setForm((p) => ({ ...p, supplier: e.target.value }))}
              required
            />
          </label>
          <label className={styles.formField}>
            <span>Receipt</span>
            <input
              type="text"
              value={form.receipt}
              onChange={(e) => setForm((p) => ({ ...p, receipt: e.target.value }))}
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
              onBlur={(e) => tryFillRepairReceiptFromBarcode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  tryFillRepairReceiptFromBarcode((e.target as HTMLInputElement).value);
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
            <span>Repair Received Date</span>
            <input
              type="date"
              value={form.repairReceivedDate}
              onChange={(e) => setForm((p) => ({ ...p, repairReceivedDate: e.target.value }))}
              required
            />
          </label>
          <label className={styles.formField}>
            <span>Repair Received Quantity</span>
            <input
              type="text"
              inputMode="numeric"
              value={form.repairReceivedQuantity}
              onChange={(e) => setForm((p) => ({ ...p, repairReceivedQuantity: e.target.value }))}
              required
            />
          </label>

          <label className={styles.formField}>
            <span>Comments</span>
            <textarea
              value={form.comments}
              onChange={(e) => setForm((p) => ({ ...p, comments: e.target.value }))}
              rows={4}
            />
          </label>
          <label className={styles.formField}>
            <span>Reference Number</span>
            <input
              type="text"
              placeholder="Auto-generated"
              value={form.referenceNumber}
              readOnly
              className={styles.inputReadOnly}
              aria-readonly="true"
            />
          </label>
        </div>

        {submitError ? (
          <p className={styles.formSubmitError} role="alert">
            {submitError}
          </p>
        ) : null}

        <div className={styles.formActions}>
          <button className={styles.primaryAction} type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : "Submit"}
          </button>
          <button className={styles.secondaryAction} type="button" onClick={resetForm}>
            Reset
          </button>
          <Link href="/home?view=repair-receipt" className={styles.cancelDanger}>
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
            aria-labelledby="repair-receipt-ref-title"
            aria-describedby="repair-receipt-ref-desc"
          >
            <header className={styles.modalHeader}>
              <div className={styles.modalHeaderText}>
                <h3 id="repair-receipt-ref-title">Repair references</h3>
                <p id="repair-receipt-ref-desc" className={styles.modalHeaderDesc}>
                  Pick a supplier, then click a repair row to fill the form.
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
                  <span className={styles.modalFilterHint}>Select a supplier to load repairs.</span>
                </div>
                <div className={styles.modalFilterRow}>
                  <label className={styles.modalRadio}>
                    <input type="radio" name="repair-receipt-doc-filter" checked onChange={() => {}} />
                    <span>By supplier</span>
                  </label>
                  <div className={styles.modalSelectWrap}>
                    <label htmlFor="repair-receipt-modal-supplier" className={styles.visuallyHidden}>
                      Supplier
                    </label>
                    <select
                      id="repair-receipt-modal-supplier"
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

              <section className={styles.modalTableSection} aria-label="Repair records">
                <div className={styles.modalTableToolbar}>
                  <span className={styles.modalTableTitle}>Records</span>
                  {modalSupplierId ? (
                    <span className={styles.modalTableCount}>
                      {filteredRepairRows.length} {filteredRepairRows.length === 1 ? "row" : "rows"}
                    </span>
                  ) : (
                    <span className={styles.modalTableCountMuted}>No supplier selected</span>
                  )}
                </div>
                <div className={styles.modalTableWrap}>
                  <table className={styles.modalDataTable}>
                    <thead>
                      <tr>
                        <th>Document Num</th>
                        <th>Document date</th>
                        <th>Supplier</th>
                        <th>Receipt</th>
                        <th>Item code</th>
                        <th className={styles.modalThNumeric}>Issue Qty</th>
                        <th className={styles.modalThNumeric}>Repair Qty</th>
                        <th>Part #</th>
                        <th>Serial #</th>
                        <th>Barcode</th>
                      </tr>
                    </thead>
                    <tbody>
                      {!modalSupplierId ? (
                        <tr>
                          <td colSpan={10} className={styles.modalTableEmptyCell}>
                            <div className={styles.modalTableEmpty}>
                              <span className={styles.modalEmptyIcon} aria-hidden="true">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
                                  <path d="M4 7h16M4 12h10M4 17h16" />
                                </svg>
                              </span>
                              <span className={styles.modalEmptyTitle}>Select a supplier</span>
                              <span className={styles.modalEmptyText}>
                                Pick a supplier above to load repairs in the table.
                              </span>
                            </div>
                          </td>
                        </tr>
                      ) : !repairsLoaded ? (
                        <tr>
                          <td colSpan={10} className={styles.modalTableEmptyCell}>
                            <div className={styles.modalTableEmpty}>
                              <span className={styles.modalEmptyTitle}>Loading repairs…</span>
                              <span className={styles.modalEmptyText}>Fetching repair records from the database.</span>
                            </div>
                          </td>
                        </tr>
                      ) : filteredRepairRows.length === 0 ? (
                        <tr>
                          <td colSpan={10} className={styles.modalTableEmptyCell}>
                            <div className={styles.modalTableEmpty}>
                              <span className={styles.modalEmptyTitle}>No repairs</span>
                              <span className={styles.modalEmptyText}>
                                There are no repair records for this supplier yet.
                              </span>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredRepairRows.map((row) => (
                          <tr key={row.id}>
                            <td>
                              <button
                                type="button"
                                className={styles.modalRowApply}
                                onClick={() => applyRepairRefRow(row)}
                              >
                                {row.repair_number}
                              </button>
                            </td>
                            <td>{row.document_date.slice(0, 10)}</td>
                            <td>{row.supplier_name}</td>
                            <td>
                              <span className={styles.modalCellMono}>{row.receipt_number}</span>
                            </td>
                            <td>
                              <span className={styles.modalCellMonoSm}>{row.item_code ?? "—"}</span>
                            </td>
                            <td className={styles.modalCellNumeric}>{row.issue_quantity ?? "—"}</td>
                            <td className={styles.modalCellNumeric}>{row.repair_quantity ?? "—"}</td>
                            <td>
                              <span className={styles.modalCellMono}>{row.item_part_number ?? "—"}</span>
                            </td>
                            <td>
                              <span className={styles.modalCellMonoSm}>{row.item_serial_number ?? "—"}</span>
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
