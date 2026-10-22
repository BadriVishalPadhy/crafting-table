"use client";

import JSZip from "jszip";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Files, Message } from "@/lib/db";
import { SandpackApp } from "./SandpackApp";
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
  const [showCode, setShowCode] = useState(false);
  const [slug, setSlug] = useState(p.publishedSlug);
  const [publishing, setPublishing] = useState(false);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const [sandboxKey, setSandboxKey] = useState(0);
  const chatEnd = useRef<HTMLDivElement>(null);
  const saveTimer = useRef<NodeJS.Timeout | null>(null);
  const pendingSave = useRef<Files | null>(null);
  const firstPrompt = useRef(false);

  useEffect(() => { chatEnd.current?.scrollIntoView({ block: "end" }); }, [turns.length, liveText]);

  // Manual edits in the code editor: debounce, then persist.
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
    setBusy(true); setError(null); setLiveText("");
    setTurns((t) => [...t, { role: "user", text, id: crypto.randomUUID() }]);
    setDraft("");
    try {
      const res = await fetch(`/api/projects/${p.projectId}/generate`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request: text }),
      });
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
          } else if (ev.type === "error") {
            throw new Error(ev.message ?? "Generation failed.");
          }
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

  // A brand-new project arrives with ?prompt=; fire it once.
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
      try { await navigator.clipboard.writeText(data.url); } catch { /* ignore */ }
    } catch (e) { setError(e instanceof Error ? e.message : "Publish failed"); }
    finally { setPublishing(false); }
  }

  async function downloadZip() {
    const zip = new JSZip();
    const root = zip.folder(name.replace(/[^a-z0-9-]+/gi, "-").toLowerCase() || "app")!;
    root.file("package.json", JSON.stringify({ name: "app", private: true, scripts: { dev: "vite", build: "vite build" }, dependencies: { react: "^18.3.1", "react-dom": "^18.3.1" }, devDependencies: { vite: "^6.0.0", "@vitejs/plugin-react": "^4.3.0", typescript: "^5.6.0" } }, null, 2));
    root.file("index.html", `<!doctype html><html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>${name}</title><script src="https://cdn.tailwindcss.com"></script></head><body><div id="root"></div><script type="module" src="/src/index.tsx"></script></body></html>`);
    root.file("vite.config.ts", `import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\nexport default defineConfig({ plugins: [react()] });\n`);
    root.file("tsconfig.json", JSON.stringify({ compilerOptions: { target: "ES2020", jsx: "react-jsx", module: "ESNext", moduleResolution: "bundler", strict: true, skipLibCheck: true }, include: ["src"] }, null, 2));
    root.file("src/index.tsx", `import React, { StrictMode } from "react";\nimport { createRoot } from "react-dom/client";\nimport "./styles.css";\nimport App from "./App";\ncreateRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);\n`);
    for (const [path, code] of Object.entries(files)) root.file(`src${path}`, code);
    root.file("README.md", `# ${name}\n\nBuilt with Glint. Run locally:\n\n\`\`\`\nnpm install\nnpm run dev\n\`\`\`\n`);
    const blob = await zip.generateAsync({ type: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${root.name}.zip`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const pct = Math.min(100, Math.round((spent / p.budgetCents) * 100));
  const publicUrl = slug ? `${p.siteUrl}/p/${slug}` : null;

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <div className={styles.topLeft}>
          <Link href="/projects" className={styles.back}>Projects</Link>
          <input
            className={styles.name}
            defaultValue={name}
            onBlur={(e) => rename(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            aria-label="Project name"
            maxLength={60}
          />
          <span className={`muted ${styles.saveState}`}>{saving === "saving" ? "Saving…" : saving === "saved" ? "Saved" : ""}</span>
        </div>
        <div className={styles.topRight}>
          <div className={styles.meter} title="Free budget used by this project">
            <div className={styles.meterBar}><i style={{ width: `${pct}%` }} /></div>
            <span className="mono">${(spent / 100).toFixed(2)} / ${(p.budgetCents / 100).toFixed(2)}</span>
          </div>
          <button className={`btn btn-sm ${showCode ? styles.active : ""}`} onClick={() => setShowCode((v) => !v)}>{showCode ? "Hide code" : "Code"}</button>
          <button className="btn btn-sm" onClick={downloadZip}>Download zip</button>
          <button className="btn btn-primary btn-sm" onClick={publish} disabled={publishing || busy}>{publishing ? "Publishing…" : slug ? "Republish" : "Publish"}</button>
          {publicUrl && <a className="btn btn-sm" href={publicUrl} target="_blank" rel="noopener noreferrer">Open live</a>}
        </div>
      </header>

      <div className={styles.body}>
        <aside className={styles.chat}>
          <div className={styles.turns}>
            {turns.length === 0 && !busy && (
              <div className={styles.hint}>Describe the app you want. Be specific about pages, data and style. You can keep refining after the first build.</div>
            )}
            {turns.map((t) => (
              <div key={t.id} className={`${styles.turn} ${styles[t.role]}`}>
                {t.role !== "system" && <div className={styles.who}>{t.role === "user" ? "You" : "Glint"}</div>}
                <div className={styles.turnText}>{t.text}</div>
              </div>
            ))}
            {busy && (
              <div className={`${styles.turn} ${styles.assistant}`}>
                <div className={styles.who}>Glint</div>
                <div className={styles.building}>
                  <span className={styles.dot} />Building…
                  <pre className={styles.live}>{tail(liveText)}</pre>
                </div>
              </div>
            )}
            <div ref={chatEnd} />
          </div>
          {error && <div className={styles.error}>{error}</div>}
          <div className={styles.composer}>
            <textarea
              className={`input ${styles.textarea}`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder={turns.length ? "Ask for a change…" : "A landing page for a coffee subscription with pricing and FAQ…"}
              rows={3}
              disabled={busy}
              maxLength={4000}
            />
            <button className="btn btn-primary" onClick={() => send()} disabled={busy || !draft.trim()}>{busy ? "Working" : "Send"}</button>
          </div>
        </aside>

        <section className={styles.stage}>
          <SandpackApp key={sandboxKey} files={files} mode="builder" showCode={showCode} onFilesChange={onFilesChange} />
        </section>
      </div>
    </div>
  );
}

/** Show the last few lines of the stream so people see progress without the whole file dump. */
function tail(s: string): string {
  const lines = s.split("\n");
  return lines.slice(-6).join("\n").slice(-600);
}
