import { z } from "zod";
import * as api from "./api";
import { citedPapers } from "./report";
import type { Report } from "./types";

/* A shared report travels inside its own link, so nothing is stored on a server. */

const toBytes = async (stream: ReadableStream) => new Uint8Array(await new Response(stream).arrayBuffer());

export async function pack(r: Report): Promise<string> {
  const checks = Object.fromEntries(r.checks.map((c) => [c.claimId, c]));
  const papers = citedPapers({ ...r, checks }).map((p) => ({ ...p, abstract: "", authors: p.authors.slice(0, 20) }));
  const keep = new Set(papers.map((p) => p.id));
  const slim: Report = {
    ...r, papers, revised: {}, next: [],
    passages: r.passages.filter((p) => keep.has(p.paperId)),
    followUps: r.followUps.map((f) => ({ ...f, passages: f.passages.filter((p) => keep.has(p.paperId)) })),
  };
  const bytes = await toBytes(new Blob([JSON.stringify(slim)]).stream().pipeThrough(new CompressionStream("deflate-raw")));
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/* Anyone can write a link, so everything in it is checked, and only web addresses are allowed. */
const web = z.string().max(400).refine((u) => !u || /^https:\/\//.test(u));
const text = z.string().max(900);
const claims = z.array(api.claim).max(20);
const checks = z.array(z.object({ claimId: z.string().max(8), verdict: z.enum(["supported", "weak", "unsupported"]), reason: text, quote: text })).max(24);
const passages = z.array(api.passage).max(24);
const schema = z.object({
  mode: api.mode, question: z.string().max(300), createdAt: z.string().max(40), plan: api.plan,
  papers: z.array(api.paper.extend({ url: web, free: web.optional() })).max(40),
  passages, checks,
  draft: z.object({
    title: text, answer: api.claim,
    sections: z.array(z.object({ subQuestionId: z.string().max(8), heading: text, claims })).max(6),
  }),
  followUps: z.array(z.object({ question: z.string().max(300), claims, checks, passages })).max(20),
  revised: z.record(z.string(), text), yesNo: z.boolean().optional(), next: z.array(z.string()).max(5).optional(),
  studies: z.array(z.object({ paperId: z.string().max(80), stance: z.enum(["yes", "no", "mixed", "unclear"]), design: text, people: text, finding: text, quote: text })).max(20).optional(),
});

export async function unpack(code: string): Promise<Report> {
  const raw = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  const stream = new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  // Stop reading early if a tiny link unpacks into something enormous.
  const reader = stream.getReader();
  const parts: BlobPart[] = [];
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 600_000) throw new Error("too large");
    parts.push(value);
  }
  return schema.parse(JSON.parse(await new Blob(parts).text())) as Report;
}
