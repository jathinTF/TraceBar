"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu } from "../../navigateHomeMenu";
import homeStyles from "../../page.module.css";
import ph from "./product-hierarchy.module.css";
import { buildSubsystemFormData, uploadNewAttachments } from "./buildMasterFormData";
import { urlsForSubmit } from "./UrlsField";
import { emptySubsystemForm, SubsystemFields, type SubsystemFormValues } from "./SubsystemFields";

export type HierarchyKind = "product" | "node";

export type HierarchyNode = {
  kind: HierarchyKind;
  id: string;
  productId: string;
  parentId?: string;
  depth: number;
  label: string;
  subtitle: string | null;
  badge: string | null;
  record: Record<string, unknown>;
  children: HierarchyNode[];
};

function kindClass(kind: HierarchyKind): string {
  return kind === "product" ? ph.kindProduct : ph.kindNode;
}

function detailSnippet(node: HierarchyNode): string {
  const r = node.record;
  const code = typeof r.itemCode === "string" && r.itemCode ? r.itemCode : null;
  let rest = "—";
  if (node.kind === "product") {
    rest = [r.nsn as string | undefined, r.program as string | undefined].filter(Boolean).join(" · ") || "—";
  } else {
    rest = (r.notes as string | undefined)?.trim() || "—";
  }
  return code ? `${code} · ${rest}` : rest;
}

type MenuAnchor = { top: number; right: number; bottom: number; left: number };

