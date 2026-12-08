import { redirect } from "next/navigation";

/** Legacy URL from an older sidebar; product hierarchy now lives on the main list page. */
export default function LegacyProductLruRedirect() {
  redirect("/home/masters/product");
}
