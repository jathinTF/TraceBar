/** Use Secure cookies only over HTTPS (portable batch runs on http://localhost). */
export function sessionCookieSecure(): boolean {
  return process.env.TRACEBAR_COOKIE_SECURE === "1";
}
