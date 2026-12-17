# Demo script — talk this when you wake up

Everything below runs **with no API keys**. About five minutes end to end.

## 1. Prove the grader (30s)

```bash
npm install
npm test
```

You should see green suites: judge, match, loader, said-done, dental, pizza, cells, engine, streaming.

## 2. Free smoke across every demo (1 min)

```bash
npm run smoke
```

Opens `results/suite.html` at the end — one table of latest scores per adapter.

## 3. The talk track: late-night pizza (2 min)

```bash
npm run demo
# or by hand:
npm run eval -- run --adapter pizza --provider mock --name talk
npm run eval -- run --adapter pizza --provider mock-bug --name talk   # gate FAILS
open results/pizza/talk-v2/report.html
```

**What to say**

1. **Generic harness** — people bring *their* agent via an adapter (`run` / `fold` / `score` / `judgeSpec`). Engine never knows about pizza vs dentistry.
2. **Layered scores** (Vapi / OpenAI pattern) — Heard → Tools → Correct → Reply. A failure localizes.
3. **Fun cases**
   - `pizza-01` / `02` — happy path + argument-level tool checks
   - `pizza-03` — mid-order correction (“large → medium”) — OpenAI GPT-Live CRAWL
   - `pizza-04` — refuses free+guarantee scam; **forbiddenCalls** + **said≠done** (Hamming / Coval)
4. **Gate** — `mock-bug` books the wrong size and invents free delivery → build fails. That is the product.

## 4. Optional one-liners

| Show | Command |
|---|---|
| Agent-readable JSON | `npm run eval -- run --adapter pizza --provider mock --json` |
| Streaming form | `npm run eval -- run --adapter form --provider mock --name form` |
| Settle timeout (opt-in) | `npm run eval -- run --adapter form --tag timeout --json` |
| Coding-agent skill | `.claude/skills/agent-eval/SKILL.md` |

## Subscriptions

**None for this demo.** Later, optional `OPENAI_API_KEY` for a real LLM agent; `ELEVENLABS_API_KEY` only for nicer TTS.
