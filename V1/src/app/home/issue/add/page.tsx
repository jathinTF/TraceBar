"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu, pushHomeTransactionView } from "../../navigateHomeMenu";
import { parseNumericQty, validateIssueQtyAtMost } from "@/lib/issue-receipt-qty";
import styles from "../../page.module.css";

function parseQtyStr(v: string): number | null {
  const s = String(v).trim();
  if (!s) {
    return null;
  }
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

function itemQuantityRemainingForReceipt(r: ApiReceiptRow): string {
  if (r.item_quantity_remaining != null && String(r.item_quantity_remaining).trim() !== "") {
    return String(r.item_quantity_remaining);
  }
  if (r.item_quantity != null && String(r.item_quantity).trim() !== "") {
    return String(r.item_quantity);
  }
  return "";
}

type ApiSupplier = { id: string; name: string };

type ApiReceiptRow = {
  id: string;
  supplier_id: string;
  bill_number: string;
  receipt_number: string;
  supplier_name: string;
  item_name: string;
  item_quantity: string | null;
  item_quantity_remaining: string | null;
  item_code: string | null;
  item_part_number: string | null;
  bill_date: string;
  received_date: string;
  barcode: string | null;
};

const emptyForm = {
  issueNumber: "",
  issueDate: "",
  receiptDate: "",
  billDate: "",
  itemCode: "",
  itemPartNumber: "",
  supplier: "",
  issueQuantity: "",
  receiptNumber: "",
  billNumber: "",
  itemName: "",
  itemQuantity: "",
  barcode: "",
};

export default function AddIssuePage() {
  const router = useRouter();
  const [form, setForm] = useState(emptyForm);
  const [formKey, setFormKey] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSupplierId, setModalSupplierId] = useState("");
  const [suppliers, setSuppliers] = useState<ApiSupplier[]>([]);
  const [receipts, setReceipts] = useState<ApiReceiptRow[]>([]);
  const [refsLoaded, setRefsLoaded] = useState(false);
  const [refsError, setRefsError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [barcodeLookupError, setBarcodeLookupError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setRefsError(null);
      try {
        const [sr, rr] = await Promise.all([fetch("/api/suppliers"), fetch("/api/receipts")]);
        const sd = (await sr.json()) as { suppliers?: ApiSupplier[]; message?: string };
        const rd = (await rr.json()) as { receipts?: ApiReceiptRow[]; message?: string };
        if (!sr.ok) {
          throw new Error(sd.message ?? "Could not load suppliers.");
        }
        if (!rr.ok) {
          throw new Error(rd.message ?? "Could not load receipts.");
        }
        if (!cancelled) {
          setSuppliers(Array.isArray(sd.suppliers) ? sd.suppliers : []);
          setReceipts(Array.isArray(rd.receipts) ? rd.receipts : []);
        }
      } catch (e) {
        if (!cancelled) {
          setRefsError(e instanceof Error ? e.message : "Could not load reference data.");
        }
      } finally {
        if (!cancelled) {
          setRefsLoaded(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const resetForm = useCallback(() => {
    setForm(emptyForm);
    setFormKey((k) => k + 1);
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    const issueQ = parseNumericQty(form.issueQuantity);
    if (issueQ === null) {
      setSubmitError("Enter a valid issue quantity.");
      return;
    }
    const itemCap = parseNumericQty(form.itemQuantity);
    const qtyCheck = validateIssueQtyAtMost(issueQ, itemCap);
    if (!qtyCheck.ok) {
      setSubmitError(qtyCheck.message);
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/issues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receiptNumber: form.receiptNumber,
          issueDate: form.issueDate,
          itemName: form.itemName,
          qty: form.issueQuantity,
          itemCode: form.itemCode,
          itemPartNumber: form.itemPartNumber,
          barcode: form.barcode,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setSubmitError(data.message ?? "Could not save issue.");
        return;
      }
      resetForm();
      pushHomeTransactionView(router, "issue");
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

  const filteredReceiptRows = useMemo(() => {
    if (!modalSupplierId) {
      return [];
    }
    return receipts.filter((row) => row.supplier_id === modalSupplierId);
  }, [modalSupplierId, receipts]);

  const applyReceiptRow = useCallback((r: ApiReceiptRow) => {
    setForm((p) => ({
      ...p,
      receiptNumber: r.receipt_number,
      receiptDate: r.received_date?.length >= 10 ? r.received_date.slice(0, 10) : r.received_date,
      billNumber: r.bill_number,
      billDate: r.bill_date?.length >= 10 ? r.bill_date.slice(0, 10) : r.bill_date,
      itemName: r.item_name,
      itemQuantity: itemQuantityRemainingForReceipt(r),
      itemCode: r.item_code ?? "",
      itemPartNumber: r.item_part_number ?? "",
      barcode: r.barcode ?? "",
      supplier: r.supplier_name,
    }));
    setBarcodeLookupError(null);
    setModalOpen(false);
  }, []);

  const tryFillFromBarcode = useCallback(async (raw: string) => {
    const code = raw.trim();
    if (!code) {
      setBarcodeLookupError(null);
      return;
    }
    setBarcodeLookupError(null);
    try {
      const res = await fetch(`/api/item-search?barcode=${encodeURIComponent(code)}`);
      const data = (await res.json()) as {
        message?: string;
        receipt?: {
          itemName: string;
          date: string;
          quantity: string | null;
          receiptNumber?: string;
          billNumber?: string;
          billDate?: string;
          itemCode?: string | null;
          itemPartNumber?: string | null;
          itemQuantityRemaining?: string | null;
          supplier?: string;
          barcode?: string;
        } | null;
      };
      if (!res.ok) {
        setBarcodeLookupError(data.message ?? "Could not look up barcode.");
        return;
      }
      const r = data.receipt;
      const receiptNumber = r?.receiptNumber?.trim();
      if (!r || !receiptNumber) {
        setBarcodeLookupError("No stock receipt found for this barcode.");
        return;
      }
      const rem =
        r.itemQuantityRemaining != null && String(r.itemQuantityRemaining).trim() !== ""
          ? String(r.itemQuantityRemaining)
          : r.quantity != null && String(r.quantity).trim() !== ""
            ? String(r.quantity)
            : "";
      setForm((p) => ({
        ...p,
        barcode: code,
        receiptNumber,
        receiptDate: r.date?.length >= 10 ? r.date.slice(0, 10) : (r.date ?? ""),
        billNumber: r.billNumber ?? "",
        billDate:
          r.billDate && r.billDate.length >= 10 ? r.billDate.slice(0, 10) : (r.billDate ?? ""),
        itemName: r.itemName,
        itemQuantity: rem,
        itemCode: r.itemCode ?? "",
        itemPartNumber: r.itemPartNumber ?? "",
        supplier: r.supplier ?? "",
      }));
    } catch {
      setBarcodeLookupError("Could not look up barcode.");
    }
  }, []);

  const syncItemQuantityFromReceiptNumber = useCallback(
    (receiptNumberRaw: string) => {
      const rn = receiptNumberRaw.trim();
      if (!rn) {
        return;
      }
      const match = receipts.find((x) => x.receipt_number === rn);
      if (!match) {
        return;
      }
      const rem = itemQuantityRemainingForReceipt(match);
      if (rem !== "") {
        setForm((p) => ({ ...p, itemQuantity: rem }));
      }
    },
    [receipts],
  );

  useEffect(() => {
    if (!modalOpen) {
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const rr = await fetch("/api/receipts", { cache: "no-store" });
        const rd = (await rr.json()) as { receipts?: ApiReceiptRow[] };
        if (!cancelled && rr.ok && Array.isArray(rd.receipts)) {
          setReceipts(rd.receipts);
        }
      } catch {
        /* keep existing list */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [modalOpen]);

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

  const openModal = () => {
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
  };

  return (
    <HomeShell selectedMenu="Issue" onSelectMenu={handleSelectMenu}>
      <header className={styles.pageIntro}>
        <span className={styles.kicker}>Transactions</span>
        <h2 className={styles.pageTitle}>Add issue</h2>
        <p className={styles.pageLead}>Create an issue from a receipt line.</p>
      </header>

      {refsError ? (
        <p className={styles.formSubmitError} role="alert">
          {refsError} Some receipt helpers may be limited.
        </p>
      ) : null}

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
              onClick={openModal}
              disabled={!refsLoaded || suppliers.length === 0}
              aria-label="Open receipt details"
              title="Receipt details"
            >
              ?
            </button>
          </div>

          <div className={styles.formGrid}>
            <label className={styles.formField}>
              <span>Issue Number</span>
              <input
                type="text"
                placeholder="Auto-generated"
                value={form.issueNumber}
                readOnly
                className={styles.inputReadOnly}
                aria-readonly="true"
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
              <span>Issue Date</span>
              <input
                type="date"
                value={form.issueDate}
                onChange={(e) => setForm((p) => ({ ...p, issueDate: e.target.value }))}
                required
              />
            </label>
            <label className={styles.formField}>
              <span>Receipt Number</span>
              <input
                type="text"
                value={form.receiptNumber}
                onChange={(e) => setForm((p) => ({ ...p, receiptNumber: e.target.value }))}
                onBlur={(e) => syncItemQuantityFromReceiptNumber(e.target.value)}
                required
              />
            </label>

            <label className={styles.formField}>
              <span>Receipt Date</span>
              <input
                type="date"
                value={form.receiptDate}
                onChange={(e) => setForm((p) => ({ ...p, receiptDate: e.target.value }))}
                required
              />
            </label>
            <label className={styles.formField}>
              <span>Bill Number</span>
              <input
                type="text"
                value={form.billNumber}
                onChange={(e) => setForm((p) => ({ ...p, billNumber: e.target.value }))}
                required
              />
            </label>

            <label className={styles.formField}>
              <span>Bill Date</span>
              <input
                type="date"
                value={form.billDate}
                onChange={(e) => setForm((p) => ({ ...p, billDate: e.target.value }))}
                required
              />
            </label>
            <label className={styles.formField}>
              <span>Item Code</span>
              <input
                type="text"
                value={form.itemCode}
                onChange={(e) => setForm((p) => ({ ...p, itemCode: e.target.value }))}
                required
              />
            </label>
            <label className={styles.formField}>
              <span>Item quantity (remaining)</span>
              <input
                type="text"
                inputMode="numeric"
                value={form.itemQuantity}
                onChange={(e) => setForm((p) => ({ ...p, itemQuantity: e.target.value }))}
                required
                aria-describedby="add-issue-item-qty-hint"
              />
              <span id="add-issue-item-qty-hint" className={styles.fieldHint}>
                Remaining on receipt after prior issues. Tab out of Receipt Number to refresh.
              </span>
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
              <span>Barcode</span>
              <input
                type="text"
                placeholder="Scan or enter barcode"
                value={form.barcode}
                onChange={(e) => {
                  setBarcodeLookupError(null);
                  setForm((p) => ({ ...p, barcode: e.target.value }));
                }}
                onBlur={(e) => {
                  void tryFillFromBarcode(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void tryFillFromBarcode((e.target as HTMLInputElement).value);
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
              <span>Supplier</span>
              <input
                type="text"
                value={form.supplier}
                readOnly
                className={styles.inputReadOnly}
                placeholder="Filled from receipt details"
                aria-readonly="true"
              />
            </label>
            <div className={styles.formGridSpacer} aria-hidden="true" />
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
            <Link href="/home?view=issue" className={styles.cancelDanger}>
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
              closeModal();
            }
          }}
        >
          <div
            className={styles.modalDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="receipt-details-title"
            aria-describedby="receipt-details-desc"
          >
            <header className={styles.modalHeader}>
              <div className={styles.modalHeaderText}>
                <h3 id="receipt-details-title">Receipt details</h3>
                <p id="receipt-details-desc" className={styles.modalHeaderDesc}>
                  Pick a supplier, then a receipt line.
                </p>
              </div>
              <button
                type="button"
                className={styles.modalCloseIcon}
                onClick={closeModal}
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
                  <span className={styles.modalFilterHint}>Select a supplier to load receipts.</span>
                </div>
                <div className={styles.modalFilterRow}>
                  <label className={styles.modalRadio}>
                    <input type="radio" name="receipt-filter" checked onChange={() => {}} />
                    <span>By supplier</span>
                  </label>
                  <div className={styles.modalSelectWrap}>
                    <label htmlFor="receipt-modal-supplier" className={styles.visuallyHidden}>
                      Supplier
                    </label>
                    <select
                      id="receipt-modal-supplier"
                      className={styles.modalSelect}
                      value={modalSupplierId}
                      onChange={(e) => setModalSupplierId(e.target.value)}
                      disabled={!refsLoaded || suppliers.length === 0}
                    >
                      <option value="">
                        {!refsLoaded
                          ? "Loading suppliers…"
                          : suppliers.length === 0
                            ? "No suppliers in database"
                            : "Select supplier"}
                      </option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              <section className={styles.modalTableSection} aria-label="Receipt records">
                <div className={styles.modalTableToolbar}>
                  <span className={styles.modalTableTitle}>Records</span>
                  {modalSupplierId ? (
                    <span className={styles.modalTableCount}>
                      {filteredReceiptRows.length}{" "}
                      {filteredReceiptRows.length === 1 ? "row" : "rows"}
                    </span>
                  ) : (
                    <span className={styles.modalTableCountMuted}>No supplier selected</span>
                  )}
                </div>
                <div className={styles.modalTableWrap}>
                  <table className={styles.modalDataTable}>
                    <thead>
                      <tr>
                        <th>Receipt #</th>
                        <th>Receipt date</th>
                        <th>Supplier</th>
                        <th>Bill #</th>
                        <th>Bill date</th>
                        <th className={styles.modalThNumeric}>Qty (receipt)</th>
                        <th className={styles.modalThNumeric}>Remaining</th>
                        <th>Item code</th>
                        <th>Part #</th>
                        <th>Barcode</th>
                        <th className={styles.thActions}>Use</th>
                      </tr>
                    </thead>
                    <tbody>
                      {!modalSupplierId ? (
                        <tr>
                          <td colSpan={11} className={styles.modalTableEmptyCell}>
                            <div className={styles.modalTableEmpty}>
                              <span className={styles.modalEmptyIcon} aria-hidden="true">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
                                  <path d="M4 7h16M4 12h10M4 17h16" />
                                </svg>
                              </span>
                              <span className={styles.modalEmptyTitle}>Select a supplier</span>
                              <span className={styles.modalEmptyText}>
                                Pick a supplier above to load receipt lines in the table.
                              </span>
                            </div>
                          </td>
                        </tr>
                      ) : filteredReceiptRows.length === 0 ? (
                        <tr>
                          <td colSpan={11} className={styles.modalTableEmptyCell}>
                            <div className={styles.modalTableEmpty}>
                              <span className={styles.modalEmptyTitle}>No receipts</span>
                              <span className={styles.modalEmptyText}>
                                There are no receipt records for this supplier yet.
                              </span>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredReceiptRows.map((row) => {
                          const remaining = itemQuantityRemainingForReceipt(row);
                          return (
                            <tr key={row.id}>
                              <td>
                                <span className={styles.modalCellMono}>{row.receipt_number}</span>
                              </td>
                              <td>
                                {row.received_date?.length >= 10
                                  ? row.received_date.slice(0, 10)
                                  : row.received_date}
                              </td>
                              <td>{row.supplier_name}</td>
                              <td>
                                <span className={styles.modalCellMono}>{row.bill_number}</span>
                              </td>
                              <td>
                                {row.bill_date?.length >= 10 ? row.bill_date.slice(0, 10) : row.bill_date}
                              </td>
                              <td className={styles.modalCellNumeric}>
                                {row.item_quantity != null ? row.item_quantity : "—"}
                              </td>
                              <td className={styles.modalCellNumeric}>
                                {remaining !== "" ? remaining : "—"}
                              </td>
                              <td>
                                <span className={styles.modalCellBadge}>{row.item_code ?? "—"}</span>
                              </td>
                              <td>
                                <span className={styles.modalCellMono}>{row.item_part_number ?? "—"}</span>
                              </td>
                              <td>
                                <span className={styles.modalCellMonoSm}>{row.barcode ?? "—"}</span>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className={styles.secondaryAction}
                                  style={{ padding: "6px 10px", fontSize: "0.8rem" }}
                                  onClick={() => applyReceiptRow(row)}
                                >
                                  Fill form
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <footer className={styles.modalFooter}>
                <button type="button" className={styles.modalCloseBtn} onClick={closeModal}>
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
