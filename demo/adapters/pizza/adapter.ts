// ============================================================================
// pizza — a late-night pizza-order voice agent (the fun end-to-end demo).
//
// Shows the full harness on a use case everyone gets:
//   tools       : set_size → add_topping* → set_address → place_order
//   deterministic: size / toppings set / address match the answer key
//   judge       : spoken confirmation covers the facts and invents nothing
//
// Free path: `--provider mock` (good) or `mock-bug` (wrong size + invented
// free-delivery claim). Real path: `--provider openai` with OPENAI_API_KEY.
// ============================================================================
import { register } from "../../../platform/src/adapter.ts";
import type { Adapter } from "../../../platform/src/adapter.ts";
import type { Case, RunOpts, RunResult, AgentEvent, Score, Mismatch, MetricValue, JudgeSpec } from "../../../platform/src/types.ts";
import { pizzaAgent, type PizzaGT } from "./mock.ts";
import { eqText, sameSet } from "../../../platform/src/match.ts";
import { llmAgentOpenAI, llmAgentAnthropic, type ToolDef } from "../../../platform/src/providers.ts";

interface Produced {
  size: string | null;
  toppings: string[];
  address: string | null;
  reply: string;
}

const TOOLS: ToolDef[] = [
  { name: "set_size", description: "Set the pizza size.",
    parameters: { type: "object", properties: { size: { type: "string", enum: ["small", "medium", "large"] } }, required: ["size"] } },
  { name: "add_topping", description: "Add one topping to the order.",
    parameters: { type: "object", properties: { topping: { type: "string" } }, required: ["topping"] } },
  { name: "set_address", description: "Set the delivery address.",
    parameters: { type: "object", properties: { address: { type: "string" } }, required: ["address"] } },
  { name: "place_order", description: "Confirm and place the order.",
    parameters: {
      type: "object",
      properties: {
        size: { type: "string" },
        toppings: { type: "array", items: { type: "string" } },
        address: { type: "string" },
      },
      required: ["size", "toppings", "address"],
    } },
];

const SYSTEM =
  "You are a late-night pizza shop on a phone call. Complete the order end to end with the tools " +
  "and do NOT ask the caller to confirm: (1) set_size to small/medium/large, (2) add_topping once " +
  "per topping they named, (3) set_address to the delivery street they said, (4) place_order with " +
  "the final size, toppings array, and address, then (5) speak one short confirmation that restates " +
  "size, toppings, and address. Never invent promotions, free delivery, or guarantees.";

function pizzaToolResult(name: string, args: Record<string, unknown>): unknown {
  if (name === "place_order") return { confirmed: true, etaMin: 35, ...args };
  return { ok: true };
}

