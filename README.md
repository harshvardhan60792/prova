# Prova

**[Open the live app](https://prova-nine-omega.vercel.app)**

[![Watch the 21-second Prova video](docs/prova.jpg)](https://github.com/harshvardhan60792/prova/blob/main/docs/prova.mp4)

*Select the picture to watch the 21-second video. It replays a real report, sped up.*

**Research you can verify.** Ask a question and get a clear answer from published studies, with every claim traced to its source. A second AI model tests each claim, and anything unsupported is shredded.

AI models often state false things confidently. Prova limits the model to passages it has just looked up, makes it name a source for each claim, and has a second model check the first.

## What you can do

- **Ask a question** and get a short answer first, then a report with a source for every claim.
- **Check a claim** you heard. It looks for evidence for it and against it.
- **Add your own PDFs** (up to 3). Their text is read in the browser and searched with the published papers, or on its own.
- **Ask follow-ups** about the same papers. Those answers are checked too.
- **See where the studies stand.** Yes-or-no questions show how many cited studies say yes, no or mixed, with reviews and trials outlined.
- **Compare the studies** side by side: design, who was studied, the finding, times cited, and a link to the free full text when there is one.
- **Export** to PDF, Word, a spreadsheet (CSV), Zotero or Mendeley (RIS), BibTeX, or APA references.
- **Share a report** with a link. The report travels inside the link, so nothing is stored on a server.
- **Narrow the search** to the last five years, or to reviews and trials only. Retracted papers and study protocols are left out.
- **Ask in your own language.** The search runs in English and the report comes back in the language you used.
- **Listen** to the whole report, one section or any words you select. Pause, resume, skip, change speed and choose a voice.
- **Ask it your way.** Slang and spelling mistakes are fine: questions are turned into the terms researchers use.
- **Come back later.** Finished reports are kept in your own browser.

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

## The 3D scene

`src/scene/PaperWorld.ts` draws everything with three.js, in real time. There is no video. The whole scene depends on one number, `progress`, from 0 to 5. On the home page, scrolling sets it. During a real search the agents set it, and the sheets carry the titles of the papers that were actually found. It stops drawing when the tab or the scene is out of view, and visitors who ask for reduced motion get still pictures.

While a report is being made, `src/scene/Crew.ts` draws the agents as a crew of cursors. They do the moving: papers reach the wall because a cursor carried them, off-topic ones are thrown out, the best line on each page is marked, and the report is typed into place.

### Corrective RAG

Before anything is written, `runScreen` in `src/lib/agents.ts` reads the titles and drops papers that only share a word with the question. If too few are left, the Planner is told which terms failed and the search runs once more with different ones. If there is still nothing, Prova says so and lists the closest studies.

To stay smooth, everything is sent to the graphics chip before the first frame, scroll handling does no layout work, and the scene watches its own frame rate and lowers its detail on slower devices.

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

- It reads abstracts of published papers, not the full text. From your own PDFs it reads about the first 55,000 characters, and scanned PDFs do not work.
- The text of an added PDF is sent to the server and to Groq, so do not add private files.
- The Checker confirms that a claim matches its passage. It cannot judge whether the study was good.
- "Where the studies stand" counts only the studies cited in that report. It is not a vote of all research.
- The Checker is an AI and can be wrong, which is why every claim links to its paper.
- The visitor limit is kept in one server's memory, so it slows misuse but does not fully stop it.

## Built with

Next.js, Groq, and the [Universal Sentence Encoder](https://www.npmjs.com/package/@energetic-ai/embeddings) running on the server. Papers come from [arXiv](https://arxiv.org) and [Europe PMC](https://europepmc.org). The 3D scene uses [three.js](https://threejs.org), PDFs are read with [PDF.js](https://mozilla.github.io/pdf.js/), Word files are made with [docx](https://docx.js.org), scrolling uses [Lenis](https://lenis.darkroom.engineering), and the report's shredder is from [React Bits](https://reactbits.dev) (licence in `src/vendor/react-bits`).

Thank you to arXiv for use of its open access interoperability.
