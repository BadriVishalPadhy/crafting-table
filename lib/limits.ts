import { createHash } from "node:crypto";
import { db } from "./db";

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
};

/**
 * Public, free to try: every knob below is a hard stop before a paid call.
 * Counters are reserved atomically (one upsert with the limit in its WHERE clause) before the
 * model is called, so parallel requests cannot all slip under a cap. The reservation books the
 * worst-case cost of one generation; the real cost replaces it when the call finishes.
 */
export const DAILY_GENERATION_CAP = num(process.env.DAILY_GENERATION_CAP, 400);   // whole site, per UTC day
export const DAILY_BUDGET_CENTS = num(process.env.DAILY_BUDGET_CENTS, 1500);      // whole site, per UTC day, in cents
export const USER_HOURLY_GENERATIONS = num(process.env.USER_HOURLY_GENERATIONS, 20);
export const IP_HOURLY_GENERATIONS = num(process.env.IP_HOURLY_GENERATIONS, 30);
export const USER_DAILY_PROJECTS = num(process.env.USER_DAILY_PROJECTS, 15);
export const PROJECT_BUDGET_CENTS = num(process.env.PROJECT_BUDGET_CENTS, 100);   // per project, lifetime

/** Worst case for one call given MAX_PROJECT_CHARS of input and max_tokens of output; see costCents. */
export const EST_GENERATION_CENTS = 25;

const NO_LIMIT = { n: 1_000_000_000, cents: 1_000_000_000 };

/**
 * Behind Render, True-Client-IP is set at the edge and cannot be supplied by the client, while
 * X-Forwarded-For keeps whatever the client sent and gets the real address appended. So: trusted
 * single-value headers first, then the LAST hop of X-Forwarded-For, never the first.
 */
export function clientIp(headers: Headers): string {
  if (process.env.TRUST_PROXY === "1") {
    const tci = headers.get("true-client-ip");
    if (tci) return tci.trim();
    const cf = headers.get("cf-connecting-ip");
    if (cf) return cf.trim();
    const xff = headers.get("x-forwarded-for");
    if (xff) {
      const hops = xff.split(",").map((s) => s.trim()).filter(Boolean);
      if (hops.length) return hops[hops.length - 1];
    }
  }
  return "local";
}

export function hashKey(key: string): string {
  const salt = process.env.IP_HASH_SALT ?? "crafting-table";
  return createHash("sha256").update(`${salt}:${key}`).digest("hex").slice(0, 32);
}

export interface Reservation { dayKey: string; userKey: string; ipKey: string; estCents: number }

function keys(input: { userId: string; ip: string }) {
  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  const hour = Math.floor(now / 3_600_000);
  return {
    dayKey: `day:${day}`,
    userKey: `u:${hashKey(input.userId)}:${hour}`,
    ipKey: `ip:${hashKey(input.ip)}:${hour}`,
    dayExp: new Date(now + 2 * 86_400_000),
    hourExp: new Date(now + 2 * 3_600_000),
  };
}

/** Reserve one generation across all caps. Either every counter is bumped or none is. */
export async function reserveGeneration(input: { userId: string; ip: string }): Promise<{ ok: true; reservation: Reservation } | { ok: false; code: string; message: string }> {
  const store = db();
  const k = keys(input);
  const est = EST_GENERATION_CENTS;

  if (!(await store.bumpQuota(k.dayKey, { n: 1, cents: est }, { n: DAILY_GENERATION_CAP, cents: DAILY_BUDGET_CENTS }, k.dayExp))) {
    return { ok: false, code: "daily_cap", message: "Today's free generations are used up. Come back tomorrow." };
  }
  if (!(await store.bumpQuota(k.userKey, { n: 1, cents: 0 }, { n: USER_HOURLY_GENERATIONS, cents: NO_LIMIT.cents }, k.hourExp))) {
    await store.bumpQuota(k.dayKey, { n: -1, cents: -est }, NO_LIMIT, k.dayExp);
    return { ok: false, code: "user_limit", message: "You have hit this hour's limit. Try again in a bit." };
  }
  if (!(await store.bumpQuota(k.ipKey, { n: 1, cents: 0 }, { n: IP_HOURLY_GENERATIONS, cents: NO_LIMIT.cents }, k.hourExp))) {
    await Promise.all([
      store.bumpQuota(k.dayKey, { n: -1, cents: -est }, NO_LIMIT, k.dayExp),
      store.bumpQuota(k.userKey, { n: -1, cents: 0 }, NO_LIMIT, k.hourExp),
    ]);
    return { ok: false, code: "ip_limit", message: "Too many generations from this network. Try again in an hour." };
  }
  return { ok: true, reservation: { dayKey: k.dayKey, userKey: k.userKey, ipKey: k.ipKey, estCents: est } };
}

/** Replace the booked estimate with what the call actually cost. Pass 0 when nothing was billed. */
export async function settleGeneration(r: Reservation, actualCents: number): Promise<void> {
  const delta = actualCents - r.estCents;
  if (delta === 0) return;
  await db().bumpQuota(r.dayKey, { n: 0, cents: delta }, NO_LIMIT, new Date(Date.now() + 2 * 86_400_000));
}

/** Sonnet 5.5 list prices, cents, for the per-project meter. */
export function costCents(u: { input: number; cacheRead: number; cacheWrite: number; output: number }): number {
  const dollars = (u.input * 2 + u.cacheRead * 0.2 + u.cacheWrite * 2.5 + u.output * 10) / 1_000_000;
  return Math.ceil(dollars * 100);
}

/** In-flight set so one project cannot run two generations at once. */
const g = globalThis as unknown as { __inFlight?: Set<string> };
export const inFlight = (g.__inFlight ??= new Set<string>());
