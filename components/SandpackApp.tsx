"use client";

import {
  SandpackCodeEditor,
  SandpackFileExplorer,
  SandpackLayout,
  SandpackPreview,
  SandpackProvider,
  useSandpack,
} from "@codesandbox/sandpack-react";
import { useEffect, useRef } from "react";
import type { Files } from "@/lib/db";
import { EXTERNAL_RESOURCES, SANDPACK_TEMPLATE } from "@/lib/template";

export type Device = "desktop" | "tablet" | "phone";
const DEVICE_WIDTH: Record<Device, string> = { desktop: "100%", tablet: "834px", phone: "390px" };

/**
 * Runs a project's files in the browser with Sandpack's bundler.
 * mode "preview": full-size preview only (published apps).
 * mode "builder": preview or code view, with a device-width frame; edits flow back via onFilesChange.
 */
export function SandpackApp({
  files,
  mode,
  view = "preview",
  device = "desktop",
  onFilesChange,
}: {
  files: Files;
  mode: "preview" | "builder";
  view?: "preview" | "code";
  device?: Device;
  onFilesChange?: (files: Files) => void;
}) {
  return (
    <SandpackProvider
      template={SANDPACK_TEMPLATE}
      files={files}
      theme="dark"
      options={{
        externalResources: EXTERNAL_RESOURCES,
        activeFile: "/App.tsx",
        visibleFiles: Object.keys(files),
        recompileMode: "delayed",
        recompileDelay: 400,
        initMode: mode === "preview" ? "immediate" : "lazy",
      }}
    >
      {mode === "preview" ? (
        // Same wrapper as the builder: the preview reliably clears its loading overlay inside SandpackLayout.
        <SandpackLayout style={{ height: "100%", border: 0, borderRadius: 0 }}>
          <SandpackPreview style={{ height: "100%" }} showNavigator={false} showOpenInCodeSandbox={false} showRefreshButton={false} />
        </SandpackLayout>
      ) : (
        <>
          {onFilesChange && <FileSync onFilesChange={onFilesChange} />}
          {/* Both views stay mounted so the bundler keeps its state; only visibility changes. */}
          <div style={{ height: "100%", display: view === "code" ? "block" : "none" }}>
            <SandpackLayout style={{ height: "100%", border: 0, borderRadius: 0 }}>
              <SandpackFileExplorer style={{ height: "100%", minWidth: 200, maxWidth: 240 }} autoHiddenFiles />
              <SandpackCodeEditor style={{ height: "100%" }} showTabs showLineNumbers wrapContent={false} />
            </SandpackLayout>
          </div>
          <div style={{ height: "100%", display: view === "preview" ? "flex" : "none", justifyContent: "center", padding: device === "desktop" ? 0 : 16, boxSizing: "border-box" }}>
            <div
              style={{
                width: DEVICE_WIDTH[device], maxWidth: "100%", height: "100%",
                borderRadius: device === "desktop" ? 0 : 14, overflow: "hidden",
                border: device === "desktop" ? 0 : "1px solid var(--line-strong)",
                boxShadow: device === "desktop" ? "none" : "0 30px 80px -30px rgba(0,0,0,0.9)",
                background: "#fff",
              }}
            >
              <SandpackLayout style={{ height: "100%", border: 0, borderRadius: 0 }}>
                <SandpackPreview style={{ height: "100%" }} showNavigator={false} showOpenInCodeSandbox={false} showRefreshButton />
              </SandpackLayout>
            </div>
          </div>
        </>
      )}
    </SandpackProvider>
  );
}

/** Reports editor changes upward (debounced by the caller). Ignores template-internal files and the initial mount. */
function FileSync({ onFilesChange }: { onFilesChange: (files: Files) => void }) {
  const { sandpack } = useSandpack();
  const last = useRef<string | null>(null);
  useEffect(() => {
    const out: Files = {};
    for (const [p, f] of Object.entries(sandpack.files)) {
      if (p === "/App.tsx" || p === "/styles.css" || p.startsWith("/components/") || p.startsWith("/lib/") || p.startsWith("/data/")) out[p] = f.code;
    }
    const key = JSON.stringify(out);
    if (last.current === null) { last.current = key; return; }
    if (key !== last.current) {
      last.current = key;
      onFilesChange(out);
    }
  }, [sandpack.files, onFilesChange]);
  return null;
}
