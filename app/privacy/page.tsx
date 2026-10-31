import Link from "next/link";

export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <main style={{ maxWidth: 680, margin: "0 auto", padding: "40px 16px 64px", display: "grid", gap: 16, lineHeight: 1.6 }}>
      <Link href="/" className="muted" style={{ textDecoration: "none", fontSize: 13 }}>Crafting Table</Link>
      <h1>Privacy</h1>
      <p><b>What we store.</b> When you sign in with GitHub we store your GitHub user id, username and avatar URL. We store the projects you create: their name, the generated code files, your chat requests and the assistant&apos;s short summaries, and the cost each generation used. We do not receive or store your GitHub email or any repository data; the sign-in asks for public profile access only.</p>
      <p><b>What leaves our servers.</b> Your chat requests and the current project files are sent to Anthropic&apos;s API to generate code. Published apps are bundled in the visitor&apos;s browser using CodeSandbox&apos;s Sandpack service, which receives the published files. We do not sell or share your data with anyone else.</p>
      <p><b>Rate limiting.</b> To keep the free tier free, we keep a hashed record of your user id and network address for one hour per request. The hash cannot be reversed into an address.</p>
      <p><b>Cookies.</b> One signed session cookie keeps you signed in. No tracking cookies, no analytics scripts.</p>
      <p><b>Deleting your data.</b> Deleting a project removes its files and chat. To delete your account entirely, open an issue on the project&apos;s GitHub repository or contact the operator; everything tied to your GitHub id is removed.</p>
      <p className="muted" style={{ fontSize: 13 }}>Last updated 2026-10-22.</p>
    </main>
  );
}
