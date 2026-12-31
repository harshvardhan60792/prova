import type { Metadata, Viewport } from "next";
import { Inter, Literata } from "next/font/google";
import "./globals.css";

const ui = Inter({ variable: "--font-ui", subsets: ["latin"] });
const read = Literata({ variable: "--font-read", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Paper Trail. Research you can verify.",
  description:
    "Clear answers from published studies, with every claim traced to its source and independently verified.",
};
export const viewport: Viewport = { themeColor: "#1b1b1e" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${read.variable}`}>
      <body>{children}</body>
    </html>
  );
}
