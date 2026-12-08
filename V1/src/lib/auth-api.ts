import { cookies } from "next/headers";
import { pool } from "@/lib/db";
import { parseSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";

export type AuthedUser = {
  id: string;
  userType: string;
};

export async function getAuthedUser(): Promise<AuthedUser | null> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!raw) {
      return null;
    }
    const session = parseSessionToken(raw);
    if (!session) {
      return null;
    }
    const result = await pool.query<{ id: string; user_type: string }>(
      `SELECT id, user_type FROM users WHERE id = $1 AND is_active = TRUE LIMIT 1`,
      [session.uid],
    );
    if (result.rowCount === 0) {
      return null;
    }
    const row = result.rows[0];
    return { id: row.id, userType: row.user_type };
  } catch {
    return null;
  }
}
