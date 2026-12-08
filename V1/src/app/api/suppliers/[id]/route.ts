import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isUuid, pgFkViolation } from "@/lib/id-validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid supplier id." }, { status: 400 });
  }
  try {
    const result = await pool.query(
      `SELECT id, name, contact_person, contact_number, email, address, city, country,
              created_at, updated_at
       FROM supplier WHERE id = $1`,
      [id],
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Supplier not found." }, { status: 404 });
    }
    return NextResponse.json(result.rows[0], { status: 200 });
  } catch (error) {
    console.error("GET /api/suppliers/[id]:", error);
    return NextResponse.json({ message: "Could not load supplier." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid supplier id." }, { status: 400 });
  }
  try {
    const body = (await request.json()) as {
      name?: string;
      contactPerson?: string;
      contactNumber?: string;
      email?: string;
      address?: string;
      city?: string;
      country?: string;
    };
    const name = body.name?.trim();
    if (!name) {
      return NextResponse.json({ message: "Name is required." }, { status: 400 });
    }
    const result = await pool.query(
      `UPDATE supplier SET
        name = $1,
        contact_person = $2,
        contact_number = $3,
        email = $4,
        address = $5,
        city = $6,
        country = $7
       WHERE id = $8
       RETURNING id, name, contact_person, contact_number, email, address, city, country`,
      [
        name,
        body.contactPerson?.trim() || null,
        body.contactNumber?.trim() || null,
        body.email?.trim().toLowerCase() || null,
        body.address?.trim() || null,
        body.city?.trim() || null,
        body.country?.trim() || null,
        id,
      ],
    );
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Supplier not found." }, { status: 404 });
    }
    return NextResponse.json(result.rows[0], { status: 200 });
  } catch (error) {
    console.error("PATCH /api/suppliers/[id]:", error);
    return NextResponse.json({ message: "Could not update supplier." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ message: "Invalid supplier id." }, { status: 400 });
  }
  try {
    const result = await pool.query(`DELETE FROM supplier WHERE id = $1 RETURNING id`, [id]);
    if (result.rowCount === 0) {
      return NextResponse.json({ message: "Supplier not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    if (pgFkViolation(error)) {
      return NextResponse.json(
        {
          message:
            "Cannot delete this supplier while receipts or related records still reference it.",
        },
        { status: 409 },
      );
    }
    console.error("DELETE /api/suppliers/[id]:", error);
    return NextResponse.json({ message: "Could not delete supplier." }, { status: 500 });
  }
}
