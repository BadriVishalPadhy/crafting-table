import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { fail, requireOwnedProject } from "@/lib/auth";
import { db, newId } from "@/lib/db";
import { applyGeneration, generate, MAX_PROJECT_CHARS, projectChars } from "@/lib/generate";
import { clientIp, costCents, inFlight, PROJECT_BUDGET_CENTS, reserveGeneration, settleGeneration } from "@/lib/limits";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST { request } -> Server-Sent Events:
 *   {type:"delta", text}        model output as it streams (for the "building" view)
 *   {type:"done", summary, files, spentCents, usage}
 *   {type:"error", message}
 * Every cheap check happens before the paid call, and the quota is reserved atomically before it too.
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
  if (projectChars(project.files) > MAX_PROJECT_CHARS) {
    return fail(413, "project_too_large", "This project is too large to send to the model. Remove or shrink some files in the code view first.");
  }
  if (inFlight.has(id)) return fail(409, "in_flight", "A generation is already running for this project.");

  const ip = clientIp(req.headers);
  const reserved = await reserveGeneration({ userId: session.userId, ip });
  if (!reserved.ok) return fail(429, reserved.code, reserved.message);
  const { reservation } = reserved;
  inFlight.add(id);

  const encoder = new TextEncoder();
  const abort = new AbortController();
  let closed = false;
  const stream = new ReadableStream({
    async start(controller) {
      // After the client goes away, enqueue/close throw; swallow them so the paid call still gets saved.
      const send = (e: unknown) => { if (closed) return; try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`)); } catch { closed = true; } };
      let settledCents: number | null = null;
      try {
        const history = await db().listMessages(id, 16);
        const result = await generate({
          files: project.files,
          history,
          request,
          onText: (delta) => send({ type: "delta", text: delta }),
          signal: abort.signal,
        });
        const cents = costCents(result.usage);
        settledCents = cents;

        if (result.stopReason === "refusal") throw new Error("The model declined this request.");
        if (result.stopReason === "max_tokens") throw new Error("The app got too large for one generation. Ask for a smaller change.");
        if (!Object.keys(result.parsed.files).length && !result.parsed.deletes.length) {
          throw new Error(result.parsed.summary || "No files came back. Try rephrasing.");
        }

        const files = applyGeneration(project.files, result.parsed);
        const spentCents = project.spentCents + cents;
        const now = new Date().toISOString();
        await db().updateProject(id, { files, spentCents, updatedAt: now });
        await db().addMessage({ id: newId("m"), projectId: id, role: "user", content: request, createdAt: now });
        await db().addMessage({ id: newId("m"), projectId: id, role: "assistant", content: result.parsed.summary || "Updated the app.", createdAt: now });
        console.log(`[generate] ${id} files=${Object.keys(result.parsed.files).length} tokens in=${result.usage.input} cache_read=${result.usage.cacheRead} cache_write=${result.usage.cacheWrite} out=${result.usage.output} cost=${cents}c`);

        send({ type: "done", summary: result.parsed.summary, files, spentCents, usage: result.usage });
      } catch (e) {
        console.error("[generate]", e);
        // A rejected request (4xx/5xx from the API) billed nothing; an abort or a mid-stream
        // failure keeps the worst-case estimate booked, which is the safe direction.
        if (e instanceof Anthropic.APIError) settledCents = 0;
        send({ type: "error", message: publicMessage(e) });
      } finally {
        inFlight.delete(id);
        if (settledCents !== null) await settleGeneration(reservation, settledCents).catch((err) => console.error("[generate] settle", err));
        if (!closed) { closed = true; try { controller.close(); } catch { /* already closed */ } }
      }
    },
    cancel() {
      closed = true;
      abort.abort();
      inFlight.delete(id);
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}

/** Only our own messages reach the browser; SDK and database errors are logged, not shown. */
function publicMessage(e: unknown): string {
  if (e instanceof Anthropic.APIError) {
    if (e.status === 429 || e.status === 529) return "The model is busy right now. Try again in a minute.";
    if (e.status === 400) return "The request was too large for the model. Ask for a smaller change or start a new project.";
    return "The model service returned an error. Try again shortly.";
  }
  if (e instanceof Error && e.name === "AbortError") return "Generation was cancelled.";
  if (e instanceof Error && /^(The |No files|Too many files)/.test(e.message)) return e.message;
  return "Generation failed. Try again.";
}
