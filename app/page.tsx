import Link from "next/link";
import { NewProjectForm } from "@/components/NewProjectForm";
import { db } from "@/lib/db";
import { githubConfigured } from "@/lib/github-oauth";
import { getSession } from "@/lib/session";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [session, { error }, recent] = await Promise.all([getSession(), searchParams, db().listRecentPublishes(6)]);
  const configured = githubConfigured();

  return (
    <main className={styles.main}>
      <div className={styles.glow} aria-hidden="true" />

      <nav className={styles.nav}>
        <Link href="/" className={styles.brand}><span className={styles.brandMark} />Crafting Table</Link>
        <div className={styles.navRight}>
          {session ? (
            <>
              <Link href="/projects" className="btn btn-ghost btn-sm">My apps</Link>
              <form action="/api/auth/logout" method="post"><button className="btn btn-ghost btn-sm" type="submit">Sign out</button></form>
              {session.avatarUrl && <img className={styles.avatar} src={session.avatarUrl} alt="" width={28} height={28} />}
            </>
          ) : (
            <a className="btn btn-sm" href="/api/auth/github"><GitHubMark />Sign in with GitHub</a>
          )}
        </div>
      </nav>

      <header className={styles.hero}>
        <h1 className={styles.title}>What do you want to build?</h1>
        <p className={styles.lede}>Describe a frontend. Crafting Table writes the React, shows it live, and lets you edit the code or publish it in one click.</p>
      </header>

      {!configured && (
        <div className={styles.notice}>Sign-in is not configured yet. Set <code>GITHUB_CLIENT_ID</code> and <code>GITHUB_CLIENT_SECRET</code> in <code>.env.local</code>.</div>
      )}
      {error === "oauth_failed" && <div className={styles.notice}>GitHub sign-in failed. Try again.</div>}
      {error === "oauth_state" && <div className={styles.notice}>Sign-in session expired. Try again.</div>}

      <NewProjectForm signedIn={!!session} turnstileSiteKey={process.env.TURNSTILE_SITE_KEY ?? null} />

      <section className={styles.steps}>
        <div><span className={styles.stepNo}>1</span><b>Describe</b><span>Pages, data, style. A sentence is enough; more detail gets closer.</span></div>
        <div><span className={styles.stepNo}>2</span><b>Refine</b><span>Ask for changes in plain words. Each turn touches only what you asked.</span></div>
        <div><span className={styles.stepNo}>3</span><b>Ship</b><span>Edit the TypeScript, publish to a link, or download a Vite project.</span></div>
      </section>

      {recent.length > 0 && (
        <section className={styles.gallery}>
          <div className={styles.galleryHead}>
            <span className="label">Recently published</span>
            <span className="muted">Built by people with Crafting Table</span>
          </div>
          <div className={styles.galleryGrid}>
            {recent.map((p, i) => (
              <a key={p.slug} href={`/p/${p.slug}`} target="_blank" rel="noopener noreferrer" className={styles.tile} style={{ "--hue": (hash(p.slug) % 360) } as React.CSSProperties}>
                <div className={styles.tileArt}><span>{initials(p.name)}</span></div>
                <div className={styles.tileMeta}>
                  <span className={styles.tileName}>{p.name}</span>
                  <span className="muted">{timeAgo(p.publishedAt)}</span>
                </div>
                <span className="muted" style={{ fontSize: 11 }}>{String(i + 1).padStart(2, "0")}</span>
              </a>
            ))}
          </div>
        </section>
      )}

      <footer className={styles.foot}>
        <span>Free to try with daily limits. Apps run in your browser; nothing is deployed to a server.</span>
        <span><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></span>
      </footer>
    </main>
  );
}

function GitHubMark() {
  return <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>;
}

function hash(s: string): number { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function initials(name: string): string {
  const w = name.replace(/[^A-Za-z0-9 ]/g, "").trim().split(/\s+/).filter(Boolean);
  return (w.length >= 2 ? w[0][0] + w[1][0] : (w[0] ?? "A").slice(0, 2)).toUpperCase();
}
function timeAgo(iso: string): string {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60); if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}
