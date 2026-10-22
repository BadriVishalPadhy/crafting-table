/**
 * Runs once when the server boots. In production, refuse to start with a broken config
 * instead of failing on the first user request.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const prod = process.env.NODE_ENV === "production";
  const problems: string[] = [];

  const need = (key: string, min = 1) => {
    const v = process.env[key];
    if (!v || v.length < min) problems.push(`${key} is missing${min > 1 ? ` (needs ${min}+ chars)` : ""}`);
  };

  need("ANTHROPIC_API_KEY");
  need("SESSION_SECRET", 32);
  if (prod) {
    need("GITHUB_CLIENT_ID");
    need("GITHUB_CLIENT_SECRET");
    need("DATABASE_URL");
    need("TURNSTILE_SECRET");
    need("NEXT_PUBLIC_TURNSTILE_SITE_KEY");
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
    if (!/^https:\/\//.test(site)) problems.push("NEXT_PUBLIC_SITE_URL must be an https URL in production");
    if (process.env.TRUST_PROXY !== "1") problems.push("TRUST_PROXY should be 1 behind Render/Cloudflare so rate limits see real client IPs");
  }

  if (problems.length) {
    const msg = `[glint] configuration problems:\n - ${problems.join("\n - ")}`;
    if (prod) throw new Error(msg);
    console.warn(msg + "\n(dev mode: continuing)");
  } else {
    console.log("[glint] configuration ok");
  }
}
