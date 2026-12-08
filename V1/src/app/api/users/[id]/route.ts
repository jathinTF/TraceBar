import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { parseEmployeePhotoDataUrl } from "@/lib/employee-photo";
import { isUuid } from "@/lib/id-validation";
import { normalizeUserType } from "@/lib/user-type";

type UserRow = {
  id: string;
  username: string | null;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  user_type: string;
  password_hash: string;
  employee_photo_url: string | null;
};

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid user id." }, { status: 400 });
  }

  try {
    const body = (await request.json()) as {
      firstName?: string;
      lastName?: string;
      fullName?: string;
      username?: string;
      email?: string;
      userType?: string;
      password?: string;
      confirmPassword?: string;
      employeePhotoDataUrl?: string;
    };

    const trimmedFirst = body.firstName?.trim() ?? "";
    const trimmedLast = body.lastName?.trim() ?? "";
    const trimmedFull = body.fullName?.trim() ?? "";
    const username = body.username?.trim() ?? "";
    const email = body.email?.trim().toLowerCase() ?? "";
    const userType = normalizeUserType(body.userType ?? "");

    if (!trimmedFirst || !trimmedLast || !trimmedFull) {
      return NextResponse.json(
        { message: "First name, last name, and full name are required." },
        { status: 400 },
      );
    }
    if (!username || username.length < 2 || username.length > 80) {
      return NextResponse.json(
        { message: "Username must be between 2 and 80 characters." },
        { status: 400 },
      );
    }
    if (!email) {
      return NextResponse.json({ message: "Email is required." }, { status: 400 });
    }
    if (!userType) {
      return NextResponse.json(
        { message: "User type must be Employee or Manager." },
        { status: 400 },
      );
    }

    const pwd = body.password?.trim() ?? "";
    const cpwd = body.confirmPassword?.trim() ?? "";
    if (pwd || cpwd) {
      if (pwd !== cpwd) {
        return NextResponse.json(
          { message: "Password and confirm password must match." },
          { status: 400 },
        );
      }
      if (pwd.length < 8) {
        return NextResponse.json(
          { message: "Password must be at least 8 characters." },
          { status: 400 },
        );
      }
    }

    let photoUrl: string | null | undefined;
    if (body.employeePhotoDataUrl != null && String(body.employeePhotoDataUrl).trim() !== "") {
      const parsed = parseEmployeePhotoDataUrl(body.employeePhotoDataUrl);
      if (parsed === null) {
        return NextResponse.json(
          {
            message:
              "Employee photo must be a PNG, JPEG, GIF, or WebP image under about 500KB.",
          },
          { status: 400 },
        );
      }
      photoUrl = parsed;
    }

    const cur = await pool.query<UserRow>(
      `SELECT id, username, first_name, last_name, full_name, email, user_type, password_hash, employee_photo_url
       FROM users WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (cur.rowCount === 0) {
      return NextResponse.json({ message: "User not found." }, { status: 404 });
    }
    const row = cur.rows[0];

    const nextPasswordHash = pwd ? await hash(pwd, 10) : row.password_hash;
    const nextPhoto =
      photoUrl !== undefined ? photoUrl : row.employee_photo_url;

    const result = await pool.query<UserRow>(
      `UPDATE users SET
        username = $1,
        first_name = $2,
        last_name = $3,
        full_name = $4,
        email = $5,
        user_type = $6,
        password_hash = $7,
        employee_photo_url = $8
       WHERE id = $9
       RETURNING id, username, first_name, last_name, full_name, email, user_type`,
      [
        username,
        trimmedFirst,
        trimmedLast,
        trimmedFull,
        email,
        userType,
        nextPasswordHash,
        nextPhoto,
        id,
      ],
    );

    const u = result.rows[0];
    return NextResponse.json(
      {
        user: {
          id: u.id,
          username: u.username,
          firstName: u.first_name,
          lastName: u.last_name,
          fullName: u.full_name,
          email: u.email,
          userType: u.user_type,
        },
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("PATCH /api/users/[id]:", error);

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return NextResponse.json(
        {
          message:
            "That email or username is already used by another account.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { message: "Could not update user." },
      { status: 500 },
    );
  }
}
