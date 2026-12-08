import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { sessionCookieSecure } from "@/lib/cookie-secure";
import { SESSION_COOKIE_NAME } from "@/lib/session";

export async function POST() {
  const cookieStore = await cookies();
  cookieStore.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    path: "/",
    maxAge: 0,
    httpOnly: true,
    sameSite: "lax",
    secure: sessionCookieSecure(),
  });
  return NextResponse.json({ ok: true });
}