export default function ProductHierarchyClient() {
  const router = useRouter();
  const [tree, setTree] = useState<HierarchyNode[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ row: HierarchyNode; anchor: MenuAnchor } | null>(null);
  const menuRef = useRef<HTMLUListElement | null>(null);

  const [nodeOpen, setNodeOpen] = useState(false);
  const [nodeMode, setNodeMode] = useState<"create" | "edit">("create");
  const [nodeProductId, setNodeProductId] = useState<string | null>(null);
  const [nodeParentId, setNodeParentId] = useState<string | null>(null);
  const [nodeEditId, setNodeEditId] = useState<string | null>(null);
  const [nodeForm, setNodeForm] = useState<SubsystemFormValues>(emptySubsystemForm);
  const [nodeErr, setNodeErr] = useState<string | null>(null);
  const [nodeBusy, setNodeBusy] = useState(false);
  const [nodeLoading, setNodeLoading] = useState(false);

  const loadTree = useCallback(async () => {
    setLoadError(null);
    setBanner(null);
    try {
      const res = await fetch("/api/product-hierarchy");
      const data = (await res.json()) as { message?: string; tree?: HierarchyNode[] };
      if (!res.ok) {
        setLoadError(data.message ?? "Could not load products.");
        setTree([]);
        return;
      }
      setTree(data.tree ?? []);
      if (res.status === 503 && data.message) {
        setBanner(data.message);
      }
    } catch {
      setLoadError("Could not load products.");
      setTree([]);
    }
  }, []);

  useEffect(() => {
    void loadTree();
  }, [loadTree]);

  useEffect(() => {
    if (!menu) {
      return;
    }
    const onDown = (e: MouseEvent) => {
      const t = e.target;
      if (!(t instanceof Node)) {
        return;
      }
      if (menuRef.current?.contains(t)) {
        return;
      }
      const trigger = (t as HTMLElement).closest?.("[data-product-row-menu-trigger]");
      if (trigger instanceof HTMLElement && trigger.dataset.rowId === menu.row.id) {
        return;
      }
      setMenu(null);
    };
    const onScroll = () => setMenu(null);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [menu]);

  const onMenu = useCallback(
    (label: string) => {
      navigateHomeMenu(router, label);
    },
    [router],
  );

  const openNodeCreate = (productId: string, parentNodeId: string | null) => {
    setNodeMode("create");
    setNodeProductId(productId);
    setNodeParentId(parentNodeId);
    setNodeEditId(null);
    setNodeForm(emptySubsystemForm);
    setNodeErr(null);
    setNodeOpen(true);
  };

  const openNodeEdit = async (id: string) => {
    setNodeMode("edit");
    setNodeEditId(id);
    setNodeProductId(null);
    setNodeParentId(null);
    setNodeForm(emptySubsystemForm);
    setNodeErr(null);
    setNodeOpen(true);
    setNodeLoading(true);
    try {
      const res = await fetch(`/api/product-nodes/${encodeURIComponent(id)}`);
      const data = (await res.json()) as {
        message?: string;
        name?: string;
        code?: string;
        partNumber?: string;
        description?: string;
        urls?: string[];
      };
      if (!res.ok) {
        setNodeErr(data.message ?? "Could not load subsystem.");
        return;
      }
      const urls = Array.isArray(data.urls) && data.urls.length > 0 ? data.urls : [""];
      setNodeForm({
        name: String(data.name ?? ""),
        code: String(data.code ?? ""),
        partNumber: String(data.partNumber ?? ""),
        description: String(data.description ?? ""),
        urls,
        attachments: null,
      });
    } catch {
      setNodeErr("Could not load subsystem.");
    } finally {
      setNodeLoading(false);
    }
  };

  const submitNode = async () => {
    setNodeErr(null);
    setNodeBusy(true);
    try {
      if (nodeMode === "create") {
        if (!nodeProductId) {
          return;
        }
        const res = await fetch(
          "/api/product-nodes",
          {
            method: "POST",
            body: buildSubsystemFormData({
              productId: nodeProductId,
              parentNodeId: nodeParentId,
              code: nodeForm.code,
              name: nodeForm.name,
              partNumber: nodeForm.partNumber,
              description: nodeForm.description,
              urls: nodeForm.urls,
              attachments: nodeForm.attachments,
            }),
          },
        );
        const data = (await res.json()) as { message?: string };
        if (!res.ok) {
          setNodeErr(data.message ?? "Save failed.");
          return;
        }
      } else if (nodeEditId) {
        const res = await fetch(`/api/product-nodes/${nodeEditId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: nodeForm.code,
            name: nodeForm.name,
            partNumber: nodeForm.partNumber,
            notes: nodeForm.description,
            urls: urlsForSubmit(nodeForm.urls),
          }),
        });
        const data = (await res.json()) as { message?: string };
        if (!res.ok) {
          setNodeErr(data.message ?? "Update failed.");
          return;
        }
        const attachErr = await uploadNewAttachments(
          `/api/product-nodes/${nodeEditId}/attachments`,
          nodeForm.attachments,
        );
        if (attachErr) {
          setNodeErr(attachErr);
          return;
        }
      }
      setNodeOpen(false);
      await loadTree();
    } finally {
      setNodeBusy(false);
    }
  };

  const deleteNode = async (node: HierarchyNode) => {
    const childNote =
      node.children.length > 0 ? " and all nested children under it" : "";
    const msg =
      node.kind === "product"
        ? `Delete product “${node.label}” and its entire tree${childNote}?`
        : `Delete “${node.label}”${childNote}?`;
    if (!window.confirm(msg)) {
      return;
    }
    const path =
      node.kind === "product" ? `/api/products/${node.id}` : `/api/product-nodes/${node.id}`;
    const res = await fetch(path, { method: "DELETE" });
    const data = (await res.json()) as { message?: string };
    if (!res.ok) {
      window.alert(data.message ?? "Delete failed.");
      return;
    }
    setMenu(null);
    await loadTree();
  };

  const traceKindFor = (kind: HierarchyKind) => (kind === "product" ? "product" : "node");

  const renderHierarchyBranch = (node: HierarchyNode, isRoot = false): React.ReactNode => {
    const menuOpen = menu?.row.id === node.id;

    const actionMenuBtn = (
      <div className={ph.rowMenuWrap}>
        <button
          type="button"
          className={ph.rowMenuTrigger}
          data-product-row-menu-trigger
          data-row-id={node.id}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label={`Actions for ${node.label}`}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (menu?.row.id === node.id) {
              setMenu(null);
              return;
            }
            const r = e.currentTarget.getBoundingClientRect();
            setMenu({
              row: node,
              anchor: { top: r.top, right: r.right, bottom: r.bottom, left: r.left },
            });
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <circle cx="12" cy="5" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="12" cy="19" r="2" />
          </svg>
        </button>
      </div>
    );

    const titleBlock = (
      <div className={ph.treeSummaryMain}>
        <div className={ph.treeSummaryTitles}>
          <span className={ph.cellPrimary}>{node.label}</span>
          {node.badge ? <span className={ph.cellMuted}>{node.badge}</span> : null}
          <span className={ph.cellPrimary} style={{ fontSize: "0.8125rem", fontWeight: 500 }}>
            {node.subtitle ?? "—"}
          </span>
        </div>
        <span className={ph.treeSummaryMeta}>{detailSnippet(node)}</span>
      </div>
    );

    return (
      <li
        key={node.id}
        className={`${ph.treeItem} ${isRoot ? ph.treeItemRoot : ""}`}
      >
        <details className={ph.treeDetails}>
          <summary className={ph.treeRow}>
            <span className={ph.treeChevron} aria-hidden>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </span>
            <span className={`${ph.kindBadge} ${kindClass(node.kind)}`}>
              {node.kind === "product" ? "product" : `L${node.depth}`}
            </span>
            {titleBlock}
            {actionMenuBtn}
          </summary>
          <div className={ph.treeBranchBody}>
            {node.children.length === 0 ? (
              <p className={ph.treeEmpty}>No child nodes yet. Use the ⋮ menu to add a child.</p>
            ) : (
              <ul className={ph.treeBranch}>
                {node.children.map((child) => renderHierarchyBranch(child, false))}
              </ul>
            )}
          </div>
        </details>
      </li>
    );
  };

  const menuRow = menu?.row;

  return (
    <HomeShell selectedMenu="Product" onSelectMenu={onMenu}>
      <header className={homeStyles.pageIntro}>
        <span className={homeStyles.kicker}>Masters</span>
        <h2 className={homeStyles.pageTitle}>Product hierarchy</h2>
        <p className={homeStyles.pageLead}>
          End-item products with unlimited nested child levels. Add children at any depth in the tree.
        </p>
      </header>

      <div className={ph.toolbar}>
        <div className={ph.toolbarText}>
          <h3 className={ph.toolbarTitle}>Product list</h3>
          <p className={ph.toolbarLead}>
            Expand any row to view children. Use the ⋮ menu to view, add subsystems, receipts, edit, or delete.
          </p>
        </div>
        <Link className={ph.addButton} href="/home/masters/product/add">
          Add product
        </Link>
      </div>

      {banner ? <p className={ph.banner}>{banner}</p> : null}
      {loadError ? <p className={ph.formError}>{loadError}</p> : null}

      <div className={ph.tableWrap}>
        <div className={ph.tableInner}>
          {tree.length === 0 && !loadError ? (
            <div className={ph.emptyState}>
              No products yet. Use <strong>Add product</strong> to create an end item.
            </div>
          ) : (
            <div className={ph.treeRoot}>
              <ul className={ph.treeList}>
                {tree.map((node) => renderHierarchyBranch(node, true))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {menuRow && typeof document !== "undefined"
        ? createPortal(
            <ul
              ref={menuRef}
              className={ph.rowMenuPortal}
              role="menu"
              style={{
                top: menu!.anchor.bottom + 4,
                left: menu!.anchor.right,
                transform: "translateX(-100%)",
              }}
            >
              <li>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(null);
                    openNodeCreate(
                      menuRow.productId,
                      menuRow.kind === "node" ? menuRow.id : null,
                    );
                  }}
                >
                  Add subsystem
                </button>
              </li>
              <li>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(null);
                    if (menuRow.kind === "product") {
                      router.push(`/home/masters/product/${menuRow.id}/view`);
                    } else {
                      router.push(`/home/masters/product/node/${menuRow.id}/view`);
                    }
                  }}
                >
                  View
                </button>
              </li>
              <li>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(null);
                    router.push(
                      `/home/receipt/add?traceKind=${traceKindFor(menuRow.kind)}&traceId=${encodeURIComponent(menuRow.id)}`,
                    );
                  }}
                >
                  Add receipt
                </button>
              </li>
              <li>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(null);
                    if (menuRow.kind === "product") {
                      router.push(`/home/masters/product/${menuRow.id}/edit`);
                    } else {
                      void openNodeEdit(menuRow.id);
                    }
                  }}
                >
                  Edit
                </button>
              </li>
              <li>
                <button
                  type="button"
                  role="menuitem"
                  className={ph.danger}
                  onClick={() => {
                    setMenu(null);
                    void deleteNode(menuRow);
                  }}
                >
                  Delete
                </button>
              </li>
            </ul>,
            document.body,
          )
        : null}

      {nodeOpen ? (
        <div
          className={ph.modalBackdrop}
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setNodeOpen(false)}
        >
          <div className={ph.modalPanel} role="dialog" aria-modal="true" aria-labelledby="node-modal-title">
            <h3 id="node-modal-title" className={ph.modalTitle}>
              {nodeMode === "create" ? "Add subsystem" : "Edit subsystem"}
            </h3>
            {nodeErr ? <p className={ph.formError}>{nodeErr}</p> : null}
            {nodeLoading ? (
              <p className={ph.cellMuted}>Loading subsystem…</p>
            ) : (
              <SubsystemFields values={nodeForm} onChange={setNodeForm} />
            )}
            <div className={ph.modalActions}>
              <button type="button" className={ph.btnGhost} onClick={() => setNodeOpen(false)}>
                Cancel
              </button>
              <button type="button" className={ph.btnPrimary} disabled={nodeBusy || nodeLoading} onClick={() => void submitNode()}>
                {nodeBusy ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </HomeShell>
  );
}
