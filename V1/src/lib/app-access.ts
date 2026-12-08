import {
  isWithinAccessWindow,
  normalizeAccessDateYmd,
} from "@/lib/app-access-dates";
import { pool } from "@/lib/db";

export type AppAccessPolicy = {
  withinAccessWindow: boolean;
  maxUsers: number | null;
  currentUserCount: number;
  accessStartDate: string | null;
  accessEndDate: string | null;
};

const DEFAULT_POLICY: AppAccessPolicy = {
  withinAccessWindow: true,
  maxUsers: null,
  currentUserCount: 0,
  accessStartDate: null,
  accessEndDate: null,
};

/** Loads subscription window and user cap. If `app_settings` is missing, returns permissive defaults. */
export async function getAppAccessPolicy(): Promise<AppAccessPolicy> {
  try {
    const r = await pool.query<{
      max_users: number | null;
      cnt: string;
      access_start_date: string | null;
      access_end_date: string | null;
    }>(
      `SELECT
        s.max_users,
        (SELECT COUNT(*)::bigint FROM users)::text AS cnt,
        s.access_start_date::text AS access_start_date,
        s.access_end_date::text AS access_end_date
      FROM app_settings s
      WHERE s.id = 1
      LIMIT 1`,
    );
    if (r.rowCount === 0) {
      return DEFAULT_POLICY;
    }
    const row = r.rows[0];
    const accessStartDate = normalizeAccessDateYmd(row.access_start_date);
    const accessEndDate = normalizeAccessDateYmd(row.access_end_date);
    return {
      withinAccessWindow: isWithinAccessWindow(accessStartDate, accessEndDate),
      maxUsers: row.max_users,
      currentUserCount: Number(row.cnt) || 0,
      accessStartDate,
      accessEndDate,
    };
  } catch (e) {
    const code =
      typeof e === "object" && e !== null && "code" in e
        ? String((e as { code: unknown }).code)
        : "";
    if (code === "42P01") {
      return DEFAULT_POLICY;
    }
    throw e;
  }
}

export function registrationAllowedByPolicy(policy: AppAccessPolicy): boolean {
  if (!policy.withinAccessWindow) {
    return false;
  }
  if (policy.maxUsers != null && policy.currentUserCount >= policy.maxUsers) {
    return false;
  }
  return true;
}
