"use client";

import rep from "./report-table.module.css";

export function ReportPlaceholder({ title }: { title: string }) {
  return (
    <section className={rep.reportSection}>
      <h2 className={rep.reportTitle}>{title}</h2>
      <p style={{ margin: 0, color: "#64748b", fontSize: "0.95rem" }}>
        This report opens from the sidebar (full page).
      </p>
    </section>
  );
}
