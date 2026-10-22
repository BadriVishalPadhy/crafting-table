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

/**
 * Runs a project's files in the browser with Sandpack's bundler.
 * mode "preview": full-size preview only (published apps).
 * mode "builder": preview plus file explorer and editor; edits flow back via onFilesChange.
 */
export function SandpackApp({
  files,
  mode,
  showCode = false,
  onFilesChange,
}: {
  files: Files;
  mode: "preview" | "builder";
  showCode?: boolean;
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
          <SandpackLayout style={{ height: "100%", border: 0, borderRadius: 0 }}>
            {showCode && <SandpackFileExplorer style={{ height: "100%", minWidth: 180 }} autoHiddenFiles />}
            {showCode && <SandpackCodeEditor style={{ height: "100%" }} showTabs showLineNumbers wrapContent={false} />}
            <SandpackPreview style={{ height: "100%" }} showNavigator={false} showOpenInCodeSandbox={false} showRefreshButton />
          </SandpackLayout>
        </>
      )}
    </SandpackProvider>
  );
}

/** Reports editor changes upward (debounced by the caller). Ignores template-internal files. */
function FileSync({ onFilesChange }: { onFilesChange: (files: Files) => void }) {
  const { sandpack } = useSandpack();
  const last = useRef<string | null>(null);
  useEffect(() => {
    const out: Files = {};
    for (const [p, f] of Object.entries(sandpack.files)) {
      if (p === "/App.tsx" || p === "/styles.css" || p.startsWith("/components/") || p.startsWith("/lib/") || p.startsWith("/data/")) out[p] = f.code;
    }
    const key = JSON.stringify(out);
    if (last.current === null) { last.current = key; return; } // initial mount is not an edit
    if (key !== last.current) {
      last.current = key;
      onFilesChange(out);
    }
  }, [sandpack.files, onFilesChange]);
  return null;
}
