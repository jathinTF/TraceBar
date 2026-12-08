import { NextResponse } from "next/server";
import { getAuthedUser } from "@/lib/auth-api";
import { isManagerUserType } from "@/lib/user-type";
import { pool } from "@/lib/db";
import { isUuid } from "@/lib/id-validation";
import { ensureGatePassApprovalStatus } from "@/lib/ensure-gate-pass-schema";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid id." }, { status: 400 });
  }

  const user = await getAuthedUser();
  if (!user) {
    return NextResponse.json({ message: "Not signed in." }, { status: 401 });
  }
  if (!isManagerUserType(user.userType)) {
    return NextResponse.json({ message: "Managers only." }, { status: 403 });
  }

  let body: { status?: string };
  try {
    body = (await request.json()) as { status?: string };
  } catch {
    return NextResponse.json({ message: "Invalid JSON body." }, { status: 400 });
  }

  const next = body.status?.trim().toLowerCase();
  if (next !== "approved" && next !== "rejected") {
    return NextResponse.json({ message: "status must be approved or rejected." }, { status: 400 });
  }

  try {
    await ensureGatePassApprovalStatus();
    const cur = await pool.query<{ approval_status: string }>(
      `SELECT approval_status FROM gate_pass WHERE id = $1`,
      [id],
    );
    if (cur.rowCount === 0) {
      return NextResponse.json({ message: "Gate pass not found." }, { status: 404 });
    }
    const current = cur.rows[0].approval_status.trim().toLowerCase();
    if (current !== "pending") {
      return NextResponse.json(
        { message: "Only pending gate passes can be approved or rejected." },
        { status: 409 },
      );
    }
    await pool.query(`UPDATE gate_pass SET approval_status = $1 WHERE id = $2`, [next, id]);
    return NextResponse.json({ ok: true, approvalStatus: next }, { status: 200 });
  } catch (error) {
    console.error("PATCH /api/gate-passes/[id]/approval:", error);
    return NextResponse.json({ message: "Could not update approval." }, { status: 500 });
  }
}
