"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./page.module.css";

export default function LoginPage() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [showAccessExpiredModal, setShowAccessExpiredModal] = useState(false);

  useEffect(() => {
    const { hostname, port, pathname, search } = window.location;
    if (hostname === "127.0.0.1") {
      window.location.replace(
        `http://localhost:${port || "3000"}${pathname}${search}`,
      );
      return;
    }
    const params = new URLSearchParams(search);
    if (params.get("expired") === "1") {
      setShowAccessExpiredModal(true);
    }
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setShowAccessExpiredModal(false);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      let data: { message?: string; code?: string } = {};
      try {
        data = (await response.json()) as { message?: string; code?: string };
      } catch {
        setErrorMessage(
          `Login failed (${response.status}). Check PostgreSQL is running and .env.local is configured.`,
        );
        return;
      }
      if (!response.ok) {
        if (data.code === "APP_EXPIRED") {
          setShowAccessExpiredModal(true);
          return;
        }
        setErrorMessage(data.message ?? "Login failed. Please try again.");
        return;
      }

      router.push("/home");
    } catch {
      setErrorMessage(
        "Cannot reach the login API. Use http://localhost:3000 and ensure Start-TraceBar / npm run dev is running.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className={styles.wrapper}>
      {showAccessExpiredModal ? (
        <div className={styles.expiryOverlay} role="dialog" aria-modal="true" aria-labelledby="expiry-title">
          <div className={styles.expiryDialog}>
            <button
              type="button"
              className={styles.expiryDialogClose}
              onClick={() => setShowAccessExpiredModal(false)}
              aria-label="Close"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
            <h3 id="expiry-title">Application access has expired</h3>
            <p>
              Access is closed for this period. Contact your <strong>administrator</strong>.
            </p>
          </div>
        </div>
      ) : null}

      <section className={styles.shell}>
        <aside className={styles.brandPanel}>
          <div className={styles.brandRow}>
            <Image src="/tracebar-logo.svg" alt="TraceBar logo" width={34} height={34} />
            <p className={styles.brand}>TraceBar</p>
          </div>
          <h1>Inventory, simplified.</h1>
          <p>Stock, suppliers, and warehouse in one place.</p>
          <div className={styles.badges}>
            <span>Real-time stock status</span>
            <span>Role-based access</span>
            <span>PostgreSQL ready</span>
          </div>
        </aside>

        <div className={styles.card}>
          <div className={styles.header}>
            <div className={styles.formLogo}>
              <Image src="/tracebar-logo.svg" alt="TraceBar logo" width={28} height={28} />
              <span>TraceBar</span>
            </div>
            <p className={styles.kicker}>Welcome back</p>
            <h2>Sign in</h2>
          </div>

          <form className={styles.form} method="post" action="/login" onSubmit={handleLogin}>
            <label htmlFor="email">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              placeholder="you@company.com"
              autoComplete="email"
              required
            />

            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              required
            />

            {errorMessage ? (
              <p className={styles.errorText} role="alert">
                {errorMessage}
              </p>
            ) : null}

            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Checking access..." : "Log in"}
            </button>
          </form>

          <p className={styles.footer}>
            <Link href="/forgot-password">Forgot password?</Link>
            <span>New to TraceBar?</span>
            <Link href="/register">Create account</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
