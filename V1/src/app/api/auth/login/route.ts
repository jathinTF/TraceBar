import { compare } from "bcryptjs";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAppAccessPolicy } from "@/lib/app-access";
import { pool } from "@/lib/db";
import { sessionCookieSecure } from "@/lib/cookie-secure";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { isManagerUserType } from "@/lib/user-type";

type UserRow = {
  id: string;
  password_hash: string;
  is_active: boolean;
  user_type: string;
};

function isDatabaseUnreachable(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const rec = error as { code?: unknown; message?: unknown };
  const code = typeof rec.code === "string" ? rec.code : "";
  const message = typeof rec.message === "string" ? rec.message : "";

  if (
    [
      "3D000", // invalid_catalog_name (e.g. database does not exist)
      "08006", // connection_failure
      "08001", // sqlclient_unable_to_establish_sqlconnection
      "08004", // sqlserver_rejected_establishment_of_sqlconnection
      "57P01", // admin_shutdown
      "57P02", // crash_shutdown
      "57P03", // cannot_connect_now
    ].includes(code)
  ) {
    return true;
  }
  if (["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT"].includes(code)) return true;
  if (/database .* does not exist/i.test(message)) return true;
  if (/connection refused/i.test(message)) return true;
  if (/getaddrinfo/i.test(message)) return true;
  return false;
}

export async function POST(request: Request) {
  try {
    const { email, password } = (await request.json()) as {
      email?: string;
      password?: string;
    };

    if (!email || !password) {
      return NextResponse.json(
        { message: "Email and password are required." },
        { status: 400 },
      );
    }

    const result = await pool.query<UserRow>(
      `SELECT id, password_hash, is_active, user_type
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [email.toLowerCase().trim()],
    );

    if (result.rowCount === 0) {
      return NextResponse.json(
        { message: "Invalid email or password." },
        { status: 401 },
      );
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return NextResponse.json(
        { message: "Your account is inactive. Contact administrator." },
        { status: 403 },
      );
    }

    const isValid = await compare(password, user.password_hash);
    if (!isValid) {
      return NextResponse.json(
        { message: "Invalid email or password." },
        { status: 401 },
      );
    }

    const policy = await getAppAccessPolicy();
    if (!policy.withinAccessWindow && !isManagerUserType(user.user_type)) {
      return NextResponse.json(
        {
          code: "APP_EXPIRED",
          message:
            "This application is outside its licensed access period. Please contact your administrator to renew the subscription. Administrator accounts can still sign in and open Admin settings from the settings icon in the top bar.",
        },
        { status: 403 },
      );
    }

    await pool.query("UPDATE users SET last_login_at = NOW() WHERE id = $1", [
      user.id,
    ]);

    const sessionMaxAge = 60 * 60 * 24 * 7;
    const token = createSessionToken(user.id, sessionMaxAge);
    const cookieStore = await cookies();
    cookieStore.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      secure: sessionCookieSecure(),
      maxAge: sessionMaxAge,
    });

    return NextResponse.json({ message: "Login successful." }, { status: 200 });
  } catch (error) {
    console.error("Login error:", error);

    if (isDatabaseUnreachable(error)) {
      return NextResponse.json(
        { message: "Database not connected." },
        { status: 503 },
      );
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "28P01"
    ) {
      return NextResponse.json(
        {
          message:
            "Database authentication failed. Check POSTGRES_USER/POSTGRES_PASSWORD in .env.local.",
        },
        { status: 500 },
      );
    }

    return NextResponse.json(
      { message: "Unable to login right now. Please try again." },
      { status: 500 },
    );
  }
}
