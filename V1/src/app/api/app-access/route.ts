import { NextResponse } from "next/server";
import { getAppAccessPolicy, registrationAllowedByPolicy } from "@/lib/app-access";

/** Public: used by login / register pages for limits and subscription window. */
export async function GET() {
  try {
    const policy = await getAppAccessPolicy();
    return NextResponse.json({
      withinAccessWindow: policy.withinAccessWindow,
      accessStartDate: policy.accessStartDate,
      accessEndDate: policy.accessEndDate,
      maxUsers: policy.maxUsers,
      currentUserCount: policy.currentUserCount,
      registrationAllowed: registrationAllowedByPolicy(policy),
    });
  } catch (error) {
    console.error("GET /api/app-access:", error);
    return NextResponse.json(
      { message: "Unable to load application settings." },
      { status: 500 },
    );
  }
}
