"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu } from "../../navigateHomeMenu";
import homeStyles from "../../page.module.css";
import pj from "./project.module.css";

type ProjectRow = {
  id: string;
  project_code: string;
  name: string;
  description: string | null;
  status: string;
  created_at: string;
  receipt_count: number;
};

function statusClass(status: string): string {
  if (status === "on_hold") {
    return pj.statusHold;
  }
  if (status === "closed") {
    return pj.statusClosed;
  }
  return pj.statusActive;
}

function formatStatus(status: string): string {
  if (status === "on_hold") {
    return "On hold";
  }
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default function MastersProjectPage() {
  const router = useRouter();
  const [rows, setRows] = useState<ProjectRow[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const onMenu = useCallback(
    (label: string) => {
      navigateHomeMenu(router, label);
    },
    [router],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadError(null);
      setBanner(null);
      try {
        const res = await fetch("/api/projects");
        const data = (await res.json()) as { message?: string; projects?: ProjectRow[] };
        if (cancelled) {
          return;
        }
        if (!res.ok) {
          setLoadError(data.message ?? "Could not load projects.");
          setRows([]);
          if (res.status === 503 && data.message) {
            setBanner(data.message);
          }
          return;
        }
        setRows(data.projects ?? []);
      } catch {
        if (!cancelled) {
          setLoadError("Could not load projects.");
          setRows([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <HomeShell selectedMenu="Project" onSelectMenu={onMenu}>
      <div className={pj.toolbar}>
        <div>
          <span className={homeStyles.kicker}>Masters</span>
          <h2 className={homeStyles.pageTitle}>Projects</h2>
          <p className={pj.toolbarLead}>Group receipts under a project for traceability and reporting.</p>
        </div>
        <Link href="/home/masters/project/add" className={pj.addButton}>
          Add project
        </Link>
      </div>

      {banner && !loadError ? <p className={pj.banner}>{banner}</p> : null}
      {loadError ? <p className={pj.formError}>{loadError}</p> : null}

      <div className={pj.tableWrap}>
        <div className={pj.tableInner}>
          <table className={pj.table}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Status</th>
                <th>Receipts</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && !loadError ? (
                <tr>
                  <td colSpan={5} style={{ color: "#64748b" }}>
                    No projects yet. Create one to link receipts.
                  </td>
                </tr>
              ) : null}
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className={pj.mono}>{r.project_code}</td>
                  <td>
                    <strong style={{ fontWeight: 600 }}>{r.name}</strong>
                    {r.description ? (
                      <div style={{ fontSize: "0.75rem", color: "#64748b", marginTop: 4 }}>{r.description}</div>
                    ) : null}
                  </td>
                  <td>
                    <span className={`${pj.statusPill} ${statusClass(r.status)}`}>{formatStatus(r.status)}</span>
                  </td>
                  <td>{r.receipt_count}</td>
                  <td style={{ whiteSpace: "nowrap", fontSize: "0.8125rem", color: "#64748b" }}>{r.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </HomeShell>
  );
}
