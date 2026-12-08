"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { HomeShell } from "../../../HomeShell";
import { navigateHomeMenu } from "../../../navigateHomeMenu";
import detail from "../../../transaction-detail.module.css";

export default function SupplierEditPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const [name, setName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const onMenu = useCallback(
    (label: string) => navigateHomeMenu(router, label),
    [router],
  );

  useEffect(() => {
    if (!id) {
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/suppliers/${id}`);
        const data = (await res.json()) as Record<string, string | null>;
        if (!res.ok) {
          throw new Error((data as { message?: string }).message ?? "Not found");
        }
        if (!cancelled) {
          setName(data.name ?? "");
          setContactPerson(data.contact_person ?? "");
          setContactNumber(data.contact_number ?? "");
          setEmail(data.email ?? "");
          setAddress(data.address ?? "");
          setCity(data.city ?? "");
          setCountry(data.country ?? "");
        }
      } catch (e) {
        if (!cancelled) {
          setErr(e instanceof Error ? e.message : "Error");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/suppliers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          contactPerson,
          contactNumber,
          email,
          address,
          city,
          country,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        setErr(data.message ?? "Save failed");
        return;
      }
      router.push(`/home/supplier/${id}/view`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <HomeShell selectedMenu="Supplier" onSelectMenu={onMenu}>
      <div className={detail.page}>
        <div className={detail.toolbar}>
          <div className={detail.toolbarLeft}>
            <Link href={`/home/supplier/${id}/view`} className={detail.backLink}>
              ← Back to view
            </Link>
            <h1 className={detail.title}>Edit supplier</h1>
            <p className={detail.subtitle}>Edit and save</p>
          </div>
        </div>

        <div className={`${detail.card} ${detail.cardAccent}`}>
          {loading ? (
            <p className={detail.loadingState}>Loading…</p>
          ) : (
            <form id="supplier-edit" onSubmit={onSubmit}>
              <div className={detail.formGrid}>
                <label className={detail.formField}>
                  <span>Supplier name</span>
                  <input value={name} onChange={(e) => setName(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Contact person</span>
                  <input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Contact number</span>
                  <input value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Email</span>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Address</span>
                  <input value={address} onChange={(e) => setAddress(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>City</span>
                  <input value={city} onChange={(e) => setCity(e.target.value)} required />
                </label>
                <label className={detail.formField}>
                  <span>Country</span>
                  <input value={country} onChange={(e) => setCountry(e.target.value)} required />
                </label>
              </div>
              {err ? (
                <p className={detail.formError} role="alert">
                  {err}
                </p>
              ) : null}
              <div className={detail.toolbar} style={{ marginTop: 20, marginBottom: 0 }}>
                <div />
                <div className={detail.toolbarRight}>
                  <Link href={`/home/supplier/${id}/view`} className={detail.secondaryBtn}>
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
