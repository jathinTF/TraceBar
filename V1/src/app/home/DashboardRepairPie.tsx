"use client";

import styles from "./page.module.css";

type Props = {
  pending: number;
  completed: number;
};

function polar(cx: number, cy: number, r: number, angle: number) {
  return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
}

function sectorPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const p0 = polar(cx, cy, r, a0);
  const p1 = polar(cx, cy, r, a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y} Z`;
}

export function DashboardRepairPie({ pending, completed }: Props) {
  const cx = 100;
  const cy = 100;
  const r = 82;
  const total = pending + completed;

  if (total === 0) {
    return <div className={styles.dashboardPieEmpty}>No repair records yet.</div>;
  }

  const start = -Math.PI / 2;
  const pendingSweep = (pending / total) * 2 * Math.PI;
  const a1 = start + pendingSweep;
  const end = start + 2 * Math.PI;

  if (pending === 0) {
    return (
      <svg viewBox="0 0 200 200" width={200} height={200} role="img" aria-label="Repairs: all completed">
        <circle cx={cx} cy={cy} r={r} fill="#10b981" />
      </svg>
    );
  }
  if (completed === 0) {
    return (
      <svg viewBox="0 0 200 200" width={200} height={200} role="img" aria-label="Repairs: all pending">
        <circle cx={cx} cy={cy} r={r} fill="#6366f1" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 200 200" width={200} height={200} role="img" aria-label="Repair status distribution">
      <title>
        {pending} pending, {completed} completed
      </title>
      <path d={sectorPath(cx, cy, r, start, a1)} fill="#6366f1" />
      <path d={sectorPath(cx, cy, r, a1, end)} fill="#10b981" />
    </svg>
  );
}
