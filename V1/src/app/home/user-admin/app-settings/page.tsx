"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { validateAccessDateRange } from "@/lib/app-access-dates";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu } from "../../navigateHomeMenu";
import homeStyles from "../../page.module.css";

type SettingsPayload = {
  maxUsers: number | null;
  accessStartDate: string | null;
  accessEndDate: string | null;
  currentUserCount: number;
};

export default function AppSettingsPage() {
  const router = useRouter();
  const [loadError, setLoadError] = useState("");
  const [maxUsersInput, setMaxUsersInput] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [userCount, setUserCount] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleSelectMenu = useCallback(
    (label: string) => {
      navigateHomeMenu(router, label);
    },
    [router],
  );

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const res = await fetch("/api/app-settings");
      const data = (await res.json()) as SettingsPayload & { message?: string };
      if (!res.ok) {
        setLoadError(data.message ?? "Could not load settings.");
        return;
      }
      setMaxUsersInput(data.maxUsers != null ? String(data.maxUsers) : "");
      setStartDate(data.accessStartDate ?? "");
      setEndDate(data.accessEndDate ?? "");
      setUserCount(data.currentUserCount);
    } catch {
      setLoadError("Could not load settings.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function handleClearFields() {
    setMaxUsersInput("");
    setStartDate("");
    setEndDate("");
    setErrorMessage("");
    setSuccessMessage("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const trimmedMax = maxUsersInput.trim();
    const maxUsers =
      trimmedMax === "" ? null : Number(trimmedMax);
    if (maxUsers !== null && (!Number.isFinite(maxUsers) || maxUsers < 1)) {
      setErrorMessage("Max users must be a positive integer, or leave blank for no limit.");
      return;
    }

    const s = startDate.trim();
    const e = endDate.trim();
    const rangeError = validateAccessDateRange(s === "" ? null : s, e === "" ? null : e);
    if (rangeError) {
      setErrorMessage(rangeError);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/app-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maxUsers,
          accessStartDate: s === "" ? null : s,
          accessEndDate: e === "" ? null : e,
        }),
      });
      const data = (await res.json()) as SettingsPayload & { message?: string };
      if (!res.ok) {
        setErrorMessage(data.message ?? "Save failed.");
        return;
      }
      setMaxUsersInput(data.maxUsers != null ? String(data.maxUsers) : "");
      setStartDate(data.accessStartDate ?? "");
      setEndDate(data.accessEndDate ?? "");
      setUserCount(data.currentUserCount);
      setSuccessMessage("Settings saved.");
    } catch {
      setErrorMessage("Unable to save. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <HomeShell selectedMenu="Admin settings" onSelectMenu={handleSelectMenu}>
      <div className={homeStyles.userAdminRegisterWrap}>
        <section className={homeStyles.appSettingsCard}>
          <header className={homeStyles.appSettingsHeader}>
            <span className={homeStyles.kicker}>Admin</span>
            <h2 className={homeStyles.pageTitle}>Application access</h2>
            <p className={homeStyles.appSettingsLead}>
              Managers only: user limit and optional sign-in date window.
            </p>
          </header>

          {loadError ? (
            <p className={homeStyles.userAdminAlertError} role="alert">
              {loadError}
            </p>
          ) : (
            <form className={homeStyles.appSettingsForm} onSubmit={handleSubmit}>
              {userCount != null ? (
                <p className={homeStyles.appSettingsMeta}>
                  Current registered users: <strong>{userCount}</strong>
                </p>
              ) : null}

              <div className={homeStyles.formField}>
                <span>Maximum users</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  placeholder="No limit (blank)"
                  value={maxUsersInput}
                  onChange={(ev) => setMaxUsersInput(ev.target.value)}
                  autoComplete="off"
                />
                <p className={homeStyles.appSettingsHint}>Blank = no cap on new users.</p>
              </div>

              <div className={homeStyles.formField}>
                <span>Access start date</span>
                <input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(ev) => setStartDate(ev.target.value)}
                />
              </div>

              <div className={homeStyles.formField}>
                <span>Access end date</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(ev) => setEndDate(ev.target.value)}
                />
              </div>

              <p className={homeStyles.appSettingsHint}>
                Both dates blank = always open. With both set, only admins can sign in outside the window.
              </p>

              {successMessage ? (
                <p className={homeStyles.userAdminAlertSuccess} role="status">
                  {successMessage}
                </p>
              ) : null}
              {errorMessage ? (
                <p className={homeStyles.userAdminAlertError} role="alert">
                  {errorMessage}
                </p>
              ) : null}

              <div className={homeStyles.appSettingsActions}>
                <button type="button" className={homeStyles.tablePaginationBtn} onClick={() => router.push("/home")}>
                  Back to dashboard
                </button>
                <button
                  type="button"
                  className={homeStyles.tablePaginationBtn}
                  onClick={handleClearFields}
                  disabled={isSubmitting}
                >
                  Clear fields
                </button>
                <button type="submit" className={homeStyles.primaryAction} disabled={isSubmitting}>
                  {isSubmitting ? "Saving…" : "Save settings"}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </HomeShell>
  );
}
