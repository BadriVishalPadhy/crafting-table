"use client";

import JSZip from "jszip";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Files, Message } from "@/lib/db";
import { SandpackApp, type Device } from "./SandpackApp";
import { BrandMark } from "./Iso";
import styles from "./Builder.module.css";

interface Props {
  projectId: string;
  initialName: string;
  initialFiles: Files;
  initialMessages: Message[];
  initialSpentCents: number;
  budgetCents: number;
  publishedSlug: string | null;
  siteUrl: string;
}

type Turn = { role: "user" | "assistant" | "system"; text: string; id: string };

export function Builder(p: Props) {
  const [name, setName] = useState(p.initialName);
  const [files, setFiles] = useState<Files>(p.initialFiles);
  const [turns, setTurns] = useState<Turn[]>(p.initialMessages.map((m) => ({ role: m.role, text: m.content, id: m.id })));
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [spent, setSpent] = useState(p.initialSpentCents);
  const [view, setView] = useState<"preview" | "code">("preview");
  const [device, setDevice] = useState<Device>("desktop");
  const [chatOpen, setChatOpen] = useState(true);
  const [slug, setSlug] = useState(p.publishedSlug);
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(false);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const [sandboxKey, setSandboxKey] = useState(0);
  const chatEnd = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<NodeJS.Timeout | null>(null);
  const pendingSave = useRef<Files | null>(null);
  const firstPrompt = useRef(false);

  useEffect(() => { chatEnd.current?.scrollIntoView({ block: "end" }); }, [turns.length, liveText]);

  // Cmd/Ctrl+B toggles the chat panel, like Lovable.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") { e.preventDefault(); setChatOpen((v) => !v); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onFilesChange = useCallback((next: Files) => {
    if (busy) return;
    pendingSave.current = next;
    setFiles((cur) => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next));
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaving("saving");
    saveTimer.current = setTimeout(async () => {
      const toSave = pendingSave.current;
      if (!toSave) return;
      const res = await fetch(`/api/projects/${p.projectId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ files: toSave }) });
      setSaving(res.ok ? "saved" : "idle");
      if (!res.ok) setError("Could not save your edit.");
    }, 900);
  }, [busy, p.projectId]);

  async function send(textOverride?: string) {
    const text = (textOverride ?? draft).trim();
    if (!text || busy) return;
    setBusy(true); setError(null); setLiveText(""); setView("preview");
    setTurns((t) => [...t, { role: "user", text, id: crypto.randomUUID() }]);
    setDraft("");
    try {
      const res = await fetch(`/api/projects/${p.projectId}/generate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request: text }) });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message ?? `Request failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let done = false;
      while (!done) {
        const { value, done: d } = await reader.read();
        if (d) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n\n")) >= 0) {
          const chunk = buf.slice(0, idx); buf = buf.slice(idx + 2);
          if (!chunk.startsWith("data: ")) continue;
          const ev = JSON.parse(chunk.slice(6)) as { type: string; text?: string; summary?: string; files?: Files; spentCents?: number; message?: string };
          if (ev.type === "delta") setLiveText((t) => t + (ev.text ?? ""));
          else if (ev.type === "done") {
            setFiles(ev.files ?? files);
            setSandboxKey((k) => k + 1);
            setSpent(ev.spentCents ?? spent);
            setTurns((t) => [...t, { role: "assistant", text: ev.summary || "Updated the app.", id: crypto.randomUUID() }]);
            done = true;
          } else if (ev.type === "error") throw new Error(ev.message ?? "Generation failed.");
        }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Generation failed.";
      setError(msg);
      setTurns((t) => [...t, { role: "system", text: msg, id: crypto.randomUUID() }]);
    } finally {
      setBusy(false); setLiveText("");
    }
  }

  useEffect(() => {
    if (firstPrompt.current) return;
    firstPrompt.current = true;
    const q = new URLSearchParams(window.location.search).get("prompt");
    if (q && p.initialMessages.length === 0) {
      window.history.replaceState({}, "", window.location.pathname);
      send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function rename(next: string) {
    const n = next.trim().slice(0, 60);
    if (!n || n === name) return;
    setName(n);
    await fetch(`/api/projects/${p.projectId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: n }) });
  }

  async function publish() {
    setPublishing(true); setError(null);
    try {
      const res = await fetch(`/api/projects/${p.projectId}/publish`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? "Publish failed");
      setSlug(data.slug);
      setPublished(true); setTimeout(() => setPublished(false), 2500);
      try { await navigator.clipboard.writeText(data.url); } catch { /* ignore */ }
    } catch (e) { setError(e instanceof Error ? e.message : "Publish failed"); }
    finally { setPublishing(false); }
  }

  async function downloadZip() {
    const zip = new JSZip();
    const folder = name.replace(/[^a-z0-9-]+/gi, "-").toLowerCase() || "app";
    const root = zip.folder(folder)!;
    root.file("package.json", JSON.stringify({ name: folder, private: true, scripts: { dev: "vite", build: "vite build" }, dependencies: { react: "^18.3.1", "react-dom": "^18.3.1" }, devDependencies: { vite: "^6.0.0", "@vitejs/plugin-react": "^4.3.0", typescript: "^5.6.0" } }, null, 2));
    root.file("index.html", `<!doctype html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>${name}</title><script src="https://cdn.tailwindcss.com"></script></head><body><div id="root"></div><script type="module" src="/src/index.tsx"></script></body></html>`);
    root.file("vite.config.ts", `import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\nexport default defineConfig({ plugins: [react()] });\n`);
    root.file("tsconfig.json", JSON.stringify({ compilerOptions: { target: "ES2020", jsx: "react-jsx", module: "ESNext", moduleResolution: "bundler", strict: true, skipLibCheck: true }, include: ["src"] }, null, 2));
    root.file("src/index.tsx", `import React, { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport "./styles.css";\nimport App from "./App";\ncreateRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);\n`);
    for (const [path, code] of Object.entries(files)) root.file(`src${path}`, code);
    root.file("README.md", `# ${name}\n\nBuilt with Crafting Table.\n\n\`\`\`\nnpm install\nnpm run dev\n\`\`\`\n`);
    const blob = await zip.generateAsync({ type: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `${folder}.zip`; a.click();
    URL.revokeObjectURL(a.href);
  }

  const pct = Math.min(100, Math.round((spent / p.budgetCents) * 100));
  const publicUrl = slug ? `${p.siteUrl}/p/${slug}` : null;

  return (
    <div className={`${styles.page} ${chatOpen ? "" : styles.chatClosed}`}>
      <header className={styles.top}>
        <div className={styles.topLeft}>
          <Link href="/projects" className={styles.home} aria-label="My apps"><BrandMark size={32} /></Link>
          <button className={`btn btn-ghost btn-sm btn-icon ${styles.toggle}`} onClick={() => setChatOpen((v) => !v)} title={chatOpen ? "Hide chat (⌘B)" : "Show chat (⌘B)"} aria-label="Toggle chat">
            <PanelIcon />
          </button>
          <input className={styles.name} defaultValue={name} onBlur={(e) => rename(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} aria-label="Project name" maxLength={60} />
          <span className={`pill ${slug ? "pill-ok" : ""}`}>{slug ? "Published" : "Draft"}</span>
          <span className={styles.saveState}>{saving === "saving" ? "Saving…" : saving === "saved" ? "Saved" : ""}</span>
        </div>

        <div className={styles.topCenter}>
          <div className="seg" role="tablist" aria-label="View">
            <button role="tab" aria-pressed={view === "preview"} onClick={() => setView("preview")}><EyeIcon />Preview</button>
            <button role="tab" aria-pressed={view === "code"} onClick={() => setView("code")}><CodeIcon />Code</button>
          </div>
          {view === "preview" && (
            <div className={`seg ${styles.devices}`} role="group" aria-label="Device width">
              <button aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")} title="Desktop"><DesktopIcon /></button>
              <button aria-pressed={device === "tablet"} onClick={() => setDevice("tablet")} title="Tablet"><TabletIcon /></button>
              <button aria-pressed={device === "phone"} onClick={() => setDevice("phone")} title="Phone"><PhoneIcon /></button>
            </div>
          )}
        </div>

        <div className={styles.topRight}>
          <div className={styles.meter} title="Free budget used by this project">
            <div className={styles.meterBar}><i style={{ width: `${pct}%` }} /></div>
            <span className="mono">${(spent / 100).toFixed(2)}</span>
          </div>
          <button className="btn btn-sm" onClick={downloadZip} title="Download as a Vite project"><DownloadIcon />Export</button>
          {publicUrl && <a className="btn btn-sm" href={publicUrl} target="_blank" rel="noopener noreferrer">Open live</a>}
          <button className="btn btn-primary btn-sm" onClick={publish} disabled={publishing || busy}>
            {publishing ? "Publishing…" : published ? "Link copied" : slug ? "Publish changes" : "Publish"}
          </button>
        </div>
      </header>

      <div className={styles.body}>
        <aside className={styles.chat} aria-hidden={!chatOpen}>
          <div className={styles.turns}>
            {turns.length === 0 && !busy && (
              <div className={styles.hint}>Describe the app you want. Be specific about pages, data and style. You can keep refining after the first build.</div>
            )}
            {turns.map((t) => (
              <div key={t.id} className={`${styles.turn} ${styles[t.role]}`}>
                {t.role === "assistant" && <div className={styles.who}><span className={styles.markSm} />Crafting Table</div>}
                <div className={styles.turnText}>{t.text}</div>
              </div>
            ))}
            {busy && (
              <div className={`${styles.turn} ${styles.assistant}`}>
                <div className={styles.who}><span className={styles.markSm} />Crafting Table</div>
                <div className={styles.building}>
                  <div className={styles.buildingHead}><span className={styles.pulse} />{liveText ? "Writing files" : "Thinking"}</div>
                  {liveText && <pre className={styles.live}>{tail(liveText)}</pre>}
                </div>
              </div>
            )}
            <div ref={chatEnd} />
          </div>
          {error && <div className={styles.error}>{error}</div>}
          <div className={styles.composer}>
            <textarea
              className={styles.textarea}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder={turns.length ? "Ask for a change…" : "A landing page for a coffee subscription…"}
              rows={3}
              disabled={busy}
              maxLength={4000}
            />
            <div className={styles.composerBar}>
              <span className={styles.composerHint}>Enter to send</span>
              <button className={`btn btn-sm btn-icon ${draft.trim() ? "btn-accent" : ""}`} onClick={() => send()} disabled={busy || !draft.trim()} aria-label="Send"><ArrowUp /></button>
            </div>
          </div>
        </aside>

        <section className={styles.stage}>
          <SandpackApp key={sandboxKey} files={files} mode="builder" view={view} device={device} onFilesChange={onFilesChange} />
        </section>
      </div>
    </div>
  );
}

function tail(s: string): string {
  const lines = s.split("\n");
  return lines.slice(-5).join("\n").slice(-480);
}

const I = { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
function PanelIcon() { return <svg {...I}><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>; }
function EyeIcon() { return <svg {...I}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>; }
function CodeIcon() { return <svg {...I}><path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/></svg>; }
function DesktopIcon() { return <svg {...I}><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>; }
function TabletIcon() { return <svg {...I}><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg>; }
function PhoneIcon() { return <svg {...I}><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M12 18h.01"/></svg>; }
function DownloadIcon() { return <svg {...I}><path d="M12 3v12M6 11l6 6 6-6M5 21h14"/></svg>; }
function ArrowUp() { return <svg {...I} strokeWidth={2.5}><path d="M12 19V5M5 12l7-7 7 7"/></svg>; }
