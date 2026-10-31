import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { authorizeUrl, githubConfigured } from "@/lib/github-oauth";

export const dynamic = "force-dynamic";

/** Start the GitHub OAuth flow. State is a random value pinned in a short-lived cookie. */
export async function GET() {
  if (!githubConfigured()) {
    return NextResponse.json({ ok: false, code: "not_configured", message: "GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET are not set." }, { status: 503 });
  }
  const state = crypto.randomUUID().replace(/-/g, "");
  const jar = await cookies();
  jar.set("craftingtable_oauth_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  return NextResponse.redirect(authorizeUrl(state));
}
