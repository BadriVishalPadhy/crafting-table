import type { Metadata } from "next";
import Link from "next/link";
import { SandpackApp } from "@/components/SandpackApp";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const pub = /^[a-f0-9]{12}$/.test(slug) ? await db().getPublish(slug) : null;
  return { title: pub ? pub.name : "Not found" };
}

/** A published app: the snapshot's files, bundled in the visitor's browser, full screen. */
export default async function PublishedPage({ params }: { params: Params }) {
  const { slug } = await params;
  const pub = /^[a-f0-9]{12}$/.test(slug) ? await db().getPublish(slug) : null;
  if (!pub) {
    return (
      <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
        <div style={{ textAlign: "center", display: "grid", gap: 10 }}>
          <h1>No app here</h1>
          <p className="muted">This link is not published, or it was removed.</p>
          <Link href="/" className="btn">Build your own</Link>
        </div>
      </main>
    );
  }
  return (
    <div style={{ height: "100dvh", display: "grid", gridTemplateRows: "minmax(0, 1fr) auto" }}>
      <div className="pub"><SandpackApp files={pub.files} mode="preview" /></div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 12px", borderTop: "1px solid var(--line)", background: "var(--panel)", fontSize: 12 }}>
        <span className="muted">{pub.name}</span>
        <Link href="/" style={{ color: "var(--ink-2)", textDecoration: "none" }}>Built with Crafting Table</Link>
      </div>
    </div>
  );
}
