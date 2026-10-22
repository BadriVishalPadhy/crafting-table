/**
 * Cloudflare Turnstile, verified server-side on project creation.
 * Active when TURNSTILE_SECRET is set (the widget renders when TURNSTILE_SITE_KEY is set; the key is passed from the server at request time).
 * In production with no secret, creation is refused rather than silently unprotected.
 */
export function turnstileEnabled(): boolean {
  return !!process.env.TURNSTILE_SECRET;
}

export async function verifyTurnstile(token: unknown, ip: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") return { ok: false, reason: "Bot check is not configured on the server." };
    return { ok: true };
  }
  if (typeof token !== "string" || token.length < 10 || token.length > 2048) return { ok: false, reason: "Complete the bot check and try again." };
  const body = new URLSearchParams({ secret, response: token });
  if (ip !== "local") body.set("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(10_000) });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true ? { ok: true } : { ok: false, reason: "Bot check failed. Reload and try again." };
  } catch {
    return { ok: false, reason: "Bot check is unavailable right now. Try again shortly." };
  }
}
