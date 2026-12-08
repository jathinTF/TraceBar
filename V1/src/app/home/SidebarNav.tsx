"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./page.module.css";

const TRANSACTION_ITEMS = ["Supplier", "Receipt", "Issue", "Repair", "Repair-Receipt", "Gate Pass"] as const;

const REPORT_ITEMS = [
  "Under Repair",
  "Stock Statements",
  "Stock Receipts",
  "Stock Issues",
  "Gate Pass Report",
  "Item Search",
] as const;

const USER_MANAGE_ITEMS = ["Add user", "Modify User"] as const;
const USER_MANAGE_ITEMS_WITH_DIRECTORY = ["Users", ...USER_MANAGE_ITEMS] as const;

type NavEntry = { label: string } | { label: string; children: readonly string[] };

function openSectionForSelection(selectedItem: string, menu: NavEntry[]): string | null {
  for (const item of menu) {
    if ("children" in item && item.children.includes(selectedItem)) {
      return item.label;
    }
  }
  return null;
}

type SidebarNavProps = {
  selectedItem: string;
  onSelect: (label: string) => void;
  showApprovalMenu?: boolean;
  /** Full user directory. Administrators (Manager accounts) only. */
  showUserDirectory?: boolean;
};

export function SidebarNav({
  selectedItem,
  onSelect,
  showApprovalMenu = false,
  showUserDirectory = false,
}: SidebarNavProps) {
  const sideMenu = useMemo((): NavEntry[] => {
    const items: NavEntry[] = [
      { label: "Dashboard" },
      { label: "Masters", children: ["Product", "Project"] },
      { label: "Transactions", children: TRANSACTION_ITEMS },
    ];
    if (showApprovalMenu) {
      items.push({ label: "Approval", children: ["Gate Pass Approval"] });
    }
    items.push(
      { label: "Reports", children: REPORT_ITEMS },
      {
        label: "User Manage",
        children: showUserDirectory ? USER_MANAGE_ITEMS_WITH_DIRECTORY : USER_MANAGE_ITEMS,
      },
    );
    return items;
  }, [showApprovalMenu, showUserDirectory]);

  const [openLabel, setOpenLabel] = useState<string | null>(() => openSectionForSelection(selectedItem, sideMenu));

  useEffect(() => {
    const section = openSectionForSelection(selectedItem, sideMenu);
    if (section) {
      setOpenLabel(section);
    }
  }, [selectedItem, sideMenu]);

  const toggle = useCallback((label: string) => {
    setOpenLabel((prev) => (prev === label ? null : label));
  }, []);

  return (
    <nav className={styles.nav} aria-label="Application menu">
      <p className={styles.navSectionLabel}>Navigation</p>
      {sideMenu.map((item) => {
        if (!("children" in item)) {
          return (
            <div key={item.label} className={styles.navGroup}>
              <button
                className={`${styles.navItem} ${selectedItem === item.label ? styles.navItemActive : ""}`}
                type="button"
                onClick={() => onSelect(item.label)}
              >
                {item.label}
              </button>
            </div>
          );
        }

        const isOpen = openLabel === item.label;
        const subId = `nav-sub-${item.label.replace(/\s+/g, "-").toLowerCase()}`;

        return (
          <div key={item.label} className={styles.navGroup}>
            <button
              type="button"
              className={`${styles.navItem} ${styles.navItemToggle} ${isOpen ? styles.navItemToggleOpen : ""}`}
              aria-expanded={isOpen}
              aria-controls={subId}
              onClick={() => toggle(item.label)}
            >
              <span className={styles.navItemLabel}>{item.label}</span>
              <span className={styles.navChevron} aria-hidden>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </span>
            </button>
            {isOpen ? (
              <div className={styles.navSubGroup} id={subId} role="group" aria-label={item.label}>
                {item.children.map((child) => (
                  <button
                    key={child}
                    className={`${styles.navSubItem} ${selectedItem === child ? styles.navSubItemActive : ""}`}
                    type="button"
                    onClick={() => onSelect(child)}
                  >
                    {child}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}
