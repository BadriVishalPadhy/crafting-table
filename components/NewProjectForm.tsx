"use client";

import { useRouter } from "next/navigation";
import Script from "next/script";
import { useRef, useState } from "react";
import styles from "./NewProjectForm.module.css";

const CHIPS: { label: string; prompt: string }[] = [
  { label: "SaaS landing page", prompt: "A landing page for a project management SaaS: sticky nav, hero with product screenshot placeholder, three feature cards, logo strip, pricing with monthly/yearly toggle, testimonials, footer. Clean, lots of whitespace." },
  { label: "Finance dashboard", prompt: "A personal finance dashboard: sidebar nav, four KPI cards, a monthly spending bar chart drawn with SVG, a transactions table with search and category filter, and a dark theme." },
  { label: "Recipe app", prompt: "A recipe app with a searchable grid of recipe cards (image, title, time, tags), a filter bar by cuisine, and a detail panel that opens with ingredients and steps." },
  { label: "Portfolio", prompt: "A personal portfolio for a product designer: hero with name and one-line bio, selected work grid with hover captions, about section, contact form (frontend only). Editorial type, generous spacing." },
  { label: "Kanban board", prompt: "A kanban board with three columns, drag-free move buttons, add-card form, card labels and due dates, all in local state. Compact and keyboard friendly." },
  { label: "Waitlist page", prompt: "A waitlist page for an AI note-taking app: bold headline, email input with success state, three benefit bullets, FAQ, and a footer. Soft gradient background." },
];

/** turnstileSiteKey comes from the server at request time, so it can change without a rebuild. */
export function NewProjectForm({ signedIn, turnstileSiteKey }: { signedIn: boolean; turnstileSiteKey?: string | null }) {
  const SITE_KEY = turnstileSiteKey ?? null;
  const router = useRouter();
  const wrap = useRef<HTMLDivElement>(null);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    const text = prompt.trim();
    if (text.length < 4) return;
    if (!signedIn) { window.location.href = "/api/auth/github"; return; }
    setBusy(true); setError(null);
    try {
      const token = wrap.current?.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]')?.value ?? null;
      const name = text.split(/[.:\n]/)[0].slice(0, 60);
      const res = await fetch("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, turnstileToken: token }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? "Could not create the project");
      router.push(`/projects/${data.project.id}?prompt=${encodeURIComponent(text)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
      setBusy(false);
      (window as unknown as { turnstile?: { reset: () => void } }).turnstile?.reset();
    }
  }

  return (
    <div className={styles.wrap} ref={wrap}>
      {SITE_KEY && signedIn && <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" />}
      <div className={styles.composer}>
        <textarea
          className={styles.textarea}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); start(); } }}
          placeholder="Ask Crafting Table to build a landing page, a dashboard, a portfolio…"
          rows={3}
          maxLength={4000}
          disabled={busy}
        />
        <div className={styles.bar}>
          <span className={styles.hint}>Enter to build · Shift+Enter for a new line</span>
          <button className={`btn ${prompt.trim().length >= 4 ? "btn-accent" : ""} ${styles.go}`} onClick={start} disabled={busy || prompt.trim().length < 4} aria-label="Build">
            {busy ? <span className={styles.spinner} /> : signedIn ? <ArrowUp /> : "Sign in to build"}
          </button>
        </div>
      </div>
      {SITE_KEY && signedIn && <div className="cf-turnstile" data-sitekey={SITE_KEY} data-theme="dark" data-size="flexible" />}
      <div className={styles.chips}>
        {CHIPS.map((c) => (
          <button key={c.label} type="button" className={styles.chip} onClick={() => setPrompt(c.prompt)} disabled={busy}>{c.label}</button>
        ))}
      </div>
      {error && <div className={styles.error}>{error}</div>}
    </div>
  );
}

function ArrowUp() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>;
}
