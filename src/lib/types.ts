export interface SubQuestion {
  id: string;
  question: string;
  /** Short keyword phrase sent to the paper databases. */
  keywords: string;
}

export interface Paper {
  id: string;
  title: string;
  authors: string[];
  year: string;
  url: string;
  abstract: string;
  source: "arXiv" | "Europe PMC";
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

export interface Report {
  question: string;
  createdAt: string;
  plan: SubQuestion[];
  papers: Paper[];
  passages: Passage[];
  draft: Draft;
  checks: Check[];
  /** Original wording of claims the Writer had to fix, by claim id. */
  revised: Record<string, string>;
}
