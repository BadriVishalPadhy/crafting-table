import { NextResponse } from "next/server";
import { siteUrl } from "@/lib/github-oauth";
import { clearSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST() {
  await clearSession();
  return NextResponse.redirect(siteUrl(), { status: 303 });
}
