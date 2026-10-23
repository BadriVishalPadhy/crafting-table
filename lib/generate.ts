import { anthropic, GEN_MODEL } from "./anthropic";
import type { Files, Message } from "./db";

/**
 * One generation = one streamed Sonnet call that returns whole files.
 * Output format the model must follow (parsed below):
 *
 *   <summary>one or two sentences on what changed</summary>
 *   <file path="/App.tsx">...full contents...</file>
 *   <file path="/components/Nav.tsx">...</file>
 *   <delete path="/old.tsx" />
 *
 * Whole-file output keeps the parser trivial and the preview always consistent.
 */

export const MAX_FILES = 24;
export const MAX_FILE_CHARS = 40_000;
/** Total chars of editable files in one project. Every turn sends them all to the model, so this
 *  bounds the input cost of a generation (~40k tokens, about 8 cents) no matter what a user saves. */
export const MAX_PROJECT_CHARS = 160_000;
export const PROTECTED = new Set(["/index.tsx", "/public/index.html", "/package.json", "tsconfig.json"]);

// Stable prefix: cached across every call.
export const SYSTEM_PROMPT = `You build frontend-only React apps inside a browser sandbox. You return complete files, never diffs.

Environment (fixed, do not change it):
- React 18 with TypeScript, bundled by Sandpack's create-react-app environment. Entry is /index.tsx which renders <App /> from /App.tsx into #root. Do not output /index.tsx, /public/index.html, /package.json or tsconfig.json.
- Tailwind CSS is loaded globally via the Play CDN, so Tailwind utility classes work everywhere. There is no tailwind.config; stick to default utilities and arbitrary values like w-[320px].
- /styles.css is imported once by the entry; put global CSS there if needed.
- Available imports: react, react-dom. No other npm packages. No backend, no fetch to private APIs, no localStorage of secrets. If data is needed, keep it in local state or a constants file.
- Images: use https://picsum.photos/seed/<word>/<w>/<h> or inline SVG. Icons: inline SVG.

Rules:
- Output format, exactly: a <summary>...</summary> block (one or two plain sentences, what you built or changed), then one <file path="/Path.tsx">...</file> block per file you create or change, then optional <delete path="/Path.tsx" /> tags. Nothing else: no markdown fences, no prose outside the tags.
- Every file you output is the complete file. If a file is unchanged, do not output it.
- Keep /App.tsx as the root. Split into /components/*.tsx when a file would exceed about 200 lines.
- Default export App from /App.tsx. Use function components, hooks, and TypeScript types. No "any".
- Make it look finished: real copy, sensible spacing, responsive layout, hover and focus states, a coherent palette. Avoid lorem ipsum.
- When the user asks for a change, change only what they asked and keep everything else as it was.
- If the request is impossible in a frontend-only sandbox (payments, auth, databases, server calls), build a convincing frontend with local state and say so in the summary in one clause.`;

export interface ParsedGeneration {
  summary: string;
  files: Files;          // files to write (full contents)
  deletes: string[];     // paths to remove
}

export function parseGeneration(text: string): ParsedGeneration {
  const summary = /<summary>([\s\S]*?)<\/summary>/.exec(text)?.[1]?.trim() ?? "";
  const files: Files = {};
  const fileRe = /<file path="([^"]+)">([\s\S]*?)<\/file>/g;
  let m: RegExpExecArray | null;
  while ((m = fileRe.exec(text))) {
    const path = normalizePath(m[1]);
    if (!path || PROTECTED.has(path)) continue;
    let code = m[2];
    // tolerate a model that wrapped the file in a code fence anyway
    code = code.replace(/^\s*```[a-z]*\n/, "").replace(/\n```\s*$/, "");
    if (code.length > MAX_FILE_CHARS) code = code.slice(0, MAX_FILE_CHARS);
    files[path] = code.replace(/^\n/, "");
  }
  const deletes: string[] = [];
  const delRe = /<delete path="([^"]+)"\s*\/>/g;
  while ((m = delRe.exec(text))) {
    const path = normalizePath(m[1]);
    if (path && !PROTECTED.has(path) && path !== "/App.tsx") deletes.push(path);
  }
  return { summary, files, deletes };
}

export function normalizePath(p: string): string | null {
  let path = p.trim();
  if (!path.startsWith("/")) path = "/" + path;
  if (path.includes("..") || /[^A-Za-z0-9/_.-]/.test(path)) return null;
  if (!/\.(tsx|ts|css|json|svg|md)$/.test(path)) return null;
  return path;
}

/** Chars the model will see for this project (editable files only). */
export function projectChars(files: Files): number {
  let n = 0;
  for (const [p, code] of Object.entries(files)) if (!PROTECTED.has(p)) n += code.length;
  return n;
}

export function applyGeneration(current: Files, gen: ParsedGeneration): Files {
  const next: Files = { ...current };
  for (const p of gen.deletes) delete next[p];
  for (const [p, code] of Object.entries(gen.files)) next[p] = code;
  if (Object.keys(next).filter((p) => !PROTECTED.has(p)).length > MAX_FILES) {
    throw new Error(`Too many files (max ${MAX_FILES}).`);
  }
  if (projectChars(next) > MAX_PROJECT_CHARS) {
    throw new Error("The app got too large for one project. Ask to remove or shrink a section, or start a new project.");
  }
  if (!next["/App.tsx"]) throw new Error("The generation removed /App.tsx.");
  return next;
}

/** Compact current project state for the model: paths plus contents of editable files. */
export function filesForPrompt(files: Files): string {
  return Object.entries(files)
    .filter(([p]) => !PROTECTED.has(p))
    .map(([p, code]) => `<file path="${p}">\n${code}\n</file>`)
    .join("\n");
}

export interface GenerateInput {
  files: Files;
  history: Message[];     // prior turns, oldest first
  request: string;        // the new user message
  onText?: (delta: string) => void;
  signal?: AbortSignal;   // aborting stops paying for output when the client is gone
}

export interface GenerateResult {
  parsed: ParsedGeneration;
  raw: string;
  usage: { input: number; cacheRead: number; cacheWrite: number; output: number };
  stopReason: string | null;
}

export async function generate(input: GenerateInput): Promise<GenerateResult> {
  const client = anthropic();

  const turns: { role: "user" | "assistant"; content: string }[] = [];
  const isNew = !input.history.length;
  for (const m of input.history.slice(-8)) turns.push({ role: m.role, content: m.content });

  const current = filesForPrompt(input.files);
  const userText = isNew
    ? `Build this app from scratch.\n\nRequest: ${input.request}`
    : `Current project files:\n${current}\n\nRequest: ${input.request}`;
  turns.push({ role: "user", content: userText });

  const stream = client.messages.stream({
    model: GEN_MODEL,
    max_tokens: 16_000,
    system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
    output_config: { effort: "medium" },
    messages: turns,
  }, { signal: input.signal });
  if (input.onText) stream.on("text", (delta) => input.onText!(delta));
  const message = await stream.finalMessage();

  const raw = message.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("");
  const u = message.usage;
  return {
    parsed: parseGeneration(raw),
    raw,
    usage: {
      input: u.input_tokens,
      cacheRead: u.cache_read_input_tokens ?? 0,
      cacheWrite: u.cache_creation_input_tokens ?? 0,
      output: u.output_tokens,
    },
    stopReason: message.stop_reason,
  };
}
