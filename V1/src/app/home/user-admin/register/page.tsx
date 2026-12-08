"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { UserRegistrationForm } from "@/components/UserRegistrationForm";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu } from "../../navigateHomeMenu";
import homeStyles from "../../page.module.css";

type AppAccessResponse = {
  registrationAllowed?: boolean;
  withinAccessWindow?: boolean;
  maxUsers?: number | null;
};

export default function UserAdminRegisterPage() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [registrationLocked, setRegistrationLocked] = useState(false);
  const [lockReason, setLockReason] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/app-access");
        const data = (await res.json()) as AppAccessResponse;
        if (!cancelled && res.ok && !data.registrationAllowed) {
          setRegistrationLocked(true);
          if (!data.withinAccessWindow) {
            setLockReason(
              "Outside the access window. Ask your admin to update dates in Admin settings.",
            );
          } else if (data.maxUsers != null) {
            setLockReason(`User limit (${data.maxUsers}) reached. Ask your admin to raise it.`);
          } else {
            setLockReason("Registration is not available.");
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

  const handleSelectMenu = useCallback(
    (label: string) => {
      navigateHomeMenu(router, label);
    },
    [router],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const formData = new FormData(event.currentTarget);
    const firstName = String(formData.get("firstName") ?? "");
    const lastName = String(formData.get("lastName") ?? "");
    const fullName = String(formData.get("fullName") ?? "");
    const username = String(formData.get("username") ?? "");
    const email = String(formData.get("email") ?? "");
    const userType = String(formData.get("userType") ?? "");
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");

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
        }),
      });

      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        setErrorMessage(data.message ?? "Registration failed.");
        return;
      }

      setSuccessMessage(data.message ?? "User created successfully.");
      event.currentTarget.reset();
    } catch {
      setErrorMessage("Unable to register right now. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <HomeShell selectedMenu="Add user" onSelectMenu={handleSelectMenu}>
      <div className={homeStyles.userAdminRegisterWrap}>
        {lockReason ? (
          <p className={homeStyles.userAdminAlertError} role="alert">
            {lockReason}
          </p>
        ) : null}
        <UserRegistrationForm
          title="Add user"
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
          errorMessage={errorMessage || undefined}
          successMessage={successMessage || undefined}
          onCancel={() => router.push("/home")}
          submitLabel="Add user"
          submittingLabel="Adding…"
          cancelLabel="Cancel"
          locked={registrationLocked}
        />
      </div>
    </HomeShell>
  );
}
