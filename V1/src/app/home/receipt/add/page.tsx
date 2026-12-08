"use client";

import Link from "next/link";
import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu, pushHomeTransactionView } from "../../navigateHomeMenu";
import styles from "../../page.module.css";
import { isUuid } from "@/lib/id-validation";

const emptyForm = {
  billNumber: "",
  receiptNo: "",
  supplier: "",
  itemName: "",
  itemQuantity: "",
  itemSerialNumber: "",
  productAttachments: null as FileList | null,
  billDate: "",
  receivedDate: "",
  address: "",
  unitPrice: "",
  itemCode: "",
  itemPartNumber: "",
  installationAttachments: null as FileList | null,
};

type SupplierOption = { id: string; name: string };

type TraceContext = {
  kind: string;
  id: string;
  itemCode: string;
  itemName: string;
  itemPartNumber: string;
  itemSerialNumber: string | null;
};

function SelectedFilesList({ files }: { files: FileList | null }) {
  if (!files?.length) {
    return null;
  }
  return (
    <ul className={styles.selectedFileList} aria-label="Selected files">
      {Array.from(files).map((f, i) => (
        <li key={`${f.name}-${i}-${f.size}`}>{f.name}</li>
      ))}
    </ul>
  );
}

function AddReceiptFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [form, setForm] = useState(emptyForm);
  const [formKey, setFormKey] = useState(0);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [suppliersLoaded, setSuppliersLoaded] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [traceContext, setTraceContext] = useState<TraceContext | null>(null);
  const [traceLoadError, setTraceLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/suppliers");
        const data = (await res.json()) as { suppliers?: SupplierOption[] };
        if (!cancelled && res.ok && Array.isArray(data.suppliers)) {
          setSuppliers(data.suppliers);
        }
      } catch {
        if (!cancelled) {
          setSubmitError("Could not load suppliers. Check database connection.");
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

  useEffect(() => {
    const kind = searchParams.get("traceKind")?.trim();
    const id = searchParams.get("traceId")?.trim();
    if (!kind || !id) {
      setTraceContext(null);
      setTraceLoadError(null);
      return;
    }
    if (!isUuid(id)) {
      setTraceContext(null);
      setTraceLoadError("Invalid master link (id).");
      return;
    }
    if (!["product", "node", "ss", "lru", "sru"].includes(kind)) {
      setTraceContext(null);
      setTraceLoadError("Invalid master link (kind).");
      return;
    }

    let cancelled = false;
    (async () => {
      setTraceLoadError(null);
      try {
        const res = await fetch(
          `/api/product-trace-context?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}`,
        );
        const data = (await res.json()) as TraceContext & { message?: string };
        if (cancelled) {
          return;
        }
        if (!res.ok) {
          setTraceContext(null);
          setTraceLoadError(data.message ?? "Could not load the selected master row.");
          return;
        }
        const ctx: TraceContext = {
          kind: data.kind,
          id: data.id,
          itemCode: String(data.itemCode ?? ""),
          itemName: String(data.itemName ?? ""),
          itemPartNumber: String(data.itemPartNumber ?? ""),
          itemSerialNumber:
            data.itemSerialNumber != null && String(data.itemSerialNumber).trim() !== ""
              ? String(data.itemSerialNumber)
              : null,
        };
        setTraceContext(ctx);
        setForm((prev) => ({
          ...prev,
          itemCode: ctx.itemCode,
          itemName: ctx.itemName,
          itemPartNumber: ctx.itemPartNumber,
          itemSerialNumber: ctx.itemSerialNumber ?? prev.itemSerialNumber,
        }));
      } catch {
        if (!cancelled) {
          setTraceContext(null);
          setTraceLoadError("Could not load the selected master row.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  const resetForm = useCallback(() => {
    setForm({
      ...emptyForm,
      ...(traceContext
        ? {
            itemCode: traceContext.itemCode,
            itemName: traceContext.itemName,
            itemPartNumber: traceContext.itemPartNumber,
            itemSerialNumber: traceContext.itemSerialNumber ?? "",
          }
        : {}),
    });
    setFormKey((k) => k + 1);
  }, [traceContext]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    if (!form.supplier) {
      setSubmitError("Select a supplier.");
      return;
    }
    setIsSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("supplierId", form.supplier);
      fd.append("billNumber", form.billNumber);
      fd.append("billDate", form.billDate);
      fd.append("receivedDate", form.receivedDate);
      fd.append("deliveryAddress", form.address);
      fd.append("itemName", form.itemName);
      fd.append("itemQuantity", form.itemQuantity);
      fd.append("itemSerialNumber", form.itemSerialNumber);
      fd.append("unitPrice", form.unitPrice);
      fd.append("itemCode", form.itemCode);
      fd.append("itemPartNumber", form.itemPartNumber);
      if (traceContext) {
        fd.append("traceKind", traceContext.kind);
        fd.append("traceId", traceContext.id);
      }
      if (form.productAttachments?.length) {
        for (const f of Array.from(form.productAttachments)) {
          fd.append("productAttachments", f);
        }
      }
      if (form.installationAttachments?.length) {
        for (const f of Array.from(form.installationAttachments)) {
          fd.append("installationAttachments", f);
        }
      }
      const res = await fetch("/api/receipts", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { message?: string; id?: string };
      if (!res.ok) {
        setSubmitError(data.message ?? "Could not save receipt.");
        return;
      }
      resetForm();
      if (data.id) {
        router.push(`/home/receipt/${data.id}/view`);
        return;
      }
      pushHomeTransactionView(router, "receipt");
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

  const traceLabel =
    traceContext == null
      ? null
      : `${traceContext.kind.toUpperCase()} ${traceContext.itemCode}`.trim();

  return (
    <HomeShell selectedMenu="Receipt" onSelectMenu={handleSelectMenu}>
      <header className={styles.pageIntro}>
        <span className={styles.kicker}>Transactions</span>
        <h2 className={styles.pageTitle}>Add receipt</h2>
        <p className={styles.pageLead}>
          Record a supplier receipt. Quantity sets how many unit barcodes are created.
        </p>
        {traceLoadError ? (
          <p className={styles.formSubmitError} role="alert">
            {traceLoadError}
          </p>
        ) : null}
        {traceContext && traceLabel ? (
          <p className={styles.pageLead} style={{ marginTop: 8 }}>
            Linked to master <strong>{traceLabel}</strong>. Item fields below were prefilled; you can adjust them
            before saving. The receipt stays tied to this master row.
          </p>
        ) : null}
      </header>

      <form key={formKey} className={styles.supplierForm} onSubmit={handleSubmit}>
        <div className={styles.formGrid}>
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
            <span>Receipt No.</span>
            <input
              type="text"
              placeholder="Auto-generated"
              value={form.receiptNo}
              readOnly
              className={styles.inputReadOnly}
              aria-readonly="true"
            />
          </label>
          <label className={styles.formField}>
            <span>Received Date</span>
            <input
              type="date"
              value={form.receivedDate}
              onChange={(e) => setForm((p) => ({ ...p, receivedDate: e.target.value }))}
              required
            />
          </label>

          <label className={styles.formField}>
            <span>Supplier</span>
            <select
              value={form.supplier}
              onChange={(e) => setForm((p) => ({ ...p, supplier: e.target.value }))}
              required
              disabled={!suppliersLoaded || suppliers.length === 0}
            >
              <option value="">
                {!suppliersLoaded
                  ? "Loading suppliers…"
                  : suppliers.length === 0
                    ? "Add a supplier first"
                    : "Select supplier"}
              </option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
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
            <span>Unit Price (Rs)</span>
            <input
              type="text"
              inputMode="decimal"
              value={form.unitPrice}
              onChange={(e) => setForm((p) => ({ ...p, unitPrice: e.target.value }))}
              required
            />
          </label>

          <label className={styles.formField}>
            <span>Item Quantity</span>
            <input
              type="text"
              inputMode="numeric"
              value={form.itemQuantity}
              onChange={(e) => setForm((p) => ({ ...p, itemQuantity: e.target.value }))}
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
            <span>Item Serial Number</span>
            <input
              type="text"
              value={form.itemSerialNumber}
              onChange={(e) => setForm((p) => ({ ...p, itemSerialNumber: e.target.value }))}
              required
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
            <span>Product Attachments</span>
            <input
              type="file"
              className={styles.fileInput}
              multiple
              aria-describedby="product-attachments-hint"
              onChange={(e) =>
                setForm((p) => ({ ...p, productAttachments: e.target.files }))
              }
            />
            <span id="product-attachments-hint" className={styles.fieldHint}>
              Multi-select with Ctrl or Shift+click.
            </span>
            <SelectedFilesList files={form.productAttachments} />
          </label>
          <label className={styles.formField}>
            <span>Installation Attachments</span>
            <input
              type="file"
              className={styles.fileInput}
              multiple
              aria-describedby="installation-attachments-hint"
              onChange={(e) =>
                setForm((p) => ({ ...p, installationAttachments: e.target.files }))
              }
            />
            <span id="installation-attachments-hint" className={styles.fieldHint}>
              Multi-select with Ctrl or Shift+click.
            </span>
            <SelectedFilesList files={form.installationAttachments} />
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
            disabled={isSubmitting || !suppliersLoaded || suppliers.length === 0}
          >
            {isSubmitting ? "Saving…" : "Submit"}
          </button>
          <button className={styles.secondaryAction} type="button" onClick={resetForm}>
            Reset
          </button>
          <Link href="/home?view=receipt" className={styles.ghostAction}>
            Cancel
          </Link>
        </div>
      </form>
    </HomeShell>
  );
}

export default function AddReceiptPage() {
  return (
    <Suspense
      fallback={
        <div className={styles.pageIntro}>
          <p className={styles.pageLead}>Loading…</p>
        </div>
      }
    >
      <AddReceiptFormInner />
    </Suspense>
  );
}
