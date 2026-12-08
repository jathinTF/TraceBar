"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { HomeShell } from "../../../../../HomeShell";
import { navigateHomeMenu } from "../../../../../navigateHomeMenu";
import detail from "../../../../../transaction-detail.module.css";
import { MasterAttachmentsList, UrlLinks } from "../../../MasterViewExtras";

type SubsystemRow = {
  id: string;
  code: string;
  name: string;
  partNumber: string;
  urls?: string[];
  description: string;
  itemCode: string | null;
  attachments?: { id: string; originalFilename: string }[];
};

function val(v: string | null | undefined) {
  return v && String(v).trim() !== "" ? v : "—";
}

export default function SubsystemViewPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === "string" ? params.id : "";
  const [row, setRow] = useState<SubsystemRow | null>(null);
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
        const res = await fetch(`/api/product-nodes/${encodeURIComponent(id)}`);
        const data = (await res.json()) as SubsystemRow & { message?: string };
        if (!res.ok) {
          throw new Error(data.message ?? "Not found");
        }
        if (!cancelled) {
          setRow(data);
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

  const attachments =
    row?.attachments?.map((a) => ({
      id: a.id,
      originalFilename: a.originalFilename,
    })) ?? [];

  return (
    <HomeShell selectedMenu="Product" onSelectMenu={onMenu}>
      <div className={detail.page}>
        <div className={detail.toolbar}>
          <div className={detail.toolbarLeft}>
            <Link href="/home/masters/product" className={detail.backLink}>
              ← Back to products
            </Link>
            <h1 className={detail.title}>Subsystem</h1>
            <p className={detail.subtitle}>Subsystem details</p>
          </div>
          <div className={detail.toolbarRight}>
            {row ? (
              <Link href={`/home/masters/product/node/${id}/edit`} className={detail.primaryBtn}>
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
            <>
              <dl className={detail.grid}>
                <div className={detail.field}>
                  <dt>TraceBar item code</dt>
                  <dd>{val(row.itemCode ?? undefined)}</dd>
                </div>
                <div className={detail.field}>
                  <dt>Subsystem name</dt>
                  <dd>{val(row.name)}</dd>
                </div>
                <div className={detail.field}>
                  <dt>Code</dt>
                  <dd>{val(row.code)}</dd>
                </div>
                <div className={detail.field}>
                  <dt>Part number</dt>
                  <dd>{val(row.partNumber)}</dd>
                </div>
                <div className={detail.field}>
                  <dt>URLs</dt>
                  <dd>
                    <UrlLinks urls={row.urls ?? []} />
                  </dd>
                </div>
                <div className={detail.field}>
                  <dt>Description</dt>
                  <dd>{val(row.description)}</dd>
                </div>
              </dl>
              <div className={detail.attachmentSection}>
                <h2 className={detail.sectionTitle}>Attachments</h2>
                <MasterAttachmentsList
                  attachments={attachments}
                  downloadHref={(attachmentId) =>
                    `/api/product-nodes/${encodeURIComponent(id)}/attachments/${attachmentId}`
                  }
                />
              </div>
            </>
          ) : null}
        </div>
      </div>
    </HomeShell>
  );
}
