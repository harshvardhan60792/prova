# Paper Trail

Ask a question. Four AI agents find real research papers, write a short report from them, then check every claim against its source. Claims the papers do not back go through a shredder.

AI models often state false things confidently. Paper Trail limits the model to passages it has just looked up, makes it name a source for each claim, and has a second model check the first.

## How it works

```mermaid
flowchart LR
  Q[Question] --> P[Planner<br/>3 smaller questions]
  P --> S[Searcher<br/>arXiv + Europe PMC]
  S --> R[Retrieval<br/>best passages]
  R --> W[Writer<br/>claims with sources]
  W --> C[Checker<br/>verdict + quote]
  C -- weak --> W
  C -- supported --> O[Report]
  C -- not supported --> X[Shredder]
```

| Step | What happens | Code |
|---|---|---|
| Plan | Splits the question into three that papers can answer | `src/lib/agents.ts` |
| Search | Queries arXiv and Europe PMC, removes duplicates | `src/lib/papers.ts` |
| Shortlist | Keeps the best few papers for each question, by title meaning and keywords | `src/lib/retrieve.ts` |
| Chunk | Cuts those abstracts into three-sentence passages that overlap by one | `src/lib/chunk.ts` |
| Embed | Turns each passage into 512 numbers that stand for its meaning | `src/lib/embed.ts` |
| Retrieve | Ranks passages by meaning (cosine similarity) and keywords (BM25), then merges both rankings | `src/lib/retrieve.ts` |
| Write | Writes claims from those passages only, each with passage ids | `src/lib/agents.ts` |
| Check | A different model gives a verdict and copies out a quote | `src/lib/agents.ts` |
| Fix | Weak claims are rewritten once and checked again | `src/lib/agents.ts` |

Two rules do not depend on AI at all: a claim with no real passage id is rejected, and a "supported" verdict is downgraded if its quote does not appear in the source.

## Run it

You need Node 20.9 or later and a free [Groq key](https://console.groq.com/keys).

```bash
npm install
cp .env.example .env.local   # then paste your key into .env.local
npm run dev
```

`npm test` runs the tests. `npm run evaluate` runs 20 real questions and writes `evaluation/RESULTS.md`; if it reaches Groq's free limit, run it again later and it continues.

## Deploy

Import the repository on [Vercel](https://vercel.com/new), add `GROQ_API_KEY` under Environment Variables, and deploy.

## Limits

- It reads abstracts, not full papers.
- The Checker confirms that a claim matches its passage. It cannot judge whether the study was good.
- The Checker is an AI and can be wrong, which is why every claim links to its paper.
- The visitor limit is kept in one server's memory, so it slows misuse but does not fully stop it.

## Built with

Next.js, Groq, and the [Universal Sentence Encoder](https://www.npmjs.com/package/@energetic-ai/embeddings) running on the server. Papers come from [arXiv](https://arxiv.org) and [Europe PMC](https://europepmc.org). The shredder, contour hills, split-flap board, hold button, liquid gauge and status marks are from [React Bits](https://reactbits.dev) (licence in `src/vendor/react-bits`), and the thinking animations are from [thinking-orbs](https://www.npmjs.com/package/thinking-orbs).

Thank you to arXiv for use of its open access interoperability.
