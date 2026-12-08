import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireManagerSession } from "@/lib/require-manager";

type UserRow = {
  id: string;
  username: string | null;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  user_type: string;
  is_active: boolean;
  created_at: Date | string;
};

export async function GET() {
  const gate = await requireManagerSession();
  if (!gate.ok) {
    return gate.response;
  }

  try {
    const result = await pool.query<UserRow>(
      `SELECT id, username, first_name, last_name, full_name, email, user_type, is_active, created_at
       FROM users
       ORDER BY full_name ASC`,
    );
    const users = result.rows.map((row) => ({
      id: row.id,
      username: row.username,
      firstName: row.first_name,
      lastName: row.last_name,
      fullName: row.full_name,
      email: row.email,
      userType: row.user_type,
      isActive: row.is_active,
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    }));
    return NextResponse.json({ users }, { status: 200 });
  } catch (error) {
    console.error("GET /api/users:", error);
    return NextResponse.json(
      { message: "Could not load users." },
      { status: 500 },
    );
  }
}
