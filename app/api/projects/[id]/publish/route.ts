import { NextResponse } from "next/server";
import { requireOwnedProject } from "@/lib/auth";
import { db } from "@/lib/db";
import { siteUrl } from "@/lib/github-oauth";

export const dynamic = "force-dynamic";

/** Snapshot the current files to a public slug. Republishing reuses the project's slug. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const r = await requireOwnedProject(id);
  if (r instanceof NextResponse) return r;
  const { session, project } = r;

  const slug = project.publishedSlug ?? crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  const now = new Date().toISOString();
  await db().upsertPublish({ slug, projectId: project.id, ownerId: session.userId, name: project.name, files: project.files, publishedAt: now });
  await db().updateProject(project.id, { publishedSlug: slug, updatedAt: now });
  return NextResponse.json({ ok: true, slug, url: `${siteUrl()}/p/${slug}` }, { headers: { "Cache-Control": "no-store" } });
}
