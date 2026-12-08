import { NextResponse } from "next/server";
import { validateAccessDateRange } from "@/lib/app-access-dates";
import { getAppAccessPolicy } from "@/lib/app-access";
import { pool } from "@/lib/db";
import { requireManagerSession } from "@/lib/require-manager";

export async function GET() {
  const auth = await requireManagerSession();
  if (!auth.ok) {
    return auth.response;
  }
  try {
    const policy = await getAppAccessPolicy();
    return NextResponse.json({
      maxUsers: policy.maxUsers,
      accessStartDate: policy.accessStartDate,
      accessEndDate: policy.accessEndDate,
      currentUserCount: policy.currentUserCount,
    });
  } catch (error) {
    console.error("GET /api/app-settings:", error);
    return NextResponse.json(
      { message: "Unable to load settings." },
      { status: 500 },
    );
  }
}

type PatchBody = {
  maxUsers?: number | null;
  accessStartDate?: string | null;
  accessEndDate?: string | null;
};

export async function PATCH(request: Request) {
  const auth = await requireManagerSession();
  if (!auth.ok) {
    return auth.response;
  }

  let body: PatchBody;
  try {
    body = (await request.json()) as PatchBody;
  } catch {
    return NextResponse.json({ message: "Invalid JSON body." }, { status: 400 });
  }

  const maxUsers =
    body.maxUsers === undefined
      ? undefined
      : body.maxUsers === null
        ? null
        : Number(body.maxUsers);

  if (maxUsers !== undefined && maxUsers !== null) {
    if (!Number.isFinite(maxUsers) || maxUsers < 1 || maxUsers > 1_000_000) {
      return NextResponse.json(
        { message: "maxUsers must be a positive integer, or null for no limit." },
        { status: 400 },
      );
    }
  }

  const startRaw =
    body.accessStartDate === undefined ? undefined : body.accessStartDate;
  const endRaw = body.accessEndDate === undefined ? undefined : body.accessEndDate;

  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  if (startRaw !== undefined && startRaw !== null && !dateRe.test(startRaw)) {
    return NextResponse.json(
      { message: "accessStartDate must be YYYY-MM-DD or null." },
      { status: 400 },
    );
  }
  if (endRaw !== undefined && endRaw !== null && !dateRe.test(endRaw)) {
    return NextResponse.json(
      { message: "accessEndDate must be YYYY-MM-DD or null." },
      { status: 400 },
    );
  }

  if (startRaw !== undefined || endRaw !== undefined) {
    const rangeError = validateAccessDateRange(startRaw, endRaw);
    if (rangeError) {
      return NextResponse.json({ message: rangeError }, { status: 400 });
    }
  }

  try {
    const cur = await pool.query<{
      max_users: number | null;
      access_start_date: string | null;
      access_end_date: string | null;
    }>(
      `SELECT max_users, access_start_date::text, access_end_date::text FROM app_settings WHERE id = 1`,
    );

    const row = cur.rows[0];
    const nextMax = maxUsers === undefined ? row?.max_users ?? null : maxUsers;
    const nextStart =
      startRaw === undefined ? row?.access_start_date ?? null : startRaw;
    const nextEnd = endRaw === undefined ? row?.access_end_date ?? null : endRaw;

    const mergedRangeError = validateAccessDateRange(nextStart, nextEnd);
    if (mergedRangeError) {
      return NextResponse.json({ message: mergedRangeError }, { status: 400 });
    }

    await pool.query(
      `INSERT INTO app_settings (id, max_users, access_start_date, access_end_date, updated_at)
       VALUES (1, $1, $2, $3, NOW())
       ON CONFLICT (id) DO UPDATE SET
         max_users = EXCLUDED.max_users,
         access_start_date = EXCLUDED.access_start_date,
         access_end_date = EXCLUDED.access_end_date,
         updated_at = NOW()`,
      [nextMax, nextStart, nextEnd],
    );

    const policy = await getAppAccessPolicy();
    return NextResponse.json({
      maxUsers: policy.maxUsers,
      accessStartDate: policy.accessStartDate,
      accessEndDate: policy.accessEndDate,
      currentUserCount: policy.currentUserCount,
    });
  } catch (error) {
    console.error("PATCH /api/app-settings:", error);
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code: unknown }).code)
        : "";
    if (code === "42P01") {
      return NextResponse.json(
        {
          message:
            "Database table app_settings is missing. Run database/migration-app-settings.sql.",
        },
        { status: 500 },
      );
    }
    return NextResponse.json(
      { message: "Unable to save settings." },
      { status: 500 },
    );
  }
}
