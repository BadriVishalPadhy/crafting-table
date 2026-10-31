import type { Metadata } from "next";
import { Hanken_Grotesk, Space_Mono } from "next/font/google";
import "./globals.css";

const body = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-body" });
const mono = Space_Mono({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-mono" });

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
