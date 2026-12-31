export interface SubQuestion {
  id: string;
  question: string;
  /** Short keyword phrase sent to the paper databases. */
  keywords: string;
}

export type Kind = "Meta-analysis" | "Systematic review" | "Guideline" | "Clinical trial" | "Review" | "Preprint";

export interface Paper {
  id: string;
  title: string;
  authors: string[];
  year: string;
  url: string;
  abstract: string;
  source: "arXiv" | "Europe PMC" | "Your PDF";
  journal?: string;
  doi?: string;
  /** What sort of publication it is, when the database says. */
  kind?: Kind;
  citations?: number;
  /** Free full text, if there is any. */
  free?: string;
}

/** A small piece of a paper's abstract. This is what RAG retrieves. */
export interface Passage {
  id: string;
  paperId: string;
  text: string;
  subQuestionId: string;
  /** Meaning similarity, from embeddings. Roughly 0 to 1. */
  similarity: number;
  /** Rank by exact keyword match (1 is best), or null if no word matched. */
  keywordRank: number | null;
}

export interface Claim {
  id: string;
  text: string;
  passageIds: string[];
}

export interface Section {
  subQuestionId: string;
  heading: string;
  claims: Claim[];
}

export interface Draft {
  title: string;
  /** The short answer. It is a claim too, so the Checker tests it like the rest. */
  answer: Claim;
  sections: Section[];
}

export type Verdict = "supported" | "weak" | "unsupported";

export interface Check {
  claimId: string;
  verdict: Verdict;
  reason: string;
  /** Words copied from the source that back the claim. */
  quote: string;
}

/** "ask" answers a question. "claim" tests a statement someone heard. */
export type Mode = "ask" | "claim";

export type Stance = "yes" | "no" | "mixed" | "unclear";

/** One study at a glance, read from its abstract. */
export interface Study {
  paperId: string;
  /** What it says about a yes-or-no question. "unclear" unless a real quote backs it. */
  stance: Stance;
  design: string;
  people: string;
  finding: string;
  quote: string;
}

export interface FollowUp {
  question: string;
  claims: Claim[];
  checks: Check[];
  passages: Passage[];
}

export interface Report {
  mode: Mode;
  followUps: FollowUp[];
  question: string;
  createdAt: string;
  plan: SubQuestion[];
  papers: Paper[];
  passages: Passage[];
  draft: Draft;
  checks: Check[];
  /** Original wording of claims the Writer had to fix, by claim id. */
  revised: Record<string, string>;
  /** True when the question can be answered yes or no, so studies can be tallied. */
  yesNo?: boolean;
  studies?: Study[];
  /** Questions worth asking next. */
  next?: string[];
}
