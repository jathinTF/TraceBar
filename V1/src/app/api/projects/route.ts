import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

type ProjectListRow = {
  id: string;
  project_code: string;
  name: string;
  description: string | null;
  status: string;
  created_at: string;
  receipt_count: number;
};

function isMissingRelation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code: string }).code === "42P01";
}

export async function GET() {
  try {
    const result = await pool.query<ProjectListRow>(
      `SELECT p.id,
              p.project_code,
              p.name,
              p.description,
              p.status,
              p.created_at::text AS created_at,
              COUNT(pr.receipt_id)::int AS receipt_count
       FROM project p
       LEFT JOIN project_receipt pr ON pr.project_id = p.id
       GROUP BY p.id
       ORDER BY p.created_at DESC
       LIMIT 300`,
    );
    return NextResponse.json({ projects: result.rows }, { status: 200 });
  } catch (error: unknown) {
    if (isMissingRelation(error)) {
      return NextResponse.json(
        { message: "Project tables are missing. Run: npm run db:project (with .env.local)." },
        { status: 503 },
      );
    }
    console.error("GET /api/projects:", error);
    return NextResponse.json({ message: "Could not load projects." }, { status: 500 });
  }
}

const ALLOWED_STATUS = new Set(["active", "on_hold", "closed"]);

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      description?: string;
      status?: string;
      receiptIds?: unknown;
    };

    const name = body.name?.trim();
    if (!name) {
      return NextResponse.json({ message: "Project name is required." }, { status: 400 });
    }

    let status = body.status?.trim() || "active";
    if (!ALLOWED_STATUS.has(status)) {
      status = "active";
    }

    const description = body.description?.trim() || null;
    const receiptIds = Array.isArray(body.receiptIds)
      ? body.receiptIds.map((x) => String(x).trim()).filter((id) => id.length > 0)
      : [];

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const codeRes = await client.query<{ c: string }>(
        `SELECT 'PRJ-' || nextval('tracebar_project_seq')::text AS c`,
      );
      const projectCode = codeRes.rows[0].c;

      const ins = await client.query<{ id: string; project_code: string }>(
        `INSERT INTO project (project_code, name, description, status)
         VALUES ($1, $2, $3, $4)
         RETURNING id, project_code`,
        [projectCode, name, description, status],
      );
      const projectId = ins.rows[0].id;

      let linked = 0;
      for (const receiptId of receiptIds) {
        const exists = await client.query(`SELECT 1 FROM receipt WHERE id = $1`, [receiptId]);
        if (exists.rowCount === 0) {
          continue;
        }
        const jr = await client.query(
          `INSERT INTO project_receipt (project_id, receipt_id) VALUES ($1, $2)
           ON CONFLICT (project_id, receipt_id) DO NOTHING`,
          [projectId, receiptId],
        );
        linked += jr.rowCount ?? 0;
      }

      await client.query("COMMIT");
      return NextResponse.json(
        { id: projectId, projectCode: ins.rows[0].project_code, linkedReceipts: linked },
        { status: 201 },
      );
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (error: unknown) {
    if (isMissingRelation(error)) {
      return NextResponse.json(
        { message: "Project tables are missing. Run: npm run db:project (with .env.local)." },
        { status: 503 },
      );
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: string }).code === "23505"
    ) {
      return NextResponse.json({ message: "Project code collision. Retry save." }, { status: 409 });
    }
    console.error("POST /api/projects:", error);
    return NextResponse.json({ message: "Could not save project." }, { status: 500 });
  }
}
