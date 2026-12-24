# Research map — how this platform lines up with the field

Sources used while building: OpenAI GPT-Live eval guide, NVIDIA NeMo Labs voice harness,
VoiceAgentBench, Vapi Evals/Simulations docs, LiveKit agent tests, Retell simulations,
voicetest (open-source cross-platform harness), Hamming tool-workflow testing, Coval
simulation + API-state metrics.

## What peers do

| Pattern | Who | What we ship |
|---|---|---|
| Decision checks at a fixed context (tool choice, args) | Vapi Evals, LiveKit unit tests | `expectedCalls` + adapter `score()` — including **argument-level** checks |
| Outcome / task completion | Vapi Simulations, Coval | Folded ground truth + regression **gate** |
| Transcript ≠ tool trace as separate witnesses | Hamming | `saidDone` + `FORBIDDEN_CALL` in the engine (`saidDone.ts`) |
| Backend / terminal state | Coval API State, Hamming terminal state | Deterministic `score()` on folded state (booking, chart, order, refuse) |
| Evidence-anchored LLM judge | OpenAI cookbook, NeMo NL assertions | Quote-anchored judge; unanchored claims discarded |
| Mid-call corrections (last intent wins) | OpenAI restaurant_003 example | `pizza-03` + last-size parser |
| Refusal / no-write paths | Hamming forbidden tools | `pizza-04` + `forbiddenCalls` |
| Crawl → Walk → Run | OpenAI | Transcript/segments = Crawl; `audioFile`+STT = Walk; live sim-caller = roadmap |
| Portable cases outside one vendor | Tough Tongue / voicetest advice | Plain JSON cases + adapter contract — not locked to Vapi/Retell/LiveKit |

## What we deliberately did *not* build yet

- Live multi-turn sim-caller over telephony (Hamming/Coval/Vapi voice Simulations) — needs keys and infra
- Cross-vendor AgentGraph import (voicetest) — out of scope for a domain-agnostic scorer
- Human review queues for judge calibration (Coval) — provenance gold/silver is the hook

Those are phase-2. The free path already demonstrates the same *grading ideas* peers charge for.

## Checked 2026-12-24

Primary sources re-read for this pass:

- Vapi: [Evals](https://docs.vapi.ai/observability/evals-quickstart) check the next decision in a fixed text context. [Simulations](https://docs.vapi.ai/observability/simulations-overview) run a full chat or voice conversation. Vapi says Evals do not test speech recognition, audio quality, or turn-taking.
- Coval: a run combines an agent, a persona, a test set, and metrics, including deterministic API-state checks. Source: [Coval simulations](https://docs.coval.ai/concepts/simulations/overview) and [metrics](https://docs.coval.ai/concepts/metrics/overview).
- Pipecat Evals: scripted turns or a simulated caller, in text or audio, against the same agent pipeline. Source: [Pipecat Evals overview](https://docs.pipecat.ai/pipecat/evals/overview).
- LiveKit: unit tests assert tool calls turn by turn; simulations cover longer conversations. Source: [LiveKit testing overview](https://docs.livekit.io/agents/start/testing/).
- Public agent used for the end-to-end check: [openai/openai-realtime-agents](https://github.com/openai/openai-realtime-agents), MIT, customer-service retail scenario. Its README says the live demo needs an OpenAI key and a browser, and that the demo verification tools always return success.

What this platform still does not do: place a live phone or WebRTC call to an arbitrary hosted agent.
