import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exchangeCode, siteUrl } from "@/lib/github-oauth";
import { setSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expected = jar.get("craftingtable_oauth_state")?.value;
  jar.delete("craftingtable_oauth_state");

  if (!code || !state || !expected || state !== expected) {
    return NextResponse.redirect(`${siteUrl()}/?error=oauth_state`);
  }
  try {
    const gh = await exchangeCode(code);
    const user = {
      id: `gh_${gh.id}`,
      login: gh.login,
      name: gh.name,
      avatarUrl: gh.avatar_url,
      createdAt: new Date().toISOString(),
    };
    await db().upsertUser(user);
    await setSession({ userId: user.id, login: user.login, avatarUrl: user.avatarUrl });
    return NextResponse.redirect(`${siteUrl()}/projects`);
  } catch (e) {
    console.error("[oauth] callback", e);
    return NextResponse.redirect(`${siteUrl()}/?error=oauth_failed`);
  }
}
