# Prova

**[Open the live app](https://prova-nine-omega.vercel.app)**

[![Watch the 21-second Prova video](docs/prova.jpg)](https://prova-nine-omega.vercel.app/video.html)

*Select the picture to watch the 21-second video. It replays a real report, sped up.*

**Research you can verify.** Ask a question and Prova answers it using real research papers. Every sentence in the answer shows which paper it came from.

## Try it

Open **[prova-nine-omega.vercel.app](https://prova-nine-omega.vercel.app)** and type a question. There is nothing to install and no account to make.

Some questions to try:

- Can plants warn each other about insects?
- Does intermittent fasting work better than normal dieting?
- Creatine causes hair loss *(choose Fact-check)*

## Why it is different

AI chatbots can state false things confidently. Prova works in a way that makes this harder:

1. It finds real papers first.
2. The AI may only write from what those papers say.
3. A second AI checks every claim against its source.
4. Claims that are not supported are shredded.

It can still make mistakes, so each claim links to its paper.

## How it works

```mermaid
flowchart LR
  Q[Your question] --> P[Plan]
  P --> S[Search papers]
  S --> R[Pick the best lines]
  R --> W[Write]
  W --> C[Check]
  C -- needs work --> W
  C -- supported --> O[Your report]
  C -- not supported --> X[Shredder]
```

| Step | What happens |
|---|---|
| Plan | The question is split into three smaller ones. Slang and spelling mistakes are turned into research words. |
| Search | Two free libraries are searched: Europe PMC (health and biology) and arXiv (AI, physics and maths). Off-topic papers are removed. |
| Pick | The paper summaries are cut into short pieces. The pieces closest to your question are kept. |
| Write | The AI writes the report from those pieces only. |
| Check | A different AI marks each claim as supported, partly supported or not supported. |

This method is called **RAG** (Retrieval-Augmented Generation): look things up first, then write. It is like an open-book exam.

## What you can do

- **Ask** a question and get a short answer, then a full report.
- **Fact-check** something you heard.
- **Add your own PDFs** (up to 3).
- **Ask follow-up questions** about the same papers.
- **See where the studies stand:** how many say yes, no or mixed.
- **Compare studies** side by side.
- **Filter** to the last five years, or to reviews and trials only.
- **Ask in your own language.**
- **Listen** to the report, or just the part you select.
- **Save or share** it: PDF, Word, spreadsheet, reference formats or a link.

## Limits

- It reads the summaries of papers (abstracts), not the full text.
- The checker is also an AI and can be wrong. It cannot tell whether a study was done well.
- "Where the studies stand" counts only the studies in that report, not all research.
- From your own PDFs it reads about the first 55,000 characters. Scanned PDFs do not work.
- Text from your PDFs is sent to the server and to the AI provider (Groq), so do not add private files.
- The AI is on a free plan, so there is a daily limit.

## For developers

You only need this part if you want to run your own copy.

### Where the code is

| Step | What happens | Code |
|---|---|---|
| Plan | Splits the question into three that papers can answer | `src/lib/agents.ts` |
| Search | Queries arXiv and Europe PMC, adds the best-known reviews and trials, removes duplicates and retracted papers | `src/lib/papers.ts` |
| Shortlist | Keeps the best few papers for each question, by title meaning, keywords and strength of evidence | `src/lib/retrieve.ts` |
| Chunk | Cuts those abstracts into three-sentence passages that overlap by one | `src/lib/chunk.ts` |
| Embed | Turns each passage into 512 numbers that stand for its meaning | `src/lib/embed.ts` |
| Retrieve | Ranks passages by meaning (cosine similarity) and keywords (BM25), then merges both rankings | `src/lib/retrieve.ts` |
| Write | Writes claims from those passages only, each with passage ids | `src/lib/agents.ts` |
| Check | A different model gives a verdict and copies out a quote | `src/lib/agents.ts` |
| Fix | Weak claims are rewritten once and checked again | `src/lib/agents.ts` |
| Read | Notes each cited study's design, people, finding and position | `src/lib/agents.ts` |
| Follow up | Searches the same papers again for a new question, then writes and checks | `src/app/api/follow/route.ts` |

Three rules do not depend on AI at all. A claim with no real passage id is rejected. A "supported" verdict is downgraded if its quote does not appear in the source, or if the claim contains a number its source does not.

There is also a limit on how often one visitor can ask. It is kept in one server's memory, so it slows misuse but does not fully stop it.

### The 3D scene

`src/scene/PaperWorld.ts` draws everything with three.js, in real time. There is no video. The whole scene depends on one number, `progress`, from 0 to 5. On the home page, scrolling sets it. During a real search the agents set it, and the sheets carry the titles of the papers that were actually found. It stops drawing when the tab or the scene is out of view, and visitors who ask for reduced motion get still pictures.

While a report is being made, `src/scene/Crew.ts` draws the agents as a crew of cursors. They do the moving: papers reach the wall because a cursor carried them, off-topic ones are thrown out, the best line on each page is marked, and the report is typed into place.

### Checking the search results (Corrective RAG)

Before anything is written, `runScreen` in `src/lib/agents.ts` reads the titles and drops papers that only share a word with the question. If too few are left, the Planner is told which terms failed and the search runs once more with different ones. If there is still nothing, Prova says so and lists the closest studies.

To stay smooth, everything is sent to the graphics chip before the first frame, scroll handling does no layout work, and the scene watches its own frame rate and lowers its detail on slower devices.

### Run it on your computer

You need Node 20.9 or later and a free [Groq key](https://console.groq.com/keys).

```bash
npm install
cp .env.example .env.local   # then paste your key into .env.local
npm run dev
```

`npm test` runs the tests. `npm run evaluate` runs 20 real questions and writes `evaluation/RESULTS.md`; if it reaches Groq's free limit, run it again later and it continues.

### Put it online

Import the repository on [Vercel](https://vercel.com/new), add `GROQ_API_KEY` under Environment Variables, and deploy.

### Built with

Next.js, Groq, and the [Universal Sentence Encoder](https://www.npmjs.com/package/@energetic-ai/embeddings) running on the server. Papers come from [arXiv](https://arxiv.org) and [Europe PMC](https://europepmc.org). The 3D scene uses [three.js](https://threejs.org), PDFs are read with [PDF.js](https://mozilla.github.io/pdf.js/), Word files are made with [docx](https://docx.js.org), scrolling uses [Lenis](https://lenis.darkroom.engineering), and the report's shredder is from [React Bits](https://reactbits.dev) (licence in `src/vendor/react-bits`).

Thank you to arXiv for use of its open access interoperability.
