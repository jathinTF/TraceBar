import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAppAccessPolicy } from "@/lib/app-access";
import { pool } from "@/lib/db";
import { parseSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { isManagerUserType } from "@/lib/user-type";

type UserRow = {
  id: string;
  username: string | null;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  user_type: string;
  employee_photo_url: string | null;
};

export async function GET() {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!raw) {
      return NextResponse.json({ message: "Not signed in." }, { status: 401 });
    }
    const session = parseSessionToken(raw);
    if (!session) {
      return NextResponse.json({ message: "Invalid session." }, { status: 401 });
    }

    const result = await pool.query<UserRow>(
      `SELECT id, username, first_name, last_name, full_name, email, user_type, employee_photo_url
       FROM users
       WHERE id = $1 AND is_active = TRUE
       LIMIT 1`,
      [session.uid],
    );

    if (result.rowCount === 0) {
      return NextResponse.json({ message: "User not found." }, { status: 401 });
    }

    const row = result.rows[0];
    const policy = await getAppAccessPolicy();
    if (!policy.withinAccessWindow && !isManagerUserType(row.user_type)) {
      return NextResponse.json(
        {
          code: "APP_EXPIRED",
          message:
            "The application is outside its access period. Please contact your administrator to renew access.",
        },
        { status: 401 },
      );
    }

    return NextResponse.json({
      id: row.id,
      username: row.username,
      firstName: row.first_name,
      lastName: row.last_name,
      fullName: row.full_name,
      email: row.email,
      userType: row.user_type,
      employeePhotoUrl: row.employee_photo_url,
    });
  } catch (error) {
    console.error("Auth me error:", error);
    return NextResponse.json(
      { message: "Unable to load session." },
      { status: 500 },
    );
  }
}
