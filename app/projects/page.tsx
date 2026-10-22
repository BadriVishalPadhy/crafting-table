import Link from "next/link";
import { redirect } from "next/navigation";
import { NewProjectForm } from "@/components/NewProjectForm";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import styles from "../page.module.css";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const session = await getSession();
  if (!session) redirect("/");
  const projects = await db().listProjects(session.userId);

  return (
    <main className={styles.main}>
      <nav className={styles.nav}>
        <Link href="/" className={styles.brand} style={{ textDecoration: "none" }}>Glint</Link>
        <form action="/api/auth/logout" method="post"><button className="btn btn-ghost btn-sm" type="submit">Sign out ({session.login})</button></form>
      </nav>

      <section style={{ display: "grid", gap: 10 }}>
        <div className="label">New app</div>
        <NewProjectForm signedIn />
      </section>

      <section className={styles.list}>
        <div className="label">Your apps ({projects.length})</div>
        {projects.length === 0 && <div className={styles.empty}>Nothing yet. Describe one above.</div>}
        {projects.map((p) => (
          <Link key={p.id} href={`/projects/${p.id}`} className={styles.row}>
            <span className={styles.rowName}>{p.name}</span>
            <span className={styles.rowMeta}>
              {p.publishedSlug && <span className="pill pill-ok">Published</span>}
              <span>{new Date(p.updatedAt).toLocaleString()}</span>
            </span>
          </Link>
        ))}
      </section>
    </main>
  );
}
