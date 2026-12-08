"use client";

import type { FormEvent, ReactNode } from "react";
import styles from "./UserRegistrationForm.module.css";

function IconUser() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-4 0-7 2-7 4v1h14v-1c0-2-3-4-7-4Z"
        fill="currentColor"
      />
    </svg>
  );
}

function IconAt() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.75" fill="none" />
      <path
        d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 7.74"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

function IconMail() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 6h16c.55 0 1 .45 1 1v10c0 .55-.45 1-1 1H4c-.55 0-1-.45-1-1V7c0-.55.45-1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="m4 7 8 6 8-6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconLock() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="5" y="10" width="14" height="11" rx="2" stroke="currentColor" strokeWidth="1.75" fill="none" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function IconIdCard() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.75" fill="none" />
      <circle cx="9" cy="11" r="2" stroke="currentColor" strokeWidth="1.5" fill="none" />
      <path d="M14 10h4M14 14h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function IconUserBadge() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="9" cy="7" r="3" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M3 20v-1a5 5 0 0 1 5-4.9"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <rect x="13" y="4" width="8" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.5" fill="none" />
      <path d="M15.5 8h3M15.5 11h2.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function IconImage() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.75" fill="none" />
      <circle cx="8.5" cy="10" r="1.5" fill="currentColor" />
      <path
        d="m21 15-5-5-4 4-2-2-5 5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export type UserRegistrationInitialValues = {
  firstName: string;
  lastName: string;
  fullName: string;
  username: string;
  email: string;
  userType: string;
};

export type UserRegistrationFormProps = {
  onSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  isSubmitting: boolean;
  errorMessage?: string;
  successMessage?: string;
  onCancel: () => void;
  submitLabel?: string;
  submittingLabel?: string;
  cancelLabel?: string;
  footer?: ReactNode;
  /** When true, all fields except Cancel are disabled (e.g. registration closed). */
  locked?: boolean;
  title?: string;
  /** Same layout as register; password fields optional (leave blank to keep). */
  editMode?: boolean;
  initialValues?: UserRegistrationInitialValues;
};

export function UserRegistrationForm({
  onSubmit,
  isSubmitting,
  errorMessage,
  successMessage,
  onCancel,
  submitLabel = "Register",
  submittingLabel = "Registering…",
  cancelLabel = "Cancel",
  footer,
  locked = false,
  title = "User Registration",
  editMode = false,
  initialValues,
}: UserRegistrationFormProps) {
  const iv = initialValues;
  const userTypeDefault =
    iv?.userType === "Employee" || iv?.userType === "Manager" ? iv.userType : "";

  return (
    <section className={styles.card}>
      <h1 className={styles.title}>{title}</h1>

      <form className={styles.form} onSubmit={onSubmit}>
        <fieldset disabled={locked} className={styles.formFieldset}>
        <div className={styles.grid}>
          <div className={styles.field}>
            <div className={styles.labelRow}>
              <IconUser />
              <label htmlFor="reg-firstname">
                First name<span className={styles.required}>*</span>
              </label>
            </div>
            <input
              id="reg-firstname"
              name="firstName"
              className={styles.input}
              type="text"
              placeholder="Enter first name"
              autoComplete="given-name"
              defaultValue={iv?.firstName}
              required
            />
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <IconUser />
              <label htmlFor="reg-lastname">
                Last name<span className={styles.required}>*</span>
              </label>
            </div>
            <input
              id="reg-lastname"
              name="lastName"
              className={styles.input}
              type="text"
              placeholder="Enter last name"
              autoComplete="family-name"
              defaultValue={iv?.lastName}
              required
            />
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <IconIdCard />
              <label htmlFor="reg-fullname">
                Full name<span className={styles.required}>*</span>
              </label>
            </div>
            <input
              id="reg-fullname"
              name="fullName"
              className={styles.input}
              type="text"
              placeholder="Enter full name"
              autoComplete="name"
              defaultValue={iv?.fullName}
              required
            />
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <IconAt />
              <label htmlFor="reg-username">
                Username<span className={styles.required}>*</span>
              </label>
            </div>
            <input
              id="reg-username"
              name="username"
              className={styles.input}
              type="text"
              placeholder="Enter username"
              autoComplete="username"
              defaultValue={iv?.username}
              required
            />
          </div>

          <div className={`${styles.field} ${styles.span2}`}>
            <div className={styles.labelRow}>
              <IconMail />
              <label htmlFor="reg-email">
                Email Address<span className={styles.required}>*</span>
              </label>
            </div>
            <input
              id="reg-email"
              name="email"
              className={styles.input}
              type="email"
              placeholder="Enter email address"
              autoComplete="email"
              defaultValue={iv?.email}
              required
            />
          </div>

          <div className={`${styles.field} ${styles.span2}`}>
            <div className={styles.labelRow}>
              <IconUserBadge />
              <label htmlFor="reg-user-type">
                User Type<span className={styles.required}>*</span>
              </label>
            </div>
            <select
              id="reg-user-type"
              name="userType"
              className={`${styles.input} ${styles.select}`}
              defaultValue={userTypeDefault}
              required
            >
              <option value="" disabled>
                Select user type
              </option>
              <option value="Employee">Employee</option>
              <option value="Manager">Manager</option>
            </select>
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <IconLock />
              <label htmlFor="reg-password">
                Password
                {editMode ? (
                  <span className={styles.optionalHint}> (optional — leave blank to keep)</span>
                ) : (
                  <span className={styles.required}>*</span>
                )}
              </label>
            </div>
            <input
              id="reg-password"
              name="password"
              className={styles.input}
              type="password"
              placeholder={editMode ? "New password" : "Enter password"}
              autoComplete={editMode ? "new-password" : "new-password"}
              minLength={editMode ? undefined : 8}
              required={!editMode}
            />
          </div>

          <div className={styles.field}>
            <div className={styles.labelRow}>
              <IconLock />
              <label htmlFor="reg-confirm">
                Confirm Password
                {editMode ? (
                  <span className={styles.optionalHint}> (optional)</span>
                ) : (
                  <span className={styles.required}>*</span>
                )}
              </label>
            </div>
            <input
              id="reg-confirm"
              name="confirmPassword"
              className={styles.input}
              type="password"
              placeholder={editMode ? "Confirm new password" : "Confirm password"}
              autoComplete={editMode ? "new-password" : "new-password"}
              minLength={editMode ? undefined : 8}
              required={!editMode}
            />
          </div>

          <div className={`${styles.field} ${styles.span2}`}>
            <div className={styles.labelRow}>
              <IconImage />
              <label htmlFor="reg-employee-photo">Employee Photo</label>
            </div>
            <div className={styles.fileWrap}>
              <input
                id="reg-employee-photo"
                name="employeePhoto"
                className={styles.fileInput}
                type="file"
                accept="image/*"
              />
            </div>
          </div>
        </div>

        {successMessage ? (
          <p className={styles.successBanner} role="status">
            {successMessage}
          </p>
        ) : null}

        {errorMessage ? (
          <p className={styles.errorText} role="alert">
            {errorMessage}
          </p>
        ) : null}
        </fieldset>

        <div className={styles.actions}>
          <button type="button" className={styles.btnCancel} onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="submit" className={styles.btnPrimary} disabled={isSubmitting || locked}>
            {isSubmitting ? submittingLabel : submitLabel}
          </button>
        </div>
      </form>

      {footer ? <div className={styles.footer}>{footer}</div> : null}
    </section>
  );
}
