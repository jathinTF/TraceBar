import { createHash } from "node:crypto";
import { getSigningSecret } from "@/lib/session";

export function hashAdminPasswordResetOtp(
  emailNormalized: string,
  sixDigitCode: string,
): string {
  const secret = getSigningSecret();
  return createHash("sha256")
    .update(`admin-pwd-otp:v1:${secret}:${emailNormalized}:${sixDigitCode}`)
    .digest("hex");
}
