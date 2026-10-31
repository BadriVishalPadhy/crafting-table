import Link from "next/link";
import { redirect } from "next/navigation";
import { NewProjectForm } from "@/components/NewProjectForm";
import { SiteNav } from "@/components/SiteNav";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import styles from "../page.module.css";

export const dynamic = "force-dynamic";

function hash(s: string): number { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function initials(name: string): string {
  const w = name.replace(/[^A-Za-z0-9 ]/g, "").trim().split(/\s+/).filter(Boolean);
  return (w.length >= 2 ? w[0][0] + w[1][0] : (w[0] ?? "A").slice(0, 2)).toUpperCase();
}

export default async function ProjectsPage() {
  const session = await getSession();
  if (!session) redirect("/");
  const projects = await db().listProjects(session.userId);

  return (
    <main className={styles.page}>
      <div className={styles.dots} aria-hidden="true" />
      <SiteNav session={session} showApps={false} />

      <div className={styles.main} style={{ paddingTop: "clamp(32px, 6vw, 72px)" }}>
        <section className={styles.section}>
          <div className={styles.pageHead}>
            <div style={{ display: "grid", gap: 14 }}>
              <span className="eyebrow">Signed in as {session.login}</span>
              <h1 className={styles.pageTitle}>New <span>app</span></h1>
            </div>
          </div>
          <NewProjectForm signedIn turnstileSiteKey={process.env.TURNSTILE_SITE_KEY ?? null} />
        </section>

        <section className={styles.section}>
          <div className={styles.pageHead}>
            <h2 className="eyebrow">Your apps</h2>
            <span className="label">{String(projects.length).padStart(2, "0")}</span>
          </div>
          {projects.length === 0 ? (
            <div className={styles.empty}>Nothing yet. Describe one above and it will show up here.</div>
          ) : (
            <div className={styles.grid}>
              {projects.map((p) => (
                <Link key={p.id} href={`/projects/${p.id}`} className={styles.projCard} style={{ "--hue": 250 + (hash(p.id) % 40) } as React.CSSProperties}>
                  <div className={styles.projArt}>{initials(p.name)}</div>
                  <div className={styles.projMeta}>
                    <span className={styles.projName}>{p.name}</span>
                    {p.publishedSlug ? <span className="pill pill-ok">Live</span> : <span className="pill">Draft</span>}
                  </div>
                  <span className={styles.projDate}>Edited {new Date(p.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
