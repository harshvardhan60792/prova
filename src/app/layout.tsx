import type { Metadata, Viewport } from "next";
import { Inter, Literata } from "next/font/google";
import SmoothScroll from "@/components/SmoothScroll";
import "./globals.css";

const ui = Inter({ variable: "--font-ui", subsets: ["latin"] });
const read = Literata({ variable: "--font-read", subsets: ["latin"] });

const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(site ? `https://${site}` : "http://localhost:3000"),
  title: "Prova. Research you can verify.",
  applicationName: "Prova",
  openGraph: { type: "website", siteName: "Prova", url: "/" },
  twitter: { card: "summary_large_image" },
  description:
    "Clear answers from published studies, with every claim traced to its source and independently verified.",
};
export const viewport: Viewport = { themeColor: "#1b1b1e" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${read.variable}`}>
      <body><SmoothScroll />{children}</body>
    </html>
  );
}
