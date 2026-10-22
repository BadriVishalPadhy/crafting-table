import Link from "next/link";
import { NewProjectForm } from "@/components/NewProjectForm";
import { githubConfigured } from "@/lib/github-oauth";
import { getSession } from "@/lib/session";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [session, { error }] = await Promise.all([getSession(), searchParams]);
  const configured = githubConfigured();

  return (
    <main className={styles.main}>
      <nav className={styles.nav}>
        <span className={styles.brand}>Glint</span>
        {session ? (
          <div className={styles.navRight}>
            <Link href="/projects" className="btn btn-ghost btn-sm">Projects</Link>
            <form action="/api/auth/logout" method="post"><button className="btn btn-ghost btn-sm" type="submit">Sign out ({session.login})</button></form>
          </div>
        ) : (
          <a className="btn btn-sm" href="/api/auth/github">Sign in with GitHub</a>
        )}
      </nav>

      <header className={styles.hero}>
        <h1 className={styles.title}>Describe a frontend. Watch it build.</h1>
        <p className={styles.lede}>
          React and Tailwind apps generated from a sentence, previewed live, editable as code, and published to a link. Frontend only, by design.
        </p>
      </header>

      {!configured && (
        <div className={styles.notice}>
          Sign-in is not configured yet. Set <code>GITHUB_CLIENT_ID</code> and <code>GITHUB_CLIENT_SECRET</code> in <code>.env.local</code>.
        </div>
      )}
      {error === "oauth_failed" && <div className={styles.notice}>GitHub sign-in failed. Try again.</div>}
      {error === "oauth_state" && <div className={styles.notice}>Sign-in session expired. Try again.</div>}

      <NewProjectForm signedIn={!!session} />

      <section className={styles.how}>
        <div><b>Chat to build</b><span>Say what you want. Refine it turn by turn. Every change keeps the rest intact.</span></div>
        <div><b>Real code</b><span>React 18, TypeScript, Tailwind. Open the editor, change anything, see it live.</span></div>
        <div><b>Ship it</b><span>Publish to a public link in one click, or download a Vite project and run it anywhere.</span></div>
      </section>

      <footer className={styles.foot}>
        Free to try with daily limits. Generated apps run in your browser; nothing is deployed to a server.
        {" "}<Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link>
      </footer>
    </main>
  );
}
