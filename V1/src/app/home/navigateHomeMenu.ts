import { startTransition } from "react";

type HomeRouter = {
  push: (href: string) => void;
  replace: (href: string) => void;
};

export const USER_ADMIN_ROUTES: Record<string, string> = {
  Users: "/home/user-admin/users",
  "Add user": "/home/user-admin/register",
  "Modify User": "/home/user-admin/modify-user",
};

export const APPROVAL_ROUTES: Record<string, string> = {
  "Gate Pass Approval": "/home/approval/gate-pass",
};

const REPORT_ROUTES: Record<string, string> = {
  "Stock Statements": "/home/reports/stock-statement",
  "Item Search": "/home/reports/item-search",
};

const TRANSACTION_VIEWS: Record<string, string> = {
  Supplier: "supplier",
  Receipt: "receipt",
  Issue: "issue",
  Repair: "repair",
  "Repair-Receipt": "repair-receipt",
  "Gate Pass": "gate-pass",
};

/** Reports submenu labels → `?view=` slug */
export const REPORT_VIEWS: Record<string, string> = {
  "Under Repair": "report-under-repair",
  "Stock Statements": "report-stock-statements",
  "Stock Receipts": "report-stock-receipts",
  "Stock Issues": "report-stock-issues",
  "Gate Pass Report": "report-gate-pass",
  "Item Search": "report-item-search",
};

export const REPORT_MENU_BY_VIEW_SLUG: Record<string, string> = Object.fromEntries(
  Object.entries(REPORT_VIEWS).map(([label, slug]) => [slug, label]),
);

/** Use after saving a transaction form — pairs with list `Link href="/home?view=…"`. */
export function pushHomeTransactionView(router: HomeRouter, viewSlug: string) {
  startTransition(() => {
    router.push(`/home?view=${encodeURIComponent(viewSlug)}`);
  });
}

export function navigateHomeMenu(router: HomeRouter, label: string) {
  startTransition(() => {
    if (label === "Dashboard") {
      router.replace("/home");
      return;
    }

    const userPath = USER_ADMIN_ROUTES[label];
    if (userPath) {
      router.push(userPath);
      return;
    }

    const approvalPath = APPROVAL_ROUTES[label];
    if (approvalPath) {
      router.push(approvalPath);
      return;
    }

    const reportPath = REPORT_ROUTES[label];
    if (reportPath) {
      router.push(reportPath);
      return;
    }

    const view = TRANSACTION_VIEWS[label];
    if (view) {
      router.replace(`/home?view=${view}`);
      return;
    }

    const reportSlug = REPORT_VIEWS[label];
    if (reportSlug) {
      router.replace(`/home?view=${reportSlug}`);
      return;
    }

    if (label === "Product") {
      router.push("/home/masters/product");
      return;
    }

    if (label === "Project") {
      router.push("/home/masters/project");
      return;
    }

    router.replace("/home");
  });
}
