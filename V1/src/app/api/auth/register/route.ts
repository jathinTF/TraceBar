import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { getAppAccessPolicy, registrationAllowedByPolicy } from "@/lib/app-access";
import { pool } from "@/lib/db";
import { parseEmployeePhotoDataUrl } from "@/lib/employee-photo";
import { normalizeUserType } from "@/lib/user-type";

export async function POST(request: Request) {
  try {
    const {
      firstName,
      lastName,
      fullName,
      username,
      email,
      userType,
      password,
      confirmPassword,
      employeePhotoDataUrl,
    } = (await request.json()) as {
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

    const trimmedFirst = firstName?.trim() ?? "";
    const trimmedLast = lastName?.trim() ?? "";
    const trimmedFull = fullName?.trim() ?? "";

    if (
      !trimmedFirst ||
      !trimmedLast ||
      !trimmedFull ||
      !username ||
      !email ||
      !userType ||
      !password ||
      !confirmPassword
    ) {
      return NextResponse.json(
        { message: "All required fields must be filled." },
        { status: 400 },
      );
    }

    const normalizedUsername = username.trim();
    if (normalizedUsername.length < 2 || normalizedUsername.length > 80) {
      return NextResponse.json(
        { message: "Username must be between 2 and 80 characters." },
        { status: 400 },
      );
    }

    const normalizedUserType = normalizeUserType(userType);
    if (!normalizedUserType) {
      return NextResponse.json(
        { message: "User type must be Employee or Manager." },
        { status: 400 },
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { message: "Password and confirm password must match." },
        { status: 400 },
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { message: "Password must be at least 8 characters." },
        { status: 400 },
      );
    }

    const photoUrl = parseEmployeePhotoDataUrl(employeePhotoDataUrl);
    if (
      employeePhotoDataUrl != null &&
      String(employeePhotoDataUrl).trim() !== "" &&
      photoUrl === null
    ) {
      return NextResponse.json(
        {
          message:
            "Employee photo must be a PNG, JPEG, GIF, or WebP image under about 500KB.",
        },
        { status: 400 },
      );
    }

    const policy = await getAppAccessPolicy();
    if (!registrationAllowedByPolicy(policy)) {
      if (!policy.withinAccessWindow) {
        return NextResponse.json(
          {
            message:
              "Registration is not available outside the application's access period. Contact your administrator.",
          },
          { status: 403 },
        );
      }
      return NextResponse.json(
        {
          message: `The maximum number of users (${policy.maxUsers}) has been reached. Contact your administrator.`,
        },
        { status: 403 },
      );
    }

    const passwordHash = await hash(password, 10);
    const normalizedEmail = email.toLowerCase().trim();

    await pool.query(
      `INSERT INTO users (username, first_name, last_name, full_name, email, password_hash, user_type, is_active, email_verified, employee_photo_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE, FALSE, $8)`,
      [
        normalizedUsername,
        trimmedFirst,
        trimmedLast,
        trimmedFull,
        normalizedEmail,
        passwordHash,
        normalizedUserType,
        photoUrl,
      ],
    );

    return NextResponse.json(
      { message: "Registration successful. Please log in." },
      { status: 201 },
    );
  } catch (error) {
    console.error("Register error:", error);

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return NextResponse.json(
        {
          message:
            "That email or username is already registered. Try logging in.",
        },
        { status: 409 },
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
      { message: "Unable to register right now. Please try again." },
      { status: 500 },
    );
  }
}
