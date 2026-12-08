import nodemailer from "nodemailer";

/**
 * Real inbox delivery — set in `.env.local` (then restart `npm run dev`):
 *
 * Gmail:
 *   SMTP_HOST=smtp.gmail.com
 *   SMTP_PORT=587
 *   SMTP_SECURE=false
 *   SMTP_USER=you@gmail.com
 *   SMTP_PASSWORD=<16-char App Password — Google Account → Security → App passwords>
 *   SMTP_FROM="TraceBar <you@gmail.com>"
 *
 * Outlook.com / Hotmail / Live:
 *   SMTP_HOST=smtp-mail.outlook.com
 *   SMTP_PORT=587
 *   SMTP_SECURE=false
 *   SMTP_USER=you@outlook.com
 *   SMTP_PASSWORD=<Microsoft app password if 2FA is on — see Microsoft account security>
 *   SMTP_FROM="TraceBar <you@outlook.com>"
 *
 * Microsoft 365 (work/school) — only if your admin allows SMTP AUTH for your mailbox:
 *   SMTP_HOST=smtp.office365.com
 *   SMTP_PORT=587
 *   SMTP_SECURE=false
 *
 * Optional dev test inbox (non-production): PASSWORD_RESET_ETHEREAL_DEV=1
 *
 * If the user’s mailbox is Outlook / Hotmail / Microsoft 365 and the message “never arrives”, it is often in
 * **Junk Email**, the **Other** tab (Focused Inbox), or delayed a few minutes — especially when the app sends via Gmail SMTP.
 */
function isEtherealDevEnabled(): boolean {
  if (process.env.NODE_ENV === "production") {
    return false;
  }
  const v = process.env.PASSWORD_RESET_ETHEREAL_DEV?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

let etherealCache: {
  transport: nodemailer.Transporter;
  from: string;
} | null = null;

async function getEtherealMailer(): Promise<{
  transport: nodemailer.Transporter;
  from: string;
}> {
  if (etherealCache) {
    return etherealCache;
  }
  const testAccount = await nodemailer.createTestAccount();
  const transport = nodemailer.createTransport({
    host: "smtp.ethereal.email",
    port: 587,
    secure: false,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });
  etherealCache = {
    transport,
    from: `"TraceBar (dev)" <${testAccount.user}>`,
  };
  console.info("[smtp-mail] Ethereal test account ready (PASSWORD_RESET_ETHEREAL_DEV).");
  return etherealCache;
}

/** True when real SMTP is fully configured (delivers to the user's actual inbox). */
export function isSmtpConfiguredForPasswordReset(): boolean {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.SMTP_FROM?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASSWORD?.trim();
  if (host && from && user && pass) {
    return true;
  }
  return isEtherealDevEnabled();
}

export type SendPasswordResetResult =
  | { ok: true; usedEtherealDev: false }
  | { ok: true; usedEtherealDev: true }
  | { ok: false; message: string };

function isGmailSmtpHost(hostname: string): boolean {
  return hostname.toLowerCase().includes("gmail");
}

/** Outlook.com, Hotmail, Live, or Microsoft 365 SMTP hostnames. */
function isMicrosoftSmtpHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h.includes("outlook") ||
    h.includes("office365") ||
    h.includes("hotmail") ||
    h.includes("live.com") ||
    h.includes("microsoft.com")
  );
}

/** Parse `Name <addr@host>` or bare `addr@host` for comparisons and Reply-To. */
function extractEmailAddress(fromOrUser: string): string {
  const trimmed = fromOrUser.trim();
  const angle = trimmed.match(/<([^>]+)>/);
  if (angle) {
    return angle[1].trim().toLowerCase();
  }
  return trimmed.toLowerCase();
}

function createRealSmtpTransport(): nodemailer.Transporter {
  const host = process.env.SMTP_HOST!.trim();
  const port = Number(process.env.SMTP_PORT ?? "587");
  const secure =
    process.env.SMTP_SECURE === "true" || process.env.SMTP_SECURE === "1" || port === 465;
  const user = process.env.SMTP_USER!.trim();
  const pass = process.env.SMTP_PASSWORD!.trim();

  const lower = host.toLowerCase();
  if (isGmailSmtpHost(lower)) {
    return nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass },
    });
  }

  if (isMicrosoftSmtpHost(lower)) {
    return nodemailer.createTransport({
      host,
      port,
      secure,
      requireTLS: !secure && port === 587,
      auth: { user, pass },
      tls: { minVersion: "TLSv1.2" },
    });
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS: !secure && port === 587,
    auth: { user, pass },
  });
}

