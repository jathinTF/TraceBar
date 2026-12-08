"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { HomeShell } from "../../../HomeShell";
import { navigateHomeMenu } from "../../../navigateHomeMenu";
import detail from "../../../transaction-detail.module.css";

type SupplierOpt = { id: string; name: string };

type AttachmentRow = {
  id: string;
  kind: string;
  original_filename: string;
  content_type: string;
};

export default function ReceiptEditPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const [suppliers, setSuppliers] = useState<SupplierOpt[]>([]);
  const [receiptNumber, setReceiptNumber] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [billDate, setBillDate] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemQuantity, setItemQuantity] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [itemCode, setItemCode] = useState("");
  const [itemPartNumber, setItemPartNumber] = useState("");
  const [itemSerialNumber, setItemSerialNumber] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [attachments, setAttachments] = useState<AttachmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [uploadingKind, setUploadingKind] = useState<"product" | "installation" | null>(null);
  const [productFileKey, setProductFileKey] = useState(0);
  const [installationFileKey, setInstallationFileKey] = useState(0);
  const productFileRef = useRef<HTMLInputElement>(null);
  const installationFileRef = useRef<HTMLInputElement>(null);

  const onMenu = useCallback((l: string) => navigateHomeMenu(router, l), [router]);

  const refreshAttachments = useCallback(async () => {
    if (!id) {
      return;
    }
    const res = await fetch(`/api/receipts/${id}`, { cache: "no-store" });
    const d = (await res.json()) as { attachments?: AttachmentRow[]; message?: string };
    if (!res.ok) {
      return;
    }
    const atts = d.attachments;
    setAttachments(Array.isArray(atts) ? atts : []);
  }, [id]);

  useEffect(() => {
    let c = false;
    (async () => {
      try {
        const res = await fetch("/api/suppliers");
        const data = (await res.json()) as { suppliers?: SupplierOpt[] };
        if (res.ok && Array.isArray(data.suppliers) && !c) {
          setSuppliers(data.suppliers);
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      c = true;
    };
  }, []);

  useEffect(() => {
    if (!id) {
      return;
    }
    let c = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/receipts/${id}`, { cache: "no-store" });
        const d = (await res.json()) as Record<string, unknown> & {
          message?: string;
          attachments?: AttachmentRow[];
        };
        if (!res.ok) {
          throw new Error(d.message ?? "Not found");
        }
        if (!c) {
          setReceiptNumber(String(d.receipt_number ?? ""));
          setSupplierId(String(d.supplier_id ?? ""));
          setBillNumber(String(d.bill_number ?? ""));
          setBillDate(String(d.bill_date ?? "").slice(0, 10));
          setReceivedDate(String(d.received_date ?? "").slice(0, 10));
          setItemName(String(d.item_name ?? ""));
          setItemQuantity(d.item_quantity != null ? String(d.item_quantity) : "");
          setUnitPrice(d.unit_price != null ? String(d.unit_price) : "");
          setItemCode(String(d.item_code ?? ""));
          setItemPartNumber(String(d.item_part_number ?? ""));
          setItemSerialNumber(String(d.item_serial_number ?? ""));
          setDeliveryAddress(String(d.delivery_address ?? ""));
          const atts = d.attachments;
          setAttachments(Array.isArray(atts) ? atts : []);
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

  async function removeAttachment(attId: string) {
    setErr(null);
    setDeletingId(attId);
    try {
      const res = await fetch(`/api/receipts/${id}/attachments/${attId}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setErr(data.message ?? "Could not remove attachment.");
        return;
      }
      await refreshAttachments();
    } finally {
      setDeletingId(null);
    }
  }

  async function uploadMore(kind: "product" | "installation") {
    setErr(null);
    const ref = kind === "product" ? productFileRef : installationFileRef;
    const files = ref.current?.files;
    if (!files?.length) {
      setErr(`Choose one or more ${kind === "product" ? "product" : "installation"} files first.`);
      return;
    }
    setUploadingKind(kind);
    try {
      const fd = new FormData();
      fd.append("kind", kind);
      for (const f of Array.from(files)) {
        fd.append("files", f);
      }
      const res = await fetch(`/api/receipts/${id}/attachments`, { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setErr(data.message ?? "Upload failed.");
        return;
      }
      if (kind === "product") {
        setProductFileKey((k) => k + 1);
      } else {
        setInstallationFileKey((k) => k + 1);
      }
      await refreshAttachments();
    } finally {
      setUploadingKind(null);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/receipts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId,
          billNumber,
          billDate,
          receivedDate,
          deliveryAddress,
          itemName,
          itemQuantity,
          itemSerialNumber,
          unitPrice,
          itemCode,
          itemPartNumber,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setErr(data.message ?? "Save failed");
        return;
      }
      router.push(`/home/receipt/${id}/view`);
    } finally {
      setSaving(false);
    }
  }

  const productAttachments = attachments.filter((a) => a.kind === "product");
  const installationAttachments = attachments.filter((a) => a.kind === "installation");

  return (
    <HomeShell selectedMenu="Receipt" onSelectMenu={onMenu}>
      <div className={detail.page}>
        <div className={detail.toolbar}>
          <div className={detail.toolbarLeft}>
            <Link href={`/home/receipt/${id}/view`} className={detail.backLink}>
              ← Back to view
            </Link>
            <h1 className={detail.title}>Edit receipt</h1>
            <p className={detail.subtitle}>
              Receipt number is fixed. Changing quantity updates unit barcodes.
            </p>
          </div>
        </div>
        <div className={`${detail.card} ${detail.cardAccent}`}>
          {loading ? (
            <p className={detail.loadingState}>Loading…</p>
          ) : (
            <form onSubmit={onSubmit}>
              <div className={detail.formGrid}>
                <label className={detail.formField}>
                  <span>Receipt no.</span>
                  <input value={receiptNumber} readOnly className={detail.inputReadOnly} />
                </label>
                <label className={detail.formField}>
                  <span>Supplier</span>
                  <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
                    <option value="">Select</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={detail.formField}>
                  <span>Bill number</span>
                  <input value={billNumber} onChange={(e) => setBillNumber(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Bill date</span>
                  <input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Received date</span>
                  <input
                    type="date"
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                    required
                  />
                </label>
                <label className={detail.formField}>
                  <span>Item quantity</span>
                  <input value={itemQuantity} onChange={(e) => setItemQuantity(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Unit price</span>
                  <input value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Item code</span>
                  <input value={itemCode} onChange={(e) => setItemCode(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Item part number</span>
                  <input value={itemPartNumber} onChange={(e) => setItemPartNumber(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Serial number</span>
                  <input value={itemSerialNumber} onChange={(e) => setItemSerialNumber(e.target.value)} required />
                </label>
                <label className={detail.formField} style={{ gridColumn: "1 / -1" }}>
                  <span>Delivery address</span>
                  <textarea value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} rows={3} required />
                </label>
              </div>

              <div className={detail.attachmentSection}>
                <h2 className={detail.sectionTitle}>Attachments</h2>
                <p className={detail.sectionLead}>
                  Download or remove existing files. Add more with the controls below (multiple files
                  per upload).
                </p>

                <p className={detail.attachmentHeading}>Product</p>
                {productAttachments.length > 0 ? (
                  <ul className={detail.attachmentUl}>
                    {productAttachments.map((a) => (
                      <li key={a.id} className={detail.attachmentLi}>
                        <div className={detail.attachmentRow}>
                          <a
                            href={`/api/receipts/${id}/attachments/${a.id}`}
                            className={detail.barcodeDownloadLink}
                            download={a.original_filename}
                          >
                            {a.original_filename}
                          </a>
                          <button
                            type="button"
                            className={detail.dangerTextBtn}
                            disabled={deletingId === a.id}
                            onClick={() => void removeAttachment(a.id)}
                          >
                            {deletingId === a.id ? "Removing…" : "Remove"}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={detail.sectionLead} style={{ marginBottom: 10 }}>
                    No product attachments yet.
                  </p>
                )}
                <div className={detail.formField} style={{ marginTop: 12, maxWidth: "100%" }}>
                  <span>Add product files</span>
                  <input
                    key={productFileKey}
                    ref={productFileRef}
                    type="file"
                    className={detail.fileInput}
                    multiple
                    aria-describedby="edit-product-files-hint"
                  />
                  <span id="edit-product-files-hint" className={detail.fieldHint}>
                    Multi-select: Ctrl or Shift+click.
                  </span>
                  <button
                    type="button"
                    className={detail.secondaryBtn}
                    style={{ marginTop: 10, width: "fit-content" }}
                    disabled={uploadingKind === "product"}
                    onClick={() => void uploadMore("product")}
                  >
                    {uploadingKind === "product" ? "Uploading…" : "Upload product files"}
                  </button>
                </div>

                <p className={detail.attachmentHeading} style={{ marginTop: 22 }}>
                  Installation
                </p>
                {installationAttachments.length > 0 ? (
                  <ul className={detail.attachmentUl}>
                    {installationAttachments.map((a) => (
                      <li key={a.id} className={detail.attachmentLi}>
                        <div className={detail.attachmentRow}>
                          <a
                            href={`/api/receipts/${id}/attachments/${a.id}`}
                            className={detail.barcodeDownloadLink}
                            download={a.original_filename}
                          >
                            {a.original_filename}
                          </a>
                          <button
                            type="button"
                            className={detail.dangerTextBtn}
                            disabled={deletingId === a.id}
                            onClick={() => void removeAttachment(a.id)}
                          >
                            {deletingId === a.id ? "Removing…" : "Remove"}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={detail.sectionLead} style={{ marginBottom: 10 }}>
                    No installation attachments yet.
                  </p>
                )}
                <div className={detail.formField} style={{ marginTop: 12, maxWidth: "100%" }}>
                  <span>Add installation files</span>
                  <input
                    key={installationFileKey}
                    ref={installationFileRef}
                    type="file"
                    className={detail.fileInput}
                    multiple
                    aria-describedby="edit-installation-files-hint"
                  />
                  <span id="edit-installation-files-hint" className={detail.fieldHint}>
                    Multi-select: Ctrl or Shift+click.
                  </span>
                  <button
                    type="button"
                    className={detail.secondaryBtn}
                    style={{ marginTop: 10, width: "fit-content" }}
                    disabled={uploadingKind === "installation"}
                    onClick={() => void uploadMore("installation")}
                  >
                    {uploadingKind === "installation" ? "Uploading…" : "Upload installation files"}
                  </button>
                </div>
              </div>

              {err ? (
                <p className={detail.formError} role="alert">
                  {err}
                </p>
              ) : null}
              <div className={detail.toolbar} style={{ marginTop: 20, marginBottom: 0 }}>
                <div />
                <div className={detail.toolbarRight}>
                  <Link href={`/home/receipt/${id}/view`} className={detail.secondaryBtn}>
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
