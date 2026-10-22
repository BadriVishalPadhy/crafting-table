import { NextResponse } from "next/server";
import { db, type Project } from "./db";
import { getSession, type Session } from "./session";

export function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function requireUser(): Promise<Session | NextResponse> {
  const s = await getSession();
  return s ?? fail(401, "no_session", "Sign in with GitHub first.");
}

export async function requireOwnedProject(projectId: string): Promise<{ session: Session; project: Project } | NextResponse> {
  const s = await getSession();
  if (!s) return fail(401, "no_session", "Sign in with GitHub first.");
  const project = await db().getProject(projectId);
  if (!project || project.ownerId !== s.userId) return fail(404, "no_project", "Project not found.");
  return { session: s, project };
}
