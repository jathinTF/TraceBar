"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserRegistrationForm } from "@/components/UserRegistrationForm";
import styles from "./page.module.css";

const MAX_PHOTO_BYTES = 500 * 1024;

type AppAccessResponse = {
  registrationAllowed?: boolean;
  withinAccessWindow?: boolean;
  maxUsers?: number | null;
  currentUserCount?: number;
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

export default function RegisterPage() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [registrationLocked, setRegistrationLocked] = useState(false);
  const [lockReason, setLockReason] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/app-access");
        const data = (await res.json()) as AppAccessResponse;
        if (!cancelled && res.ok) {
          if (!data.registrationAllowed) {
            setRegistrationLocked(true);
            if (!data.withinAccessWindow) {
              setLockReason(
                "Outside the access period. Contact your administrator.",
              );
            } else if (data.maxUsers != null) {
              setLockReason(`User limit (${data.maxUsers}) reached. Contact your administrator.`);
            } else {
              setLockReason("Registration is currently not available.");
            }
          }
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    const formData = new FormData(event.currentTarget);
    const firstName = String(formData.get("firstName") ?? "");
    const lastName = String(formData.get("lastName") ?? "");
    const fullName = String(formData.get("fullName") ?? "");
    const username = String(formData.get("username") ?? "");
    const email = String(formData.get("email") ?? "");
    const userType = String(formData.get("userType") ?? "");
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    const photoFile = formData.get("employeePhoto");

    let employeePhotoDataUrl: string | undefined;
    if (photoFile instanceof File && photoFile.size > 0) {
      if (photoFile.size > MAX_PHOTO_BYTES) {
        setErrorMessage("Employee photo must be 500KB or smaller.");
        return;
      }
      try {
        employeePhotoDataUrl = await readFileAsDataUrl(photoFile);
      } catch {
        setErrorMessage("Could not read the selected photo. Try another image.");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          fullName,
          username,
          email,
          userType,
          password,
          confirmPassword,
          ...(employeePhotoDataUrl ? { employeePhotoDataUrl } : {}),
        }),
      });

      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        setErrorMessage(data.message ?? "Registration failed. Please try again.");
        return;
      }

      router.push("/login");
    } catch {
      setErrorMessage("Unable to register right now. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className={styles.wrapper}>
      {lockReason ? (
        <p className={styles.lockBanner} role="status">
          {lockReason}
        </p>
      ) : null}
      <UserRegistrationForm
        onSubmit={handleRegister}
        isSubmitting={isSubmitting}
        errorMessage={errorMessage || undefined}
        onCancel={() => router.push("/login")}
        locked={registrationLocked}
        footer={
          <>
            Already have an account? <Link href="/login">Sign in</Link>
          </>
        }
      />
    </main>
  );
}
