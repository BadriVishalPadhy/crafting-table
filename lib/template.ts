import type { Files } from "./db";

/** Sandpack template and the resources every preview loads. */
export const SANDPACK_TEMPLATE = "react-ts" as const;
export const EXTERNAL_RESOURCES = ["https://cdn.tailwindcss.com"];

/** Files a brand-new project starts with, before the first generation. */
export function starterFiles(name: string): Files {
  return {
    "/App.tsx": `export default function App() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-neutral-950 text-neutral-200">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-semibold">${escapeTsx(name)}</h1>
        <p className="text-neutral-400">Describe what you want in the chat and this will become it.</p>
      </div>
    </main>
  );
}
`,
    "/styles.css": `/* Global styles. Tailwind utilities are available everywhere. */
html, body, #root { height: 100%; }
body { margin: 0; }
`,
  };
}

function escapeTsx(s: string): string {
  return s.replace(/[{}<>]/g, "");
}

/** Files the user can see and edit in the builder. */
export function editableFiles(files: Files): Files {
  const out: Files = {};
  for (const [p, c] of Object.entries(files)) if (p === "/App.tsx" || p === "/styles.css" || p.startsWith("/components/") || p.startsWith("/lib/") || p.startsWith("/data/")) out[p] = c;
  return out;
}
