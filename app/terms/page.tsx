import Link from "next/link";

export const metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <main style={{ maxWidth: 680, margin: "0 auto", padding: "40px 16px 64px", display: "grid", gap: 16, lineHeight: 1.6 }}>
      <Link href="/" className="muted" style={{ textDecoration: "none", fontSize: 13 }}>Crafting Table</Link>
      <h1>Terms</h1>
      <p><b>What this is.</b> Crafting Table generates frontend code from your descriptions and previews it in your browser. It is offered free with usage limits that can change at any time.</p>
      <p><b>Your code is yours.</b> You own the files generated in your projects and can download or publish them freely. We claim no rights to them.</p>
      <p><b>Fair use.</b> Do not use Crafting Table to generate content that is illegal, that impersonates others, or that collects credentials or payments under false pretenses. Published apps that do this are removed. Automated or scripted use of the generator is not allowed.</p>
      <p><b>No warranty.</b> Generated code can be wrong. Published links can go away if the service changes. Download anything you care about.</p>
      <p><b>Account removal.</b> We may suspend accounts that abuse the free limits or break these terms.</p>
      <p className="muted" style={{ fontSize: 13 }}>Last updated 2026-10-22.</p>
    </main>
  );
}
