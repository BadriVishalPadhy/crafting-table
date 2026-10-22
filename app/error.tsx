"use client";

import { useEffect } from "react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
      <div style={{ textAlign: "center", display: "grid", gap: 10, maxWidth: 420 }}>
        <h1>Something broke</h1>
        <p className="muted">The page hit an error. Your projects are safe.{error.digest ? ` Reference: ${error.digest}` : ""}</p>
        <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
          <button className="btn btn-primary" onClick={reset}>Try again</button>
          <a className="btn" href="/">Home</a>
        </div>
      </div>
    </main>
  );
}
