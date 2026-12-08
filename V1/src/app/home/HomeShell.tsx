"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { isManagerUserType } from "@/lib/user-type";
import styles from "./page.module.css";
import { SidebarNav } from "./SidebarNav";

type MeResponse = {
  id?: string;
  username: string | null;
  fullName: string;
  email: string;
  userType: string;
  employeePhotoUrl?: string | null;
};

function displayNameFromMe(me: MeResponse): string {
  const u = me.username?.trim();
  if (u) {
    return u;
  }
  const fn = me.fullName?.trim();
  if (fn) {
    return fn;
  }
  const local = me.email.split("@")[0]?.trim();
  return local || me.email;
}

function initialsFromMe(me: MeResponse): string {
  const u = me.username?.trim();
  if (u && u.length >= 2) {
    return u.slice(0, 2).toUpperCase();
  }
  if (u && u.length === 1) {
    return u.toUpperCase();
  }
  const parts = me.fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  if (parts.length === 1 && parts[0].length >= 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  const local = me.email.split("@")[0] ?? "";
  return local.slice(0, 2).toUpperCase() || "?";
}

function HeaderUserAvatarWithUrl({ url, me }: { url: string; me: MeResponse }) {
  const [imgFailed, setImgFailed] = useState(false);
  if (imgFailed) {
    return <span className={styles.userAvatarInitials}>{initialsFromMe(me)}</span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- data URLs from registration; avoids image remotePatterns
    <img
      src={url}
      alt=""
      className={styles.userAvatarImg}
      onError={() => setImgFailed(true)}
    />
  );
}

function HeaderUserAvatar({ me }: { me: MeResponse }) {
  const url = me.employeePhotoUrl?.trim() ?? "";
  if (!url) {
    return <span className={styles.userAvatarInitials}>{initialsFromMe(me)}</span>;
  }
  return <HeaderUserAvatarWithUrl key={url} url={url} me={me} />;
}

type HomeShellProps = {
  children: ReactNode;
  selectedMenu: string;
  onSelectMenu: (label: string) => void;
};

export function HomeShell({ children, selectedMenu, onSelectMenu }: HomeShellProps) {
  const router = useRouter();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [me, setMe] = useState<MeResponse | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/auth/me");
        if (response.status === 401) {
          let code: string | undefined;
          try {
            const body = (await response.json()) as { code?: string };
            code = body.code;
          } catch {
            /* ignore */
          }
          if (code === "APP_EXPIRED") {
            try {
              await fetch("/api/auth/logout", { method: "POST" });
            } catch {
              /* ignore */
            }
            router.replace("/login?expired=1");
            return;
          }
          router.replace("/login");
          return;
        }
        if (!response.ok) {
          return;
        }
        const data = (await response.json()) as MeResponse;
        if (!cancelled) {
          setMe(data);
        }
      } catch {
        /* keep header usable if /me fails */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (!userMenuOpen) {
      return;
    }
    const onDocMouseDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [userMenuOpen]);

  return (
    <main className={styles.appShell}>
      <aside className={styles.sidebar} aria-label="Primary navigation">
        <div className={styles.sidebarInner}>
          <div className={styles.brandBlock}>
            <div className={styles.brandLogo}>
              <Image src="/tracebar-logo.svg" alt="" width={40} height={40} priority />
            </div>
            <div className={styles.brandText}>
              <p className={styles.brandName}>TraceBar</p>
              <p className={styles.brandSub}>Inventory &amp; warehouse</p>
            </div>
          </div>

          <SidebarNav
            key={selectedMenu}
            selectedItem={selectedMenu}
            onSelect={onSelectMenu}
            showApprovalMenu={Boolean(me && isManagerUserType(me.userType))}
            showUserDirectory={Boolean(me && isManagerUserType(me.userType))}
          />

          <div className={styles.sidebarFooter}>
            <p className={styles.sidebarFooterLabel}>TraceBar Solutions</p>
            <p className={styles.sidebarFooterMeta}>Signed in workspace</p>
          </div>
        </div>
      </aside>

      <section className={styles.mainPane}>
        <header className={styles.topHeader}>
          <div className={styles.headerLeft}>
            <div className={styles.headerContext}>
              <span className={styles.headerEyebrow}>Console</span>
              <h1 className={styles.headerPageTitle}>{selectedMenu}</h1>
            </div>
          </div>
          <div className={styles.headerRight}>
            <label className={styles.searchField}>
              <span className={styles.searchIcon} aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
              </span>
              <input type="search" placeholder="Search inventory, documents, suppliers…" className={styles.searchInput} aria-label="Search" />
            </label>
            <div className={styles.headerActions}>
              <button className={styles.iconButtonPlain} type="button" aria-label="Notifications">
                <span className={styles.notifyWrap}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                  </svg>
                  <span className={styles.notifyBadge}>3</span>
                </span>
              </button>
              {me && isManagerUserType(me.userType) ? (
                <button
                  className={styles.iconButtonPlain}
                  type="button"
                  aria-label="Admin settings"
                  title="Application settings (access period, user limit)"
                  onClick={() => router.push("/home/user-admin/app-settings")}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              ) : null}
            </div>
            <div className={styles.headerUserWrap} ref={userMenuRef}>
              <button
                className={styles.userBlock}
                type="button"
                aria-label="User menu"
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                onClick={() => setUserMenuOpen((o) => !o)}
              >
                <span className={styles.userAvatar} aria-hidden="true">
                  {me ? (
                    <HeaderUserAvatar me={me} />
                  ) : (
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                    </svg>
                  )}
                </span>
                <span className={styles.userMeta}>
                  <span className={styles.userName}>{me ? displayNameFromMe(me) : "…"}</span>
                  {me && !isManagerUserType(me.userType) ? (
                    <span className={styles.roleBadge}>{me.userType.trim().toUpperCase()}</span>
                  ) : null}
                </span>
                <span className={`${styles.userMenuChevron} ${userMenuOpen ? styles.userMenuChevronOpen : ""}`} aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </span>
              </button>

              {userMenuOpen ? (
                <div className={styles.userDropdown} role="menu" aria-label="Account menu">
                  <div className={styles.userDropdownSection}>
                    <p className={styles.userDropdownHeading}>User</p>
                    <p className={styles.userDropdownEmail}>{me?.email ?? "—"}</p>
                  </div>
                  <div className={styles.userDropdownSection}>
                    <Link
                      href="/home/user-admin/modify-user"
                      className={styles.userDropdownItem}
                      role="menuitem"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      <span className={styles.userDropdownIcon} aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                        </svg>
                      </span>
                      User manage
                    </Link>
                  </div>
                  {me && isManagerUserType(me.userType) ? (
                    <div className={styles.userDropdownSection}>
                      <Link
                        href="/home/user-admin/app-settings"
                        className={styles.userDropdownItem}
                        role="menuitem"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <span className={styles.userDropdownIcon} aria-hidden="true">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        </span>
                        Admin settings
                      </Link>
                    </div>
                  ) : null}
                  <div className={styles.userDropdownSection}>
                    <button
                      type="button"
                      className={`${styles.userDropdownItem} ${styles.userDropdownItemDanger}`}
                      role="menuitem"
                      onClick={async () => {
                        setUserMenuOpen(false);
                        await fetch("/api/auth/logout", { method: "POST" });
                        router.push("/login");
                      }}
                    >
                      <span className={styles.userDropdownIcon} aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                          <polyline points="16 17 21 12 16 7" />
                          <line x1="21" x2="9" y1="12" y2="12" />
                        </svg>
                      </span>
                      Sign Out
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <div className={styles.mainContentOuter}>
          <section className={styles.mainContent}>{children}</section>
        </div>
      </section>
    </main>
  );
}
