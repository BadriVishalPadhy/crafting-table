import Link from "next/link";
import { NewProjectForm } from "@/components/NewProjectForm";
import { db } from "@/lib/db";
import { DESCRIBE_BLOCKS, HERO_BLOCKS, IsoScene, REFINE_BLOCKS, SHIP_BLOCKS } from "@/components/Iso";
import { SiteNav } from "@/components/SiteNav";
import { githubConfigured } from "@/lib/github-oauth";
import { getSession } from "@/lib/session";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [session, { error }, recent] = await Promise.all([getSession(), searchParams, db().listRecentPublishes(6)]);
  const configured = githubConfigured();

  return (
    <main className={styles.page}>
      <div className={styles.dots} aria-hidden="true" />
      <SiteNav session={session} />

      <div className={styles.main}>
        <header className={styles.hero}>
          <div className={styles.heroText}>
            <span className="eyebrow">Prompt · Preview · Publish</span>
            <h1 className={styles.title}><b>Describe it.</b><span>Craft it.</span></h1>
            <p className={styles.tagline}>Frontend apps from a sentence, running live in your browser.</p>
            <p className={styles.lede}>Crafting Table writes the React and Tailwind, shows it live, and lets you edit the code, publish it to a link, or download it as a Vite project.</p>
          </div>
          <div className={styles.heroArt}>
            <IsoScene blocks={HERO_BLOCKS} unit={30} className={styles.heroIso} label="A crafting table with glowing blocks placed on its grid" />
            <span className={styles.heroCaption}>3 × 3 grid · 1 prompt</span>
          </div>
        </header>

        {!configured && (
          <div className={styles.notice}>Sign-in is not configured yet. Set <code>GITHUB_CLIENT_ID</code> and <code>GITHUB_CLIENT_SECRET</code> in <code>.env.local</code>.</div>
        )}
        {error === "oauth_failed" && <div className={styles.notice}>GitHub sign-in failed. Try again.</div>}
        {error === "oauth_state" && <div className={styles.notice}>Sign-in session expired. Try again.</div>}

        <section className={styles.build} aria-label="Start a new app">
          <NewProjectForm signedIn={!!session} turnstileSiteKey={process.env.TURNSTILE_SITE_KEY ?? null} />
        </section>

        <section className={styles.how} aria-labelledby="how-title">
          <h2 id="how-title" className="eyebrow">How it works</h2>
          <div className={styles.steps}>
            {STEPS.map((step, i) => (
              <article key={step.title} className={styles.step}>
                <span className={styles.stepNo} aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                <div className={styles.stepCard}>
                  <h3>{step.title}</h3>
                  <span className="pill">{step.tag}</span>
                  <IsoScene blocks={step.blocks} unit={22} className={styles.stepIso} />
                  <p>{step.text}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {recent.length > 0 && (
          <section className={styles.gallery} aria-labelledby="recent-title">
            <div className={styles.galleryHead}>
              <h2 id="recent-title" className="eyebrow">Recently published</h2>
              <span className="muted">Built by people with Crafting Table</span>
            </div>
            <div className={styles.galleryGrid}>
              {recent.map((p, i) => (
                <a key={p.slug} href={`/p/${p.slug}`} target="_blank" rel="noopener noreferrer" className={styles.tile} style={{ "--hue": 250 + (hash(p.slug) % 40) } as React.CSSProperties}>
                  <div className={styles.tileArt}><span>{initials(p.name)}</span></div>
                  <div className={styles.tileMeta}>
                    <span className={styles.tileName}>{p.name}</span>
                    <span className="muted">{timeAgo(p.publishedAt)}</span>
                  </div>
                  <span className={styles.tileNo}>{String(i + 1).padStart(2, "0")}</span>
                </a>
              ))}
            </div>
          </section>
        )}

        <footer className={styles.foot}>
          <span>Free to try with daily limits. Apps run in your browser; nothing is deployed to a server.</span>
          <span><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></span>
        </footer>
      </div>
    </main>
  );
}

const STEPS = [
  { title: "Describe", tag: "One sentence · or ten", blocks: DESCRIBE_BLOCKS, text: "Pages, data, style. A sentence is enough; more detail gets closer to what you have in mind." },
  { title: "Refine", tag: "Plain words · live", blocks: REFINE_BLOCKS, text: "Ask for changes in plain words. Each turn touches only what you asked and the preview updates as it writes." },
  { title: "Ship", tag: "Link · zip · code", blocks: SHIP_BLOCKS, text: "Edit the TypeScript yourself, publish to a public link, or download a runnable Vite project." },
];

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
