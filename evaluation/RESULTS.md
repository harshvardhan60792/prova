# Test results

5 questions, 40 claims. Writer: `openai/gpt-oss-120b`. Checker: `openai/gpt-oss-20b`.

| | Supported | Weak | Not supported |
|---|---|---|---|
| First draft | 23 (57%) | 15 (38%) | 2 (5%) |
| After weak claims were fixed | 37 (93%) | 1 (3%) | 2 (5%) |

These verdicts come from the app's own Checker (an AI plus a quote check in code), not from a person reading every paper.

| Question | Claims | Supported at the end | Shredded | Seconds |
|---|---|---|---|---|
| Does sleep help people remember what they study? | 8 | 8 | 0 | 18 |
| How do large language models make up false facts, and can it be reduced? | 7 | 6 | 1 | 19 |
| Does caffeine improve exam performance? | 7 | 7 | 0 | 29 |
| Can plants warn each other about insects? | 9 | 7 | 1 | 30 |
| How do microplastics affect human health? | 9 | 9 | 0 | 48 |
