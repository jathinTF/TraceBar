"use client";

import Link from "next/link";
import { FormEvent, useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu, pushHomeTransactionView } from "../../navigateHomeMenu";
import styles from "../../page.module.css";

const emptyForm = {
  supplierName: "",
  contactPerson: "",
  contactNumber: "",
  email: "",
  address: "",
  city: "",
  country: "",
};

export default function AddSupplierPage() {
  const router = useRouter();
  const [supplierForm, setSupplierForm] = useState(emptyForm);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetSupplierForm = useCallback(() => {
    setSupplierForm(emptyForm);
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: supplierForm.supplierName,
          contactPerson: supplierForm.contactPerson,
          contactNumber: supplierForm.contactNumber,
          email: supplierForm.email,
          address: supplierForm.address,
          city: supplierForm.city,
          country: supplierForm.country,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setSubmitError(data.message ?? "Could not save supplier.");
        return;
      }
      resetSupplierForm();
      pushHomeTransactionView(router, "supplier");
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

  return (
    <HomeShell selectedMenu="Supplier" onSelectMenu={handleSelectMenu}>
      <header className={styles.pageIntro}>
        <span className={styles.kicker}>Transactions</span>
        <h2 className={styles.pageTitle}>Add supplier</h2>
        <p className={styles.pageLead}>Add a supplier record.</p>
      </header>

      <form className={styles.supplierForm} onSubmit={handleSubmit}>
        <div className={styles.formGrid}>
          <label className={styles.formField}>
            <span>Supplier Name</span>
            <input
              type="text"
              value={supplierForm.supplierName}
              onChange={(e) =>
                setSupplierForm((prev) => ({ ...prev, supplierName: e.target.value }))
              }
              required
            />
          </label>
          <label className={styles.formField}>
            <span>Contact Person</span>
            <input
              type="text"
              value={supplierForm.contactPerson}
              onChange={(e) =>
                setSupplierForm((prev) => ({ ...prev, contactPerson: e.target.value }))
              }
              required
            />
          </label>
          <label className={styles.formField}>
            <span>Contact Number</span>
            <input
              type="text"
              value={supplierForm.contactNumber}
              onChange={(e) =>
                setSupplierForm((prev) => ({ ...prev, contactNumber: e.target.value }))
              }
              required
            />
          </label>
          <label className={styles.formField}>
            <span>Email</span>
            <input
              type="email"
              value={supplierForm.email}
              onChange={(e) => setSupplierForm((prev) => ({ ...prev, email: e.target.value }))}
              required
            />
          </label>
          <label className={styles.formField}>
            <span>Address</span>
            <input
              type="text"
              value={supplierForm.address}
              onChange={(e) =>
                setSupplierForm((prev) => ({ ...prev, address: e.target.value }))
              }
              required
            />
          </label>
          <label className={styles.formField}>
            <span>City</span>
            <input
              type="text"
              value={supplierForm.city}
              onChange={(e) => setSupplierForm((prev) => ({ ...prev, city: e.target.value }))}
              required
            />
          </label>
          <label className={styles.formField}>
            <span>Country</span>
            <input
              type="text"
              value={supplierForm.country}
              onChange={(e) =>
                setSupplierForm((prev) => ({ ...prev, country: e.target.value }))
              }
              required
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
          <button className={styles.secondaryAction} type="button" onClick={resetSupplierForm}>
            Reset
          </button>
          <Link href="/home?view=supplier" className={styles.ghostAction}>
            Cancel
          </Link>
        </div>
      </form>
    </HomeShell>
  );
}
