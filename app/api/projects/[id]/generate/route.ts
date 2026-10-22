import { NextResponse } from "next/server";
import { fail, requireOwnedProject } from "@/lib/auth";
import { db, newId } from "@/lib/db";
import { applyGeneration, generate } from "@/lib/generate";
import { checkLimits, clientIp, costCents, inFlight, PROJECT_BUDGET_CENTS, recordUse } from "@/lib/limits";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST { request } -> Server-Sent Events:
 *   {type:"delta", text}        model output as it streams (for the "building" view)
 *   {type:"done", summary, files, spentCents, usage}
 *   {type:"error", message}
 * Every cheap check happens before the paid call.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const r = await requireOwnedProject(id);
  if (r instanceof NextResponse) return r;
  const { session, project } = r;

  let body: { request?: unknown };
  try { body = await req.json(); } catch { return fail(400, "bad_request", "Send JSON."); }
  const request = typeof body.request === "string" ? body.request.trim() : "";
  if (request.length < 4) return fail(400, "bad_request", "Describe what you want in a sentence or more.");
  if (request.length > 4000) return fail(400, "bad_request", "Keep each request under 4000 characters.");

  if (project.spentCents >= PROJECT_BUDGET_CENTS) {
    return fail(402, "project_budget", `This project has used its free budget ($${(PROJECT_BUDGET_CENTS / 100).toFixed(2)}). Start a new project.`);
  }
  const ip = clientIp(req.headers);
  const lim = await checkLimits({ userId: session.userId, ip });
  if (!lim.ok) return fail(429, lim.code, lim.message);
  if (inFlight.has(id)) return fail(409, "in_flight", "A generation is already running for this project.");
  inFlight.add(id);

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
      try {
        await recordUse({ userId: session.userId, ip });
        const history = await db().listMessages(id, 16);
        const result = await generate({
          files: project.files,
          history,
          request,
          onText: (delta) => send({ type: "delta", text: delta }),
        });

        if (result.stopReason === "refusal") throw new Error("The model declined this request.");
        if (result.stopReason === "max_tokens") throw new Error("The app got too large for one generation. Ask for a smaller change.");
        if (!Object.keys(result.parsed.files).length && !result.parsed.deletes.length) {
          throw new Error(result.parsed.summary || "No files came back. Try rephrasing.");
        }

        const files = applyGeneration(project.files, result.parsed);
        const cents = costCents(result.usage);
        const spentCents = project.spentCents + cents;
        const now = new Date().toISOString();
        await db().updateProject(id, { files, spentCents, updatedAt: now });
        await db().addMessage({ id: newId("m"), projectId: id, role: "user", content: request, createdAt: now });
        await db().addMessage({ id: newId("m"), projectId: id, role: "assistant", content: result.parsed.summary || "Updated the app.", createdAt: now });
        console.log(`[generate] ${id} files=${Object.keys(result.parsed.files).length} tokens in=${result.usage.input} cache_read=${result.usage.cacheRead} cache_write=${result.usage.cacheWrite} out=${result.usage.output} cost=${cents}c`);

        send({ type: "done", summary: result.parsed.summary, files, spentCents, usage: result.usage });
      } catch (e) {
        console.error("[generate]", e);
        send({ type: "error", message: e instanceof Error ? e.message : "Generation failed." });
      } finally {
        inFlight.delete(id);
        controller.close();
      }
    },
    cancel() { inFlight.delete(id); },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
