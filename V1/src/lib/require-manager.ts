import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { parseSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { isManagerUserType } from "@/lib/user-type";

export async function requireManagerSession(): Promise<
  | { ok: true }
  | { ok: false; response: NextResponse }
> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) {
    return { ok: false, response: NextResponse.json({ message: "Not signed in." }, { status: 401 }) };
  }
  const session = parseSessionToken(raw);
  if (!session) {
    return { ok: false, response: NextResponse.json({ message: "Invalid session." }, { status: 401 }) };
  }
  const r = await pool.query<{ user_type: string }>(
    `SELECT user_type FROM users WHERE id = $1 AND is_active = TRUE LIMIT 1`,
    [session.uid],
  );
  if (r.rowCount === 0) {
    return { ok: false, response: NextResponse.json({ message: "User not found." }, { status: 401 }) };
  }
  if (!isManagerUserType(r.rows[0].user_type)) {
    return { ok: false, response: NextResponse.json({ message: "Administrators only." }, { status: 403 }) };
  }
  return { ok: true };
}
