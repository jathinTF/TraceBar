"use client";

import type { UserListItem } from "@/lib/user-list-item";
import { isManagerUserType } from "@/lib/user-type";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu } from "../../navigateHomeMenu";
import homeStyles from "../../page.module.css";

function formatCreated(value: string | undefined): string {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function roleLabel(userType: string): string {
  return isManagerUserType(userType) ? "Admin" : "Employee";
}

export default function UserDirectoryPage() {
  const router = useRouter();
  const [access, setAccess] = useState<"pending" | "ok" | "denied">("pending");
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");

  const handleSelectMenu = useCallback(
    (label: string) => {
      navigateHomeMenu(router, label);
    },
    [router],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const meRes = await fetch("/api/auth/me");
        if (meRes.status === 401) {
          router.replace("/login");
          return;
        }
        if (!meRes.ok) {
          if (!cancelled) {
            setAccess("denied");
            router.replace("/home");
          }
          return;
        }
        const me = (await meRes.json()) as { userType?: string };
        if (!isManagerUserType(String(me.userType ?? ""))) {
          if (!cancelled) {
            setAccess("denied");
            router.replace("/home");
          }
          return;
        }
        if (!cancelled) {
          setAccess("ok");
        }

        const res = await fetch("/api/users");
        const data = (await res.json()) as { users?: UserListItem[]; message?: string };
        if (cancelled) {
          return;
        }
        if (!res.ok) {
          setLoadError(data.message ?? "Could not load users.");
          setUsers([]);
          if (res.status === 401 || res.status === 403) {
            setAccess("denied");
            router.replace(res.status === 401 ? "/login" : "/home");
          }
          return;
        }
        setUsers(data.users ?? []);
      } catch {
        if (!cancelled) {
          setLoadError("Could not load users.");
          setUsers([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return users;
    }
    return users.filter((user) => {
      const haystack = [
        user.username,
        user.fullName,
        user.firstName,
        user.lastName,
        user.email,
        roleLabel(user.userType),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query, users]);

  return (
    <HomeShell selectedMenu="Users" onSelectMenu={handleSelectMenu}>
      {access !== "ok" ? (
        <p className={homeStyles.userAdminModifyHint} role="status">
          {access === "pending" ? "Checking access…" : "Administrators only."}
        </p>
      ) : (
        <div className={homeStyles.userDirectory}>
          <div>
            <span className={homeStyles.kicker}>User Manage</span>
            <h2 className={homeStyles.pageTitle}>Users</h2>
            <p className={homeStyles.userDirectoryLead}>
              Everyone registered in this workspace. This directory is visible to administrators only.
            </p>
          </div>

          {loadError ? (
            <p className={homeStyles.userAdminAlertError} role="alert">
              {loadError}
            </p>
          ) : null}

          <div className={homeStyles.tableListCard}>
            <div className={homeStyles.tableListToolbar}>
              <div className={homeStyles.tableListToolbarSearch}>
                <label htmlFor="user-directory-search">Search</label>
                <input
                  id="user-directory-search"
                  type="search"
                  className={homeStyles.tableSearchInput}
                  placeholder="Name, username, or email"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <span className={homeStyles.userDirectoryCount}>
                {filtered.length} {filtered.length === 1 ? "user" : "users"}
              </span>
            </div>
            <div className={homeStyles.tableWrap}>
              <table className={homeStyles.dataTable}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Username</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={6} className={homeStyles.tableEmptyCell}>
                        {loadError ? "Users could not be loaded." : query.trim() ? "No users match that search." : "No users yet."}
                      </td>
                    </tr>
                  ) : (
                    filtered.map((user) => {
                      const admin = isManagerUserType(user.userType);
                      const active = user.isActive !== false;
                      return (
                        <tr key={user.id}>
                          <td>
                            <strong style={{ fontWeight: 600 }}>{user.fullName}</strong>
                          </td>
                          <td>{user.username?.trim() || "—"}</td>
                          <td>{user.email}</td>
                          <td>
                            <span className={`${homeStyles.userPill} ${admin ? homeStyles.userPillAdmin : homeStyles.userPillEmployee}`}>
                              {roleLabel(user.userType)}
                            </span>
                          </td>
                          <td>
                            <span className={`${homeStyles.userPill} ${active ? homeStyles.userPillActive : homeStyles.userPillInactive}`}>
                              {active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td style={{ whiteSpace: "nowrap", color: "#64748b" }}>{formatCreated(user.createdAt)}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </HomeShell>
  );
}
