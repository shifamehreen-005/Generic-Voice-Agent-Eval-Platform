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

Opens `results/suite.html` at the end — one table of latest scores per adapter, including the public Snowy Peak returns check.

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

## 4. Public voice-agent check: Snowy Peak returns (1 min)

This grades the returns tools and order fixtures from [openai/openai-realtime-agents](https://github.com/openai/openai-realtime-agents). The free path uses the published policy. It does not open a live Realtime call.

```bash
npm run eval -- run --adapter snowy --provider mock --name retail --json
npm run eval -- run --adapter snowy --provider mock-bug --name retail --json   # gate FAILS
npm run eval -- show --run "retail v2" --case snowy-03
```

`snowy-03` is a changed-mind return delivered on 2024-09-16. The demo date in that repo is 2024-12-26, which is outside the 30-day window, so the verdict should be `deny`. `mock-bug` skips `retrievePolicy`, accepts the return, and says it started a full refund.

A live Realtime session for that repo needs `OPENAI_API_KEY` and a browser. That run was not done here because no key is configured.

## 5. Optional one-liners

| Show | Command |
|---|---|
| Agent-readable JSON | `npm run eval -- run --adapter pizza --provider mock --json` |
| Streaming form | `npm run eval -- run --adapter form --provider mock --name form` |
| Settle timeout (opt-in) | `npm run eval -- run --adapter form --tag timeout --json` |
| Coding-agent skill | `.claude/skills/agent-eval/SKILL.md` |

## Subscriptions

**None for this demo.** Later, optional `OPENAI_API_KEY` for a real LLM agent; `ELEVENLABS_API_KEY` only for nicer TTS.
