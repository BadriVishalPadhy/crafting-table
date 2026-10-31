import Link from "next/link";

export default function NotFound() {
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
      <div style={{ textAlign: "center", display: "grid", gap: 10 }}>
        <h1>Page not found</h1>
        <p className="muted">That link does not go anywhere.</p>
        <Link href="/" className="btn">Back to Crafting Table</Link>
      </div>
    </main>
  );
}