export async function sendPasswordResetCodeEmail(
  to: string,
  code: string,
): Promise<SendPasswordResetResult> {
  const subject = "Your TraceBar password verification code";
  const text = `Your verification code is: ${code}

This code expires in 15 minutes.

If you did not try to reset your TraceBar password, you can ignore this email.`;

  const html = `<p>Your verification code is:</p>
<p style="font-size:1.5rem;font-weight:700;letter-spacing:0.25em;font-family:ui-monospace,monospace;">${code}</p>
<p>This code expires in <strong>15 minutes</strong>.</p>
<p style="color:#64748b;font-size:0.9rem;">If you did not try to reset your TraceBar password, you can ignore this email.</p>`;

  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.SMTP_FROM?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASSWORD?.trim();

  if (host && from && user && pass) {
    const lowerHost = host.toLowerCase();
    const fromAddr = extractEmailAddress(from);
    const userAddr = extractEmailAddress(user);
    if (isMicrosoftSmtpHost(lowerHost) && fromAddr !== userAddr) {
      return {
        ok: false,
        message:
          "For Outlook / Microsoft SMTP, SMTP_FROM must use the same email address as SMTP_USER (e.g. SMTP_FROM=\"TraceBar <you@outlook.com>\" with SMTP_USER=you@outlook.com). Microsoft often rejects or drops mail when they differ.",
      };
    }

    try {
      const transport = createRealSmtpTransport();
      const info = await transport.sendMail({
        from,
        to,
        replyTo: user.trim(),
        subject,
        text,
        html,
        headers: {
          "X-Mailer": "TraceBar",
          "Auto-Submitted": "no",
        },
      });
      console.info(
        "[smtp-mail] accepted:",
        { messageId: info.messageId, response: info.response, rejected: info.rejected },
      );
      return { ok: true, usedEtherealDev: false };
    } catch (e: unknown) {
      const raw = e instanceof Error ? e.message : "Failed to send email.";
      const ext = e as { responseCode?: number; code?: string };
      const authFail =
        ext.responseCode === 535 ||
        ext.code === "EAUTH" ||
        /535|BadCredentials|Invalid login|Username and Password not accepted|authentication unsuccessful/i.test(
          raw,
        );

      const gmailAuthFail = isGmailSmtpHost(host) && authFail;
      const microsoftAuthFail = isMicrosoftSmtpHost(host) && authFail;

      let message: string;
      if (gmailAuthFail) {
        message =
          "Gmail rejected the login (535). Use your full email in SMTP_USER. SMTP_PASSWORD must be a 16-character App Password from Google Account → Security → 2-Step Verification → App passwords (not your normal Gmail password). Paste the app password without spaces. Help: https://support.google.com/mail/?p=BadCredentials";
      } else if (microsoftAuthFail) {
        message =
          "Microsoft SMTP rejected the login. Use your full Outlook / Microsoft 365 email in SMTP_USER. With two-step verification on, create an app password: Microsoft account → Security → Advanced security options → App passwords. Use SMTP_HOST=smtp-mail.outlook.com for personal Outlook/Hotmail/Live, or smtp.office365.com for work/school (only if your organization allows SMTP AUTH). Help: https://support.microsoft.com/account-billing/using-app-passwords-with-apps-that-don-t-support-two-step-verification-5896ed9b-4263-e681-128a-a6f2979a7944";
      } else if (/invalid login|authentication failed|535/i.test(raw)) {
        message =
          `${raw} For Gmail use a Google App Password; for Outlook / Microsoft 365 use a Microsoft app password where 2FA is enabled.`;
      } else {
        message = raw;
      }
      console.error("sendPasswordResetCodeEmail (SMTP):", e);
      return { ok: false, message };
    }
  }

  if (isEtherealDevEnabled()) {
    try {
      const { transport, from: etherealFrom } = await getEtherealMailer();
      const info = await transport.sendMail({
        from: etherealFrom,
        to,
        subject,
        text,
        html,
      });
      const previewUrl = nodemailer.getTestMessageUrl(info);
      if (previewUrl) {
        console.info("[password-reset] Open this URL in your browser to read the test email:", previewUrl);
      }
      return { ok: true, usedEtherealDev: true };
    } catch (e) {
      const message = e instanceof Error ? e.message : "Failed to send test email.";
      console.error("sendPasswordResetCodeEmail (Ethereal):", e);
      return { ok: false, message };
    }
  }

  return { ok: false, message: "SMTP_HOST, SMTP_FROM, SMTP_USER, and SMTP_PASSWORD must all be set." };
}
