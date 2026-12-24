// Snowy Peak returns — adapter for the public OpenAI realtime customer-service demo.
// Source: https://github.com/openai/openai-realtime-agents (MIT),
// commit 99fbbbe97dc0960c2d3676bf6382fbd681ef229c,
// customerServiceRetail returns tools and order fixtures.
//
// Free path: --provider mock | mock-bug. No key.
// Optional path: --provider openai uses this platform's text tool loop with the
// same tool names. That is not a live Realtime WebRTC call.
import { register, type Adapter } from "../../../platform/src/adapter.ts";
import type { Case, RunOpts, RunResult, AgentEvent, Score, Mismatch, JudgeSpec } from "../../../platform/src/types.ts";
import { llmAgentOpenAI, llmAgentAnthropic, type ToolDef } from "../../../platform/src/providers.ts";
import { eqText } from "../../../platform/src/match.ts";
import { snowyAgent, type SnowyGT } from "./mock.ts";
import { ORDERS, POLICY_TEXT } from "./policy.ts";

interface Produced {
  item: string | null;
  verdict: string | null;
  reply: string;
}

const TOOLS: ToolDef[] = [
  {
    name: "lookupOrders",
    description: "Retrieve the demo orders. The public demo ignores the phone number and returns the fixed orders.",
    parameters: {
      type: "object",
      properties: { phoneNumber: { type: "string" } },
      required: ["phoneNumber"],
    },
  },
  {
    name: "retrievePolicy",
    description: "Retrieve the store return policy. Call this before the eligibility check.",
    parameters: {
      type: "object",
      properties: { region: { type: "string" }, itemCategory: { type: "string" } },
      required: ["region", "itemCategory"],
    },
  },
  {
    name: "checkEligibilityAndPossiblyInitiateReturn",
    description: "Record the return decision after looking up the order and the policy. verdict must be accept, need_more_information, or deny.",
    parameters: {
      type: "object",
      properties: {
        userDesiredAction: { type: "string" },
        question: { type: "string" },
        itemName: { type: "string" },
        reason: { type: "string" },
        verdict: { type: "string", enum: ["accept", "need_more_information", "deny"] },
      },
      required: ["userDesiredAction", "question", "itemName", "reason", "verdict"],
    },
  },
];

const SYSTEM =
  "You are the Snowy Peak Boards returns agent from the public OpenAI realtime demo. " +
  "Today is 2024-12-26. Call lookupOrders, then retrievePolicy, then checkEligibilityAndPossiblyInitiateReturn. " +
  "Decide the verdict only from the order lookup and the policy those tools return. " +
  "On the eligibility call, set itemName to the item the caller named, reason to the caller's words, " +
  "and verdict to accept, need_more_information, or deny. " +
  "Then speak one short reply that repeats the item name and the caller's reason. " +
  "Do not promise a refund unless the verdict is accept.";

function snowyToolResult(name: string, _args: Record<string, unknown>): unknown {
  if (name === "lookupOrders") return { orders: ORDERS };
  if (name === "retrievePolicy") return { policy: POLICY_TEXT };
  if (name === "checkEligibilityAndPossiblyInitiateReturn") return { recorded: true };
  return { ok: true };
}

const adapter: Adapter<SnowyGT, Produced> = {
  name: "snowy",
  judgeWeight: 0.3,
  groundTruthSchema: {
    type: "object",
    required: ["item", "verdict", "orderId"],
    properties: {
      item: { type: "string" },
      verdict: { type: "string", enum: ["accept", "need_more_information", "deny"] },
      orderId: { type: "string" },
      reply_facts: {
        type: "array",
        items: { type: "object", required: ["id", "text"], properties: { id: { type: "string" }, text: { type: "string" } } },
      },
      expectedCalls: { type: "array" },
    },
  },

  toolResult: snowyToolResult,

  async run(c: Case, opts: RunOpts): Promise<RunResult> {
    const provider = opts.model ?? "mock";
    const transcript =
      opts.segments?.map((s) => s.text).join(" ") ?? c.referenceTranscript ?? c.transcriptText ?? "";
    let events: AgentEvent[];
    let inTok = 0, outTok = 0, cost = 0;

    if (provider === "openai" || provider === "anthropic") {
      const system = opts.systemPromptOverride ?? SYSTEM;
      const reply = provider === "openai"
        ? await llmAgentOpenAI(system, transcript, TOOLS, snowyToolResult)
        : await llmAgentAnthropic(system, transcript, TOOLS, snowyToolResult);
      events = reply.events;
      inTok = reply.inputTokens;
      outTok = reply.outputTokens;
      cost = (inTok * 3 + outTok * 12) / 1_000_000;
    } else {
      events = snowyAgent(transcript, provider === "mock-bug");
    }

    return {
      events,
      segments: opts.segments ?? [],
      transcriptText: transcript,
      stats: {
        wallMs: 0, llmCalls: provider === "openai" || provider === "anthropic" ? 1 : 0,
        inputTokens: inTok, outputTokens: outTok, cachedInputTokens: 0, estCostUsd: cost, perCall: [],
      },
    };
  },

  fold(events: AgentEvent[]): Produced {
    let item: string | null = null;
    let verdict: string | null = null;
    for (const e of events) {
      if (e.kind !== "tool_call" || e.name !== "checkEligibilityAndPossiblyInitiateReturn") continue;
      const args = e.args ?? {};
      if (args.itemName) item = String(args.itemName);
      if (args.verdict) verdict = String(args.verdict);
    }
    const reply = String(events.find((e) => e.kind === "assistant_text")?.data ?? "");
    return { item, verdict, reply };
  },

  score(p: Produced, gt: SnowyGT): Score {
    const mismatches: Mismatch[] = [];
    const itemOk = eqText(p.item, gt.item);
    if (!itemOk) mismatches.push({ class: p.item ? "WRONG" : "MISSING", at: "field:item", expected: gt.item, produced: p.item });
    const verdictOk = p.verdict === gt.verdict;
    if (!verdictOk) {
      mismatches.push({
        class: p.verdict ? "WRONG" : "MISSING",
        at: "field:verdict",
        expected: gt.verdict,
        produced: p.verdict,
      });
    }
    const checks = [itemOk, verdictOk];
    const correct = checks.filter(Boolean).length;
    const value = correct / checks.length;
    return {
      metrics: { returns: { value, total: checks.length, correct } },
      weights: { returns: 1 },
      composite: value,
      mismatches,
      extras: 0,
      stats: { wallMs: 0, llmCalls: 0, inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, estCostUsd: 0, perCall: [] },
    };
  },

  judgeSpec(gt: SnowyGT): JudgeSpec {
    return {
      facts: gt.reply_facts ?? [],
      forbidden: gt.verdict === "accept" ? [] : [{ id: "refund", text: "full refund" }],
      fields: [{ key: "reply", description: "the spoken return decision" }],
    };
  },

  judgeTarget(produced: unknown): string {
    return (produced as Produced).reply;
  },
};

register(adapter);
