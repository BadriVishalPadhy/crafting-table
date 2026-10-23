import { NextResponse } from "next/server";
import { fail, requireOwnedProject } from "@/lib/auth";
import { db, type Files } from "@/lib/db";
import { MAX_FILE_CHARS, MAX_FILES, MAX_PROJECT_CHARS, normalizePath, projectChars, PROTECTED } from "@/lib/generate";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const r = await requireOwnedProject(id);
  if (r instanceof NextResponse) return r;
  const messages = await db().listMessages(id);
  return NextResponse.json({ ok: true, project: r.project, messages }, { headers: { "Cache-Control": "no-store" } });
}

/** Manual edits from the code editor, or a rename. Files are validated the same way as generated ones. */
export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const r = await requireOwnedProject(id);
  if (r instanceof NextResponse) return r;

  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > 2_000_000) return fail(413, "too_large", "Project is too large to save.");
  let body: { name?: unknown; files?: unknown };
  try { body = await req.json(); } catch { return fail(400, "bad_request", "Send JSON."); }

  const patch: { name?: string; files?: Files; updatedAt: string } = { updatedAt: new Date().toISOString() };
  if (typeof body.name === "string") {
    const name = body.name.trim().slice(0, 60);
    if (name.length < 1) return fail(400, "bad_name", "Name cannot be empty.");
    patch.name = name;
  }
  if (body.files && typeof body.files === "object") {
    const files: Files = {};
    for (const [p, code] of Object.entries(body.files as Record<string, unknown>)) {
      const path = normalizePath(p);
      if (!path || PROTECTED.has(path) || typeof code !== "string") return fail(400, "bad_file", `Invalid file: ${p}`);
      if (code.length > MAX_FILE_CHARS) return fail(400, "bad_file", `${path} is too large.`);
      files[path] = code;
    }
    if (!files["/App.tsx"]) return fail(400, "bad_file", "/App.tsx is required.");
    if (Object.keys(files).length > MAX_FILES) return fail(400, "bad_file", `Too many files (max ${MAX_FILES}).`);
    if (projectChars(files) > MAX_PROJECT_CHARS) return fail(413, "project_too_large", `Project is over ${Math.round(MAX_PROJECT_CHARS / 1000)}k characters. Remove or shrink a file.`);
    patch.files = files;
  }
  await db().updateProject(id, patch);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const r = await requireOwnedProject(id);
  if (r instanceof NextResponse) return r;
  await db().deleteProject(id);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
