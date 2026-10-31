import Link from "next/link";
import { redirect } from "next/navigation";
import { NewProjectForm } from "@/components/NewProjectForm";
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
    <main className={styles.main}>
      <nav className={styles.nav}>
        <Link href="/" className={styles.brand}><span className={styles.brandMark} />Crafting Table</Link>
        <div className={styles.navRight}>
          <form action="/api/auth/logout" method="post"><button className="btn btn-ghost btn-sm" type="submit">Sign out</button></form>
          {session.avatarUrl && <img className={styles.avatar} src={session.avatarUrl} alt="" width={28} height={28} />}
        </div>
      </nav>

      <section style={{ display: "grid", gap: 14 }}>
        <div className={styles.pageHead}>
          <h1 className={styles.pageTitle}>New app</h1>
          <span className="muted" style={{ fontSize: 13 }}>Signed in as {session.login}</span>
        </div>
        <NewProjectForm signedIn turnstileSiteKey={process.env.TURNSTILE_SITE_KEY ?? null} />
      </section>

      <section style={{ display: "grid", gap: 14 }}>
        <div className={styles.pageHead}>
          <h2 className={styles.pageTitle}>Your apps</h2>
          <span className="muted" style={{ fontSize: 13 }}>{projects.length}</span>
        </div>
        {projects.length === 0 ? (
          <div className={styles.empty}>Nothing yet. Describe one above and it will show up here.</div>
        ) : (
          <div className={styles.grid}>
            {projects.map((p) => (
              <Link key={p.id} href={`/projects/${p.id}`} className={styles.projCard} style={{ "--hue": hash(p.id) % 360 } as React.CSSProperties}>
                <div className={styles.projArt}>{initials(p.name)}</div>
                <div className={styles.projMeta}>
                  <span className={styles.projName}>{p.name}</span>
                  {p.publishedSlug ? <span className="pill pill-ok">Live</span> : <span className="pill">Draft</span>}
                </div>
                <span className="muted" style={{ fontSize: 12 }}>Edited {new Date(p.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
