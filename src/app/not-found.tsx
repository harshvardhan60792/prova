import type { Metadata } from "next";
import Link from "next/link";
import Nav from "@/components/Nav";

export const metadata: Metadata = { title: "Page not found. Prova" };

export default function NotFound() {
  return (
    <>
      <Nav action="Get started" />
      <main className="failed">
        <h1>This page does not exist.</h1>
        <Link className="btn" href="/">Go to Prova</Link>
      </main>
    </>
  );
}
