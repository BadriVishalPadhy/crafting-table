"use client";

import { useRouter } from "next/navigation";
import Script from "next/script";
import { useRef, useState } from "react";
import styles from "./NewProjectForm.module.css";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

const EXAMPLES = [
  "A landing page for a coffee subscription with pricing tiers and an FAQ",
  "A personal finance dashboard with a transactions table and monthly chart",
  "A recipe app with a searchable grid of cards and a detail view",
];

export function NewProjectForm({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const formRef = useRef<HTMLDivElement>(null);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    const text = prompt.trim();
    if (text.length < 4) return;
    if (!signedIn) { window.location.href = "/api/auth/github"; return; }
    setBusy(true); setError(null);
    try {
      const token = formRef.current?.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]')?.value ?? null;
      const name = text.split(/[.\n]/)[0].slice(0, 60);
      const res = await fetch("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, turnstileToken: token }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? "Could not create the project");
      router.push(`/projects/${data.project.id}?prompt=${encodeURIComponent(text)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
      setBusy(false);
      // Turnstile tokens are single-use; ask the widget for a fresh one.
      (window as unknown as { turnstile?: { reset: () => void } }).turnstile?.reset();
    }
  }

  return (
    <div className={styles.form} ref={formRef}>
      {SITE_KEY && signedIn && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />}
      <textarea
        className={`input ${styles.textarea}`}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) start(); }}
        placeholder="Describe the frontend you want…"
        rows={4}
        maxLength={4000}
      />
      {SITE_KEY && signedIn && <div className="cf-turnstile" data-sitekey={SITE_KEY} data-theme="dark" data-size="flexible" />}
      <div className={styles.row}>
        <div className={styles.examples}>
          {EXAMPLES.map((ex) => <button key={ex} className="btn btn-ghost btn-sm" type="button" onClick={() => setPrompt(ex)}>{ex.split(" ").slice(0, 4).join(" ")}…</button>)}
        </div>
        <button className="btn btn-primary" onClick={start} disabled={busy || prompt.trim().length < 4}>
          {busy ? "Starting…" : signedIn ? "Build it" : "Sign in with GitHub to build"}
        </button>
      </div>
      {error && <div className={styles.error}>{error}</div>}
    </div>
  );
}
