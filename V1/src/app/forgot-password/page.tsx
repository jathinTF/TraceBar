"use client";

import { FormEvent, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "./page.module.css";

type Step = 1 | 2 | 3;

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [infoMessage, setInfoMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [usedEtherealDev, setUsedEtherealDev] = useState(false);

  function clearMessages() {
    setErrorMessage("");
    setInfoMessage("");
  }

  async function postStep(body: Record<string, string>) {
    const res = await fetch("/api/auth/password-reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as {
      message?: string;
      ok?: boolean;
      issued?: boolean;
      usedEtherealDev?: boolean;
      resetToken?: string;
    };
    return { res, data };
  }

  async function onStep1(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearMessages();
    setUsedEtherealDev(false);
    setBusy(true);
    try {
      const { res, data } = await postStep({ step: "request", email });
      if (!res.ok) {
        setErrorMessage(data.message ?? "Request failed.");
        return;
      }
      if (data.issued) {
        setUsedEtherealDev(Boolean(data.usedEtherealDev));
        setStep(2);
      } else {
        setInfoMessage(
          data.message ?? "No code was sent for that email.",
        );
      }
    } catch {
      setErrorMessage("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onStep2(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearMessages();
    setBusy(true);
    try {
      const { res, data } = await postStep({ step: "verify", email, code });
      if (!res.ok || !data.resetToken) {
        setErrorMessage(data.message ?? "Verification failed.");
        return;
      }
      setResetToken(data.resetToken);
      setStep(3);
    } catch {
      setErrorMessage("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onStep3(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearMessages();
    setBusy(true);
    try {
      const { res, data } = await postStep({
        step: "confirm",
        resetToken,
        password: newPassword,
        confirmPassword,
      });
      if (!res.ok) {
        setErrorMessage(data.message ?? "Could not update password.");
        return;
      }
      setStep(1);
      setEmail("");
      setCode("");
      setResetToken("");
      setNewPassword("");
      setConfirmPassword("");
      setErrorMessage("");
      setInfoMessage(data.message ?? "Password updated successfully.");
    } catch {
      setErrorMessage("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function stepClass(n: number): string {
    if (step === n) {
      return styles.activeStep;
    }
    if (step > n) {
      return styles.doneStep;
    }
    return "";
  }

  return (
    <main className={styles.wrapper}>
      <section className={styles.card}>
        <div className={styles.header}>
          <div className={styles.formLogo}>
            <Image src="/tracebar-logo.svg" alt="TraceBar logo" width={28} height={28} />
            <span>TraceBar</span>
          </div>
          <p className={styles.kicker}>Account recovery</p>
          <h1>Forgot your password?</h1>
          <p>We email you a code to set a new password.</p>
        </div>

        <ol className={styles.steps} aria-label="Progress">
          <li className={stepClass(1)}>1. Email</li>
          <li className={stepClass(2)}>2. Code</li>
          <li className={stepClass(3)}>3. New password</li>
        </ol>

        {errorMessage ? (
          <p className={styles.alertError} role="alert">
            {errorMessage}
          </p>
        ) : null}
        {infoMessage ? (
          <p className={styles.alertSuccess} role="status">
            {infoMessage}
          </p>
        ) : null}

        {step === 1 ? (
          <form className={styles.form} onSubmit={onStep1}>
            <label htmlFor="fp-email">Registered email</label>
            <input
              id="fp-email"
              name="email"
              type="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
            <button type="submit" disabled={busy}>
              {busy ? "Sending…" : "Send verification code"}
            </button>
          </form>
        ) : null}

        {step === 2 ? (
          <form className={styles.form} onSubmit={onStep2}>
            <p className={styles.banner}>
              {usedEtherealDev ? (
                <>
                  <strong>Dev mode.</strong> Check the terminal for the Ethereal preview link — not your real inbox.
                </>
              ) : (
                <>
                  Code sent to <strong>{email}</strong>. Check inbox or spam. Expires in 15 minutes.
                </>
              )}
            </p>
            <label htmlFor="fp-code">6-digit verification code</label>
            <input
              id="fp-code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              maxLength={6}
              required
            />
            <div className={styles.wizardNav}>
              <button
                type="button"
                className={styles.linkBtn}
                onClick={() => {
                  setStep(1);
                  setCode("");
                  setUsedEtherealDev(false);
                  clearMessages();
                }}
              >
                Change email
              </button>
              <span className={styles.navSpacer} aria-hidden />
              <button type="submit" disabled={busy || code.length !== 6}>
                {busy ? "Checking…" : "Verify code"}
              </button>
            </div>
          </form>
        ) : null}

        {step === 3 ? (
          <form className={styles.form} onSubmit={onStep3}>
            <p className={styles.banner}>
              New password for <strong>{email}</strong>
            </p>
            <label htmlFor="fp-new">New password</label>
            <input
              id="fp-new"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
              required
            />
            <label htmlFor="fp-confirm">Confirm new password</label>
            <input
              id="fp-confirm"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={8}
              required
            />
            <div className={styles.wizardNav}>
              <button
                type="button"
                className={styles.linkBtn}
                onClick={() => {
                  setStep(2);
                  setNewPassword("");
                  setConfirmPassword("");
                  clearMessages();
                }}
              >
                Back to code
              </button>
              <span className={styles.navSpacer} aria-hidden />
              <button type="submit" disabled={busy}>
                {busy ? "Saving…" : "Update password"}
              </button>
            </div>
          </form>
        ) : null}

        <p className={styles.footer}>
          Back to <Link href="/login">Sign in</Link>
        </p>
      </section>
    </main>
  );
}
