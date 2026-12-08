"use client";

import type { UserRegistrationInitialValues } from "@/components/UserRegistrationForm";
import { UserRegistrationForm } from "@/components/UserRegistrationForm";
import type { UserListItem } from "@/lib/user-list-item";
import { isManagerUserType } from "@/lib/user-type";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { HomeShell } from "../../HomeShell";
import { navigateHomeMenu } from "../../navigateHomeMenu";
import homeStyles from "../../page.module.css";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export default function ModifyUserPage() {
  const router = useRouter();
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [loadError, setLoadError] = useState("");
  const [meId, setMeId] = useState<string | null>(null);
  const [canListUsers, setCanListUsers] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [formNonce, setFormNonce] = useState(0);

  const handleSelectMenu = useCallback(
    (label: string) => {
      navigateHomeMenu(router, label);
    },
    [router],
  );

  const loadUsers = useCallback(async () => {
    setLoadError("");
    try {
      const res = await fetch("/api/users");
      const data = (await res.json()) as {
        users?: UserListItem[];
        message?: string;
      };
      if (!res.ok) {
        setLoadError(data.message ?? "Could not load users.");
        setUsers([]);
        return;
      }
      setUsers(data.users ?? []);
    } catch {
      setLoadError("Could not load users.");
      setUsers([]);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/me");
        if (!res.ok) {
          return;
        }
        const data = (await res.json()) as {
          id?: string;
          username?: string | null;
          firstName?: string;
          lastName?: string;
          fullName?: string;
          email?: string;
          userType?: string;
        };
        if (cancelled || !data.id) {
          return;
        }
        setMeId(data.id);
        const manager = isManagerUserType(String(data.userType ?? ""));
        setCanListUsers(manager);
        if (!manager) {
          setUsers([
            {
              id: data.id,
              username: data.username ?? null,
              firstName: data.firstName ?? "",
              lastName: data.lastName ?? "",
              fullName: data.fullName ?? "",
              email: data.email ?? "",
              userType: data.userType ?? "Employee",
            },
          ]);
          return;
        }
        await loadUsers();
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadUsers]);

  useEffect(() => {
    if (selectedUserId) {
      return;
    }
    if (!meId || users.length === 0) {
      return;
    }
    if (users.some((u) => u.id === meId)) {
      setSelectedUserId(meId);
    }
  }, [users, meId, selectedUserId]);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId),
    [users, selectedUserId],
  );

  const initialValues: UserRegistrationInitialValues | undefined = useMemo(() => {
    if (!selectedUser) {
      return undefined;
    }
    return {
      firstName: selectedUser.firstName,
      lastName: selectedUser.lastName,
      fullName: selectedUser.fullName,
      username: selectedUser.username?.trim() ?? "",
      email: selectedUser.email,
      userType: selectedUser.userType,
    };
  }, [selectedUser]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!selectedUserId) {
      setErrorMessage("Select a user to update.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    const firstName = String(formData.get("firstName") ?? "");
    const lastName = String(formData.get("lastName") ?? "");
    const fullName = String(formData.get("fullName") ?? "");
    const username = String(formData.get("username") ?? "");
    const email = String(formData.get("email") ?? "");
    const userType = String(formData.get("userType") ?? "");
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    const photoEntry = formData.get("employeePhoto");
    const photoFile =
      photoEntry instanceof File && photoEntry.size > 0 ? photoEntry : null;

    setIsSubmitting(true);
    try {
      let employeePhotoDataUrl: string | undefined;
      if (photoFile) {
        employeePhotoDataUrl = await readFileAsDataUrl(photoFile);
      }

      const body: Record<string, string | undefined> = {
        firstName,
        lastName,
        fullName,
        username,
        email,
        userType,
        password,
        confirmPassword,
      };
      if (employeePhotoDataUrl) {
        body.employeePhotoDataUrl = employeePhotoDataUrl;
      }

      const response = await fetch(`/api/users/${selectedUserId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        setErrorMessage(data.message ?? "Update failed.");
        return;
      }

      setSuccessMessage("User updated successfully.");
      if (canListUsers) {
        await loadUsers();
      }
      setFormNonce((n) => n + 1);
    } catch {
      setErrorMessage("Unable to save changes right now.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <HomeShell selectedMenu="Modify User" onSelectMenu={handleSelectMenu}>
      <div
        className={`${homeStyles.userAdminRegisterWrap} ${homeStyles.userAdminModifyColumn}`}
      >
        {loadError ? (
          <p className={homeStyles.userAdminAlertError} role="alert">
            {loadError}
          </p>
        ) : null}

        <div className={homeStyles.userAdminUserPicker}>
          <label className={homeStyles.userAdminUserPickerLabel} htmlFor="modify-user-select">
            User
          </label>
          <select
            id="modify-user-select"
            className={homeStyles.userAdminUserPickerSelect}
            value={selectedUserId}
            onChange={(e) => {
              setSelectedUserId(e.target.value);
              setErrorMessage("");
              setSuccessMessage("");
            }}
          >
            <option value="">Select user</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName} — {u.email}
              </option>
            ))}
          </select>
        </div>

        {selectedUserId && initialValues ? (
          <UserRegistrationForm
            key={`${selectedUserId}-${formNonce}`}
            title="Edit user"
            editMode
            initialValues={initialValues}
            onSubmit={handleSubmit}
            onCancel={() => router.push("/home")}
            isSubmitting={isSubmitting}
            errorMessage={errorMessage || undefined}
            successMessage={successMessage || undefined}
            submitLabel="Save changes"
            submittingLabel="Saving…"
            cancelLabel="Cancel"
          />
        ) : (
          <p className={homeStyles.userAdminModifyHint} role="status">
            Select a user to edit their profile.
          </p>
        )}
      </div>
    </HomeShell>
  );
}
