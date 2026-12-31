import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk, Literata } from "next/font/google";
import "./globals.css";

const ui = Familjen_Grotesk({ variable: "--font-ui", subsets: ["latin"] });
const read = Literata({ variable: "--font-read", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Paper Trail: research answers that show their papers",
  description:
    "Four AI agents read real research, write a short report, then shred every claim the papers do not back.",
};
export const viewport: Viewport = { themeColor: "#1f3d33" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${read.variable}`}>
      <body>{children}</body>
    </html>
  );
}
