"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "./recordActions.module.css";

function IconView() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function IconEdit() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function IconTrash() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3 6h18" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

export type RecordActionButtonsProps = {
  viewHref: string;
  editHref: string;
  deleteUrl: string;
  recordTitle: string;
  onDeleted: () => void;
};

export function RecordActionButtons({
  viewHref,
  editHref,
  deleteUrl,
  recordTitle,
  onDeleted,
}: RecordActionButtonsProps) {
  const [busy, setBusy] = useState(false);

  async function handleDelete() {
    const ok = window.confirm(`Delete "${recordTitle}"? This cannot be undone.`);
    if (!ok) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(deleteUrl, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        window.alert(data.message ?? "Could not delete this record.");
        return;
      }
      onDeleted();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.wrap}>
      <Link href={viewHref} className={styles.linkAsBtn} aria-label="View" title="View">
        <IconView />
      </Link>
      <Link href={editHref} className={styles.linkAsBtn} aria-label="Edit" title="Edit">
        <IconEdit />
      </Link>
      <button
        type="button"
        className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
        aria-label="Delete"
        title="Delete"
        disabled={busy}
        onClick={handleDelete}
      >
        <IconTrash />
      </button>
    </div>
  );
}
