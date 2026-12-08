export const USER_TYPES = ["Employee", "Manager"] as const;
export type UserType = (typeof USER_TYPES)[number];

/** Maps API/form input to the canonical DB value. Returns null if invalid. */
export function normalizeUserType(raw: string): UserType | null {
  const t = raw.trim().toLowerCase();
  if (t === "employee" || t === "staff") return "Employee";
  if (t === "manager" || t === "admin") return "Manager";
  return null;
}

/** True when the stored `users.user_type` value represents a manager (includes admin-style accounts). */
export function isManagerUserType(userType: string): boolean {
  return normalizeUserType(userType) === "Manager";
}
