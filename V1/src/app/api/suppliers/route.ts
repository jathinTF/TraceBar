import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

type SupplierRow = {
  id: string;
  name: string;
  contact_person: string | null;
  contact_number: string | null;
  email: string | null;
  city: string | null;
  country: string | null;
};

export async function GET() {
  try {
    const result = await pool.query<SupplierRow>(
      `SELECT id, name, contact_person, contact_number, email, city, country
       FROM supplier
       ORDER BY name ASC`,
    );
    return NextResponse.json({ suppliers: result.rows }, { status: 200 });
  } catch (error) {
    console.error("GET /api/suppliers:", error);
    return NextResponse.json(
      { message: "Could not load suppliers." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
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
      return NextResponse.json({ message: "Supplier name is required." }, { status: 400 });
    }

    const result = await pool.query<{ id: string }>(
      `INSERT INTO supplier (name, contact_person, contact_number, email, address, city, country)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        name,
        body.contactPerson?.trim() || null,
        body.contactNumber?.trim() || null,
        body.email?.trim().toLowerCase() || null,
        body.address?.trim() || null,
        body.city?.trim() || null,
        body.country?.trim() || null,
      ],
    );

    return NextResponse.json({ id: result.rows[0].id }, { status: 201 });
  } catch (error) {
    console.error("POST /api/suppliers:", error);
    return NextResponse.json(
      { message: "Could not save supplier." },
      { status: 500 },
    );
  }
}
