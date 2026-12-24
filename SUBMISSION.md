# agent-eval — submission / pitch

A domain-agnostic **report card for voice agents**: run an agent on fixed cases,
score what it *did* against an answer key, grade what it *said* with an
evidence-anchored judge, and **fail the build** when a change gets worse.

## The problem

Voice agents fail in layers. Speech-to-text can mishear a number; the model can
call the wrong tool; the tool args can be right but the spoken confirmation can
invent a free delivery claim. A single “78%” score does not tell you which layer
broke — so teams ship regressions they cannot localize.

## What we built

| Piece | Role |
|---|---|
| **Engine** (`platform/`) | Domain-agnostic: run → fold → score → judge → gate → HTML/`summary.json` |
| **Adapter contract** | Bring your agent: `run`, `fold`, `score` and/or `judgeSpec` |
| **Four score axes** | Heard · Tools · Correct · Reply — so a failure localizes |
| **Regression gate** | Compare to the previous run of the same adapter; exit non-zero if worse |
| **Agent harness** | `--json`, fixed exit codes, `doctor`, cache, `show`/`diff` with heard/said/layer |

Scoring is **code first**. Where an LLM judge is needed (spoken reply), every
claim must quote evidence that code verifies — the measuring never trusts the
thing being measured.

## Free demos (no API key)

```bash
npm install && npm test && npm run demo    # smoke + pizza good/bad + suite.html
open results/suite.html
open results/pizza/talk-v2/report.html
```

Talk track: **[DEMO.md](./DEMO.md)**. Research map: **[RESEARCH.md](./RESEARCH.md)**.

| Demo | Story |
|---|---|
| **pizza** | Late-night order — correction, argument checks, refusal/scam path, said≠done |
| **receptionist** | Front-desk book/reschedule |
| **dental** | Clinician dictation → chart |
| **form** | Streaming segments, field revision, settle timeout |
| **brief** | Sectioned note + forbidden words / heading order |
| **snowy** | Public OpenAI realtime demo returns desk — policy order, verdict, invented refund |

## How this lines up with the field

OpenAI’s GPT-Live eval guide and NeMo Labs’ voice harness both separate
**deterministic task/state checks** from **conversational quality**, and stress
**corrections** (last intent wins). We ship that as CRAWL today: transcript or
segment replay, tool+state grading, quote-anchored reply judge. A live
sim-caller bridge (their RUN mode) is roadmap — not required to catch the
regressions teams hit first.

## Bring your own agent

Copy `adapters/sample-agent.ts`, point `run()` at your agent, define `score()` /
`judgeSpec()`, drop cases under a folder, register in `adapters/index.ts`.
Prefer `--provider mock` until the free suite is green; then optional
`OPENAI_API_KEY` (ElevenLabs only for nicer demo TTS).

## Why trust the numbers

- Shared `match.ts` primitives (dates ignore unspoken years, times normalize 12h/24h, text ignores punctuation) — unit-tested once for every domain
- Typed mismatch classes (`WRONG`, `MISSING`, `TRANSPOSED`, `UNSUPPORTED`, …)
- Replayable scoring: `eval score --run <id>` re-grades saved events with no model calls
- Cost ceiling and agent-event cache so coding agents can loop without burning keys
