"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { HomeShell } from "../../../HomeShell";
import { navigateHomeMenu } from "../../../navigateHomeMenu";
import detail from "../../../transaction-detail.module.css";

type Row = {
  id: string;
  name: string;
  contact_person: string | null;
  contact_number: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
};

function val(v: string | null | undefined) {
  return v && String(v).trim() !== "" ? v : "—";
}

export default function SupplierViewPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const [row, setRow] = useState<Row | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
      setErr(null);
      try {
        const res = await fetch(`/api/suppliers/${id}`);
        const data = (await res.json()) as Row & { message?: string };
        if (!res.ok) {
          throw new Error(data.message ?? "Not found");
        }
        if (!cancelled) {
          setRow(data as Row);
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

  return (
    <HomeShell selectedMenu="Supplier" onSelectMenu={onMenu}>
      <div className={detail.page}>
        <div className={detail.toolbar}>
          <div className={detail.toolbarLeft}>
            <Link href="/home?view=supplier" className={detail.backLink}>
              ← Back to suppliers
            </Link>
            <h1 className={detail.title}>Supplier</h1>
            <p className={detail.subtitle}>Supplier details</p>
          </div>
          <div className={detail.toolbarRight}>
            {row ? (
              <Link href={`/home/supplier/${id}/edit`} className={detail.primaryBtn}>
                Edit
              </Link>
            ) : null}
          </div>
        </div>

        <div className={`${detail.card} ${detail.cardAccent}`}>
          {loading ? (
            <p className={detail.loadingState}>Loading…</p>
          ) : err ? (
            <p className={detail.formError}>{err}</p>
          ) : row ? (
            <dl className={detail.grid}>
              <div className={detail.field}>
                <dt>Name</dt>
                <dd>{val(row.name)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Contact person</dt>
                <dd>{val(row.contact_person)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Contact number</dt>
                <dd>{val(row.contact_number)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Email</dt>
                <dd>{val(row.email)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Address</dt>
                <dd>{val(row.address)}</dd>
              </div>
              <div className={detail.field}>
                <dt>City</dt>
                <dd>{val(row.city)}</dd>
              </div>
              <div className={detail.field}>
                <dt>Country</dt>
                <dd>{val(row.country)}</dd>
              </div>
            </dl>
          ) : null}
        </div>
      </div>
    </HomeShell>
  );
}
