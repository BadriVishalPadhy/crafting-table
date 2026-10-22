import { NextResponse } from "next/server";
import { fail, requireUser } from "@/lib/auth";
import { db, newId } from "@/lib/db";
import { clientIp, USER_DAILY_PROJECTS } from "@/lib/limits";
import { starterFiles } from "@/lib/template";
import { verifyTurnstile } from "@/lib/turnstile";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = await requireUser();
  if (s instanceof NextResponse) return s;
  const projects = await db().listProjects(s.userId);
  return NextResponse.json({ ok: true, projects: projects.map((p) => ({ id: p.id, name: p.name, publishedSlug: p.publishedSlug, updatedAt: p.updatedAt })) }, { headers: { "Cache-Control": "no-store" } });
}

/** Create an empty project. The first chat message in the builder does the real generation. */
export async function POST(req: Request) {
  const s = await requireUser();
  if (s instanceof NextResponse) return s;

  let body: { name?: unknown; turnstileToken?: unknown };
  try { body = await req.json(); } catch { body = {}; }
  const name = (typeof body.name === "string" ? body.name.trim().slice(0, 60) : "") || "Untitled app";

  const bot = await verifyTurnstile(body.turnstileToken, clientIp(req.headers));
  if (!bot.ok) return fail(403, "bot_check", bot.reason);

  const midnight = new Date(); midnight.setUTCHours(0, 0, 0, 0);
  if ((await db().countProjectsSince(s.userId, midnight)) >= USER_DAILY_PROJECTS) {
    return fail(429, "project_cap", `You can start ${USER_DAILY_PROJECTS} projects a day. Edit an existing one instead.`);
  }

  const now = new Date().toISOString();
  const project = { id: newId("p"), ownerId: s.userId, name, files: starterFiles(name), publishedSlug: null, spentCents: 0, createdAt: now, updatedAt: now };
  await db().createProject(project);
  return NextResponse.json({ ok: true, project }, { headers: { "Cache-Control": "no-store" } });
}
