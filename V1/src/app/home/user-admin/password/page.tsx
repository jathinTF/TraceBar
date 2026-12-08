import { redirect } from "next/navigation";

/** Password reset moved to public forgot-password; keep URL for old links. */
export default function UserAdminPasswordRedirectPage() {
  redirect("/forgot-password");
}
