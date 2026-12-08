-- One-time codes for forgot-password (email + OTP; /api/auth/password-reset).
-- Run after users table exists.

CREATE TABLE IF NOT EXISTS admin_password_reset_otp (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_normalized VARCHAR(255) NOT NULL,
  user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_password_reset_otp_email_created
  ON admin_password_reset_otp (email_normalized, created_at DESC);
