import { createHash } from "node:crypto";
import { db } from "./db";

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
};

/** Public, free to try: every knob below is a hard stop before a paid call. */
export const DAILY_GENERATION_CAP = num(process.env.DAILY_GENERATION_CAP, 400);   // whole site, per UTC day
export const USER_HOURLY_GENERATIONS = num(process.env.USER_HOURLY_GENERATIONS, 20);
export const IP_HOURLY_GENERATIONS = num(process.env.IP_HOURLY_GENERATIONS, 30);
export const USER_DAILY_PROJECTS = num(process.env.USER_DAILY_PROJECTS, 15);
export const PROJECT_BUDGET_CENTS = num(process.env.PROJECT_BUDGET_CENTS, 100);   // per project, lifetime

export function clientIp(headers: Headers): string {
  if (process.env.TRUST_PROXY === "1") {
    const xff = headers.get("x-forwarded-for");
    if (xff) return xff.split(",")[0].trim();
    const cf = headers.get("cf-connecting-ip");
    if (cf) return cf;
  }
  return "local";
}

export function hashKey(key: string): string {
  const salt = process.env.IP_HASH_SALT ?? "glint";
  return createHash("sha256").update(`${salt}:${key}`).digest("hex").slice(0, 32);
}

export async function checkLimits(input: { userId: string; ip: string }): Promise<{ ok: true } | { ok: false; code: string; message: string }> {
  const store = db();
  const hourAgo = new Date(Date.now() - 3_600_000);
  const midnight = new Date(); midnight.setUTCHours(0, 0, 0, 0);

  if ((await store.countGenerationsSince(midnight)) >= DAILY_GENERATION_CAP) {
    return { ok: false, code: "daily_cap", message: "Today's free generations are used up. Come back tomorrow." };
  }
  if ((await store.countIpHitsSince(hashKey(`u:${input.userId}`), hourAgo)) >= USER_HOURLY_GENERATIONS) {
    return { ok: false, code: "user_limit", message: "You have hit this hour's limit. Try again in a bit." };
  }
  if ((await store.countIpHitsSince(hashKey(`ip:${input.ip}`), hourAgo)) >= IP_HOURLY_GENERATIONS) {
    return { ok: false, code: "ip_limit", message: "Too many generations from this network. Try again in an hour." };
  }
  return { ok: true };
}

export async function recordUse(input: { userId: string; ip: string }): Promise<void> {
  const now = new Date();
  const store = db();
  await Promise.all([
    store.recordIpHit(hashKey(`u:${input.userId}`), now),
    store.recordIpHit(hashKey(`ip:${input.ip}`), now),
    store.recordGeneration(now),
  ]);
}

/** Sonnet 5.5 list prices, cents, for the per-project meter. */
export function costCents(u: { input: number; cacheRead: number; cacheWrite: number; output: number }): number {
  const dollars = (u.input * 2 + u.cacheRead * 0.2 + u.cacheWrite * 2.5 + u.output * 10) / 1_000_000;
  return Math.ceil(dollars * 100);
}

/** In-flight set so one project cannot run two generations at once. */
const g = globalThis as unknown as { __inFlight?: Set<string> };
export const inFlight = (g.__inFlight ??= new Set<string>());
