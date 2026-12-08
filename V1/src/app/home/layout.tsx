import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getAppAccessPolicy } from "@/lib/app-access";
import { pool } from "@/lib/db";
import { parseSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { isManagerUserType } from "@/lib/user-type";

export default async function HomeLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = raw ? parseSessionToken(raw) : null;
  if (!session) {
    redirect("/login");
  }

  const ur = await pool.query<{ user_type: string }>(
    `SELECT user_type FROM users WHERE id = $1 AND is_active = TRUE LIMIT 1`,
    [session.uid],
  );
  if (ur.rowCount === 0) {
    redirect("/login");
  }

  let policy;
  try {
    policy = await getAppAccessPolicy();
  } catch {
    redirect("/login");
  }

  if (!policy.withinAccessWindow && !isManagerUserType(ur.rows[0].user_type)) {
    redirect("/login?expired=1");
  }

  return children;
}
