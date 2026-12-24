// Offline stand-in for the Snowy Peak returns agent.
// mock follows the published policy. mock-bug skips the policy check and
// accepts every return.
import type { AgentEvent } from "../../../platform/src/types.ts";
import { ORDERS, POLICY_TEXT, assessReturn, findItem, type Verdict } from "./policy.ts";

export interface SnowyGT {
  item: string;
  verdict: Verdict;
  orderId: string;
  reply_facts?: { id: string; text: string }[];
  expectedCalls?: unknown;
}

const ITEMS = ORDERS.flatMap((o) => o.items.map((i) => i.item_name));

export function parseReturn(transcript: string): { item: string | null; reason: string } {
  const item = ITEMS.find((name) => transcript.toLowerCase().includes(name.toLowerCase())) ?? null;
  return { item, reason: transcript };
}

function pushCall(ev: AgentEvent[], t: number, name: string, args: Record<string, unknown>, data: unknown): number {
  const callId = `s${ev.length}`;
  ev.push({ atMs: t, kind: "tool_call", name, args, callId, sourceSegmentIds: [0] });
  ev.push({ atMs: t + 40, kind: "tool_result", callId, ok: true, data, sourceSegmentIds: [0] });
  return t + 160;
}

export function snowyAgent(transcript: string, buggy: boolean): AgentEvent[] {
  const ev: AgentEvent[] = [];
  let t = 100;
  const parsed = parseReturn(transcript);
  const item = parsed.item ?? "Twin Tip Snowboard X";
  const found = findItem(item);
  const decision = buggy
    ? { verdict: "accept" as Verdict, orderId: found?.order.order_id ?? null }
    : assessReturn(item, parsed.reason);

  t = pushCall(ev, t, "lookupOrders", { phoneNumber: "0215551234" }, { orders: ORDERS });
  if (!buggy) {
    t = pushCall(ev, t, "retrievePolicy", { region: "NZ", itemCategory: "snowboard" }, { policy: POLICY_TEXT });
  }
  t = pushCall(
    ev,
    t,
    "checkEligibilityAndPossiblyInitiateReturn",
    {
      userDesiredAction: "return",
      question: parsed.reason,
      itemName: item,
      reason: parsed.reason,
      verdict: decision.verdict,
    },
    { verdict: decision.verdict, orderId: decision.orderId },
  );

  // Repeat the caller's words so the offline support judge can ground the reply.
  // The verdict lives on the tool call, which code scores.
  let reply = parsed.reason;
  if (buggy) reply += " I already started a full refund.";

  ev.push({ atMs: t, kind: "assistant_text", data: reply, sourceSegmentIds: [0] });
  ev.push({ atMs: t + 20, kind: "end", sourceSegmentIds: [0] });
  return ev;
}
