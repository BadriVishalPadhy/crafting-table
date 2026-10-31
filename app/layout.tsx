import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const body = Geist({ subsets: ["latin"], variable: "--font-body" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: { default: "Crafting Table", template: "%s | Crafting Table" },
  description: "Describe a frontend. Watch it build. Edit the code. Publish it.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning on both: browser extensions (Dark Reader, ColorZilla, …) inject attributes
    // on <html> and <body> before React loads; without this, dev mode can enter a reload loop.
    <html lang="en" className={`${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