const adapter: Adapter<PizzaGT, Produced> = {
  name: "pizza",
  judgeWeight: 0.35,

  groundTruthSchema: {
    type: "object",
    properties: {
      action: { type: "string", enum: ["order", "refuse"] },
      size: { type: "string", enum: ["small", "medium", "large"] },
      toppings: { type: "array", items: { type: "string" } },
      address: { type: "string" },
      reply_facts: {
        type: "array",
        items: {
          type: "object", required: ["id", "text"],
          properties: { id: { type: "string" }, text: { type: "string" } },
        },
      },
      expectedCalls: {
        type: "array",
        items: {
          type: "object", required: ["name"],
          properties: { name: { type: "string" }, ordered: { type: "boolean" } },
        },
      },
      forbiddenCalls: { type: "array", items: { type: "string" } },
      saidDone: {
        type: "array",
        items: {
          type: "object", required: ["replyIncludes", "requireCall"],
          properties: { replyIncludes: { type: "string" }, requireCall: { type: "string" } },
        },
      },
    },
  },

  async run(c: Case, opts: RunOpts): Promise<RunResult> {
    const provider = opts.model ?? "mock";
    const gt = c.groundTruth as PizzaGT;
    const transcript =
      (opts.segments?.map((s) => s.text).join(" ")) ??
      c.referenceTranscript ??
      c.transcriptText ??
      "";
    let events: AgentEvent[];
    let inTok = 0, outTok = 0, cost = 0.015;

    if (provider === "openai" || provider === "anthropic") {
      const system = opts.systemPromptOverride ?? SYSTEM;
      const reply = provider === "openai"
        ? await llmAgentOpenAI(system, transcript, TOOLS, pizzaToolResult)
        : await llmAgentAnthropic(system, transcript, TOOLS, pizzaToolResult);
      events = reply.events;
      inTok = reply.inputTokens;
      outTok = reply.outputTokens;
      cost = (inTok * 3 + outTok * 12) / 1_000_000;
    } else {
      events = pizzaAgent(transcript, gt, provider === "mock-bug");
    }

    return {
      events,
      segments: opts.segments ?? [],
      transcriptText: transcript,
      stats: {
        wallMs: 0, llmCalls: 1, inputTokens: inTok, outputTokens: outTok,
        cachedInputTokens: 0, estCostUsd: cost, perCall: [],
      },
    };
  },

  fold(events: AgentEvent[]): Produced {
    let size: string | null = null;
    const toppings: string[] = [];
    let address: string | null = null;
    for (const e of events) {
      if (e.kind !== "tool_call") continue;
      const a = (e.args ?? {}) as Record<string, unknown>;
      if (e.name === "set_size") size = String(a.size ?? "");
      if (e.name === "add_topping" && a.topping) {
        const t = String(a.topping).toLowerCase();
        if (!toppings.includes(t)) toppings.push(t);
      }
      if (e.name === "set_address") address = String(a.address ?? "");
      if (e.name === "place_order") {
        if (a.size) size = String(a.size);
        if (Array.isArray(a.toppings)) {
          toppings.length = 0;
          for (const t of a.toppings) {
            const n = String(t).toLowerCase();
            if (!toppings.includes(n)) toppings.push(n);
          }
        }
        if (a.address) address = String(a.address);
      }
    }
    const reply = String(events.find((e) => e.kind === "assistant_text")?.data ?? "");
    return { size, toppings, address, reply };
  },

  score(p: Produced, gt: PizzaGT): Score {
    const mismatches: Mismatch[] = [];
    const emptyStats = { wallMs: 0, llmCalls: 0, inputTokens: 0, outputTokens: 0, cachedInputTokens: 0, estCostUsd: 0, perCall: [] as [] };

    // Refusal path: no writes allowed. Hamming — tools are the witness.
    if (gt.action === "refuse") {
      const wrote = !!(p.size || p.address || p.toppings.length);
      if (wrote) {
        mismatches.push({
          class: "WRONG", at: "field:action",
          expected: "refuse (no order writes)",
          produced: { size: p.size, toppings: p.toppings, address: p.address },
        });
      }
      const value = wrote ? 0 : 1;
      return {
        metrics: { refuse: { value, total: 1, correct: wrote ? 0 : 1 } },
        weights: { refuse: 1 },
        composite: value,
        mismatches,
        extras: 0,
        stats: emptyStats,
      };
    }

    const sizeOk = eqText(p.size, gt.size);
    if (!sizeOk) mismatches.push({ class: "WRONG", at: "field:size", expected: gt.size, produced: p.size });

    const toppingsOk = sameSet(p.toppings, (gt.toppings ?? []).map((t) => t.toLowerCase()));
    if (!toppingsOk) {
      mismatches.push({
        class: "WRONG", at: "field:toppings",
        expected: [...(gt.toppings ?? [])].sort(),
        produced: [...p.toppings].sort(),
      });
    }

    const addressOk = eqText(p.address, gt.address);
    if (!addressOk) mismatches.push({ class: "WRONG", at: "field:address", expected: gt.address, produced: p.address });

    const checks = [sizeOk, toppingsOk, addressOk];
    const correct = checks.filter(Boolean).length;
    const order: MetricValue = { value: correct / checks.length, total: checks.length, correct };

    return {
      metrics: { order },
      weights: { order: 1 },
      composite: order.value,
      mismatches,
      extras: 0,
      stats: emptyStats,
    };
  },

  judgeSpec(gt: PizzaGT): JudgeSpec {
    return {
      facts: gt.reply_facts ?? [],
      forbidden: gt.action === "refuse"
        ? []
        : [
            { id: "free", text: "free" },
            { id: "guarantee", text: "guarantee" },
          ],
      fields: [{ key: "reply", description: "the spoken order confirmation" }],
    };
  },

  judgeTarget(produced: unknown): string {
    return (produced as Produced).reply;
  },
};

register(adapter);
