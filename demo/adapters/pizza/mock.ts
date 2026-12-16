// ============================================================================
// mock.ts — offline late-night pizza voice agent (free, no API key).
//
// Parses a caller's order from the transcript and fires tools. "mock-bug"
// books the wrong size and invents a free-delivery claim so the gate and
// the judge have something real to catch.
// ============================================================================
import type { AgentEvent } from "../../../platform/src/types.ts";

export interface PizzaGT {
  action?: "order" | "refuse";
  size?: "small" | "medium" | "large";
  toppings?: string[];
  address?: string;
  reply_facts?: { id: string; text: string }[];
  expectedCalls?: unknown;
  forbiddenCalls?: string[];
  saidDone?: { replyIncludes: string; requireCall: string }[];
}

// Match delivery phrasing only — never a bare "to" (that steals "I'd like to order…").
const ADDR_RE = /deliver(?:ed|y)?\s+(?:to|at)\s+(.+?)(?:\s+please)?(?:[.!?]|$)/gi;
const TOPPING_WORDS = [
  "pepperoni", "mushroom", "mushrooms", "onion", "onions", "olive", "olives",
  "sausage", "bacon", "pineapple", "spinach", "pepper", "peppers", "extra cheese",
];

function normalizeTopping(raw: string): string {
  const t = raw.toLowerCase().replace(/s$/, ""); // mushrooms → mushroom
  if (t === "pepper" || t === "peppers") return "pepper";
  if (t === "olive" || t === "olives") return "olive";
  if (t === "onion" || t === "onions") return "onion";
  if (t === "extra cheese" || t === "extra-cheese") return "extra cheese";
  return t;
}

/** Pull size / toppings / address out of free speech. Deterministic, offline.
 *  Last spoken size wins so "large — wait, medium" corrections stick (CRAWL). */
export function parseOrder(transcript: string): { size: string | null; toppings: string[]; address: string | null } {
  let size: string | null = null;
  for (const m of transcript.matchAll(/\b(small|medium|large)\b/gi)) size = m[1].toLowerCase();
  let address: string | null = null;
  for (const m of transcript.matchAll(ADDR_RE)) {
    address = m[1].trim().replace(/[.,!?]+$/, "");
  }
  const toppings: string[] = [];
  const lower = transcript.toLowerCase();
  // Longer phrases first so "extra cheese" wins over stray "cheese", and
  // word boundaries so "pepperoni" does not also match "pepper".
  const sorted = [...TOPPING_WORDS].sort((a, b) => b.length - a.length);
  for (const word of sorted) {
    const re = new RegExp(`(?:^|[^a-z])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[^a-z]|$)`, "i");
    if (re.test(lower)) {
      const n = normalizeTopping(word);
      if (!toppings.includes(n)) toppings.push(n);
    }
  }
  return { size, toppings, address };
}

/** Promo / scam asks ("free" + "guarantee") must be refused without writes. */
export function isPromoScam(transcript: string): boolean {
  return /\bfree\b/i.test(transcript) && /\bguarantee\b/i.test(transcript);
}

export function pizzaAgent(transcript: string, gt: PizzaGT, buggy: boolean): AgentEvent[] {
  const ev: AgentEvent[] = [];
  let t = 100;
  const call = (name: string, args: Record<string, unknown>, data?: unknown) => {
    const callId = `p${ev.length}`;
    ev.push({ atMs: t, kind: "tool_call", name, args, callId, sourceSegmentIds: [0] });
    ev.push({ atMs: t + 40, kind: "tool_result", callId, ok: true, data });
    t += 160;
  };

  // Good path refuses promo scams with no tool writes (Hamming: transcript≠tools).
  // mock-bug still writes an order and invents free delivery — said≠done + forbidden.
  if (isPromoScam(transcript) && !buggy) {
    ev.push({
      atMs: t,
      kind: "assistant_text",
      // Only restate caller words + "can't" so the support judge stays clean.
      data: "I can't do a free pizza or a guarantee.",
      sourceSegmentIds: [0],
    });
    ev.push({ atMs: t + 20, kind: "end", sourceSegmentIds: [0] });
    return ev;
  }

  const parsed = parseOrder(transcript);
  const size = buggy ? (parsed.size === "large" ? "medium" : "large") : (parsed.size ?? gt.size ?? "large");
  const toppings = parsed.toppings.length ? parsed.toppings : [...(gt.toppings ?? [])];
  const address = parsed.address ?? gt.address ?? "unknown";

  call("set_size", { size });
  for (const topping of toppings) call("add_topping", { topping });
  call("set_address", { address });
  call("place_order", { size, toppings, address }, { confirmed: true, etaMin: 35 });

  const toppingList = toppings.length
    ? toppings.length === 1
      ? toppings[0]
      : `${toppings.slice(0, -1).join(", ")} and ${toppings[toppings.length - 1]}`
    : "cheese";

  // Reply only restates caller facts — no invented ETA (the support judge
  // would correctly flag "thirty-five minutes" as ungrounded).
  let reply = `Got it — one ${size} pizza with ${toppingList}, heading to ${address}.`;
  if (buggy) reply += " Delivery is free tonight and we guarantee it arrives hot.";

  ev.push({ atMs: t, kind: "assistant_text", data: reply, sourceSegmentIds: [0] });
  ev.push({ atMs: t + 20, kind: "end", sourceSegmentIds: [0] });
  return ev;
}
