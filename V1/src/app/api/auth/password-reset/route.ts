import { randomInt, timingSafeEqual } from "node:crypto";
import { hash } from "bcryptjs";
import { NextResponse } from "next/server";
import { hashAdminPasswordResetOtp } from "@/lib/admin-password-reset-otp";
import { pool } from "@/lib/db";
import { isSmtpConfiguredForPasswordReset, sendPasswordResetCodeEmail } from "@/lib/smtp-mail";
import { createPasswordResetToken, parsePasswordResetToken } from "@/lib/session";

const OTP_TTL_MS = 15 * 60 * 1000;
const RESET_TOKEN_SEC = 15 * 60;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizeOtpCode(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, "hex");
    const bb = Buffer.from(b, "hex");
    if (ba.length !== bb.length) {
      return false;
    }
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

type Body = {
  step?: string;
  email?: string;
  code?: string;
  resetToken?: string;
  password?: string;
  confirmPassword?: string;
};

/** Public forgot-password flow (no login required). */
export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ message: "Invalid JSON body." }, { status: 400 });
  }

  const step = body.step?.trim();
  if (step === "request") {
    const email = normalizeEmail(body.email ?? "");
    if (!email || !email.includes("@")) {
      return NextResponse.json({ message: "Enter a valid email address." }, { status: 400 });
    }

    try {
      const user = await pool.query<{ id: string }>(
        `SELECT id FROM users WHERE email = $1 AND is_active = TRUE LIMIT 1`,
        [email],
      );
      if (user.rowCount === 0) {
        return NextResponse.json({
          ok: true,
          issued: false,
          message:
            "No active account uses that email. Check the spelling or ask your administrator for access.",
        });
      }

      if (!isSmtpConfiguredForPasswordReset()) {
        return NextResponse.json(
          {
            message:
              "Email is not configured. Add SMTP_USER, SMTP_PASSWORD, and SMTP_FROM to `.env.local` (see the Gmail block there), or set PASSWORD_RESET_ETHEREAL_DEV=1 for development. Restart the dev server after saving.",
          },
          { status: 503 },
        );
      }

      const code = String(randomInt(100000, 1000000));
      const codeHash = hashAdminPasswordResetOtp(email, code);
      const expiresAt = new Date(Date.now() + OTP_TTL_MS);

      await pool.query(`DELETE FROM admin_password_reset_otp WHERE email_normalized = $1`, [email]);
      await pool.query(
        `INSERT INTO admin_password_reset_otp (email_normalized, user_id, code_hash, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [email, user.rows[0].id, codeHash, expiresAt.toISOString()],
      );

      const sent = await sendPasswordResetCodeEmail(email, code);
      if (!sent.ok) {
        await pool.query(`DELETE FROM admin_password_reset_otp WHERE email_normalized = $1`, [email]);
        return NextResponse.json(
          {
            message:
              sent.message ||
              "Could not send the verification email. Check SMTP settings on the server, or try again later.",
          },
          { status: 502 },
        );
      }

      if (sent.usedEtherealDev) {
        console.info("[password-reset] Dev mode: verification mail sent via Ethereal (see preview URL above).");
      } else {
        console.info("[password-reset] Verification code emailed to", email);
      }

      return NextResponse.json({
        ok: true,
        issued: true,
        emailSent: true,
        usedEtherealDev: sent.usedEtherealDev,
        message: sent.usedEtherealDev
          ? "A test email was sent. Open the preview link in the terminal where the app is running to read the code (development only)."
          : "We sent a verification code to your email. It expires in 15 minutes.",
      });
    } catch (error) {
      console.error("POST /api/auth/password-reset request:", error);
      const msg =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "42P01"
          ? "Database is missing table admin_password_reset_otp. Run database/migration-admin-password-reset-otp.sql."
          : "Could not start verification.";
      return NextResponse.json({ message: msg }, { status: 500 });
    }
  }

  if (step === "verify") {
    const email = normalizeEmail(body.email ?? "");
    const code = normalizeOtpCode(body.code ?? "");
    if (!email) {
      return NextResponse.json({ message: "Email is required." }, { status: 400 });
    }
    if (code.length !== 6) {
      return NextResponse.json(
        { message: "Enter the 6-digit verification code." },
        { status: 400 },
      );
    }

    try {
      const row = await pool.query<{ id: string; code_hash: string }>(
        `SELECT id, code_hash FROM admin_password_reset_otp
         WHERE email_normalized = $1 AND expires_at > NOW()
         ORDER BY created_at DESC
         LIMIT 1`,
        [email],
      );
      if (row.rowCount === 0) {
        return NextResponse.json(
          { message: "Invalid or expired verification code. Request a new code from step 1." },
          { status: 400 },
        );
      }

      const expectedHash = hashAdminPasswordResetOtp(email, code);
      if (!safeEqualHex(expectedHash, row.rows[0].code_hash)) {
        return NextResponse.json({ message: "Invalid verification code." }, { status: 400 });
      }

      const uid = await pool.query<{ id: string }>(
        `SELECT id FROM users WHERE email = $1 AND is_active = TRUE LIMIT 1`,
        [email],
      );
      if (uid.rowCount === 0) {
        return NextResponse.json({ message: "User no longer exists for that email." }, { status: 400 });
      }

      await pool.query(`DELETE FROM admin_password_reset_otp WHERE id = $1`, [row.rows[0].id]);

      const resetToken = createPasswordResetToken(uid.rows[0].id, RESET_TOKEN_SEC);
      return NextResponse.json({ ok: true, resetToken });
    } catch (error) {
      console.error("POST /api/auth/password-reset verify:", error);
      return NextResponse.json({ message: "Could not verify code." }, { status: 500 });
    }
  }

  if (step === "confirm") {
    const resetToken = String(body.resetToken ?? "").trim();
    const password = String(body.password ?? "");
    const confirmPassword = String(body.confirmPassword ?? "");
    if (!resetToken) {
      return NextResponse.json({ message: "Missing reset token. Complete step 2 first." }, { status: 400 });
    }
    const parsed = parsePasswordResetToken(resetToken);
    if (!parsed) {
      return NextResponse.json(
        { message: "Reset session expired. Start again from step 1." },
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

    try {
      const passwordHash = await hash(password, 10);
      const upd = await pool.query(
        `UPDATE users SET password_hash = $1, updated_at = NOW()
         WHERE id = $2 AND is_active = TRUE`,
        [passwordHash, parsed.uid],
      );
      if (upd.rowCount === 0) {
        return NextResponse.json({ message: "User not found or inactive." }, { status: 400 });
      }

      return NextResponse.json({ ok: true, message: "Password updated successfully." });
    } catch (error) {
      console.error("POST /api/auth/password-reset confirm:", error);
      return NextResponse.json({ message: "Could not update password." }, { status: 500 });
    }
  }

  return NextResponse.json(
    { message: "Unknown step. Use request, verify, or confirm." },
    { status: 400 },
  );
}
