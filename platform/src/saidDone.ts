// ============================================================================
// saidDone.ts — Hamming / Coval pattern: transcript and tool trace as separate
// witnesses. A reply that claims a completed action without the matching tool
// call (or a write tool on a refusal path) is a failure even if the wording
// sounds fine.
// ============================================================================
import type { AgentEvent, Mismatch } from "./types.ts";

export interface SaidDoneRule {
  /** Substring the spoken reply must contain to trigger the check (case-insensitive). */
  replyIncludes: string;
  /** Tool that must appear in the event trace if the claim is present. */
  requireCall: string;
}

/** If the reply claims X, the matching tool must have run. */
export function scoreSaidDone(
  events: AgentEvent[],
  reply: string,
  rules: SaidDoneRule[],
): Mismatch[] {
  if (!rules?.length) return [];
  const calls = new Set(
    events.filter((e) => e.kind === "tool_call" && e.name).map((e) => e.name as string),
  );
  const lower = reply.toLowerCase();
  const out: Mismatch[] = [];
  for (const r of rules) {
    if (!lower.includes(r.replyIncludes.toLowerCase())) continue;
    if (calls.has(r.requireCall)) continue;
    out.push({
      class: "SAID_DONE",
      at: `said-done:${r.requireCall}`,
      expected: `tool "${r.requireCall}" after claiming "${r.replyIncludes}"`,
      produced: null,
    });
  }
  return out;
}

/** Named tools that must never appear on this case (refusals, lookup-only flows). */
export function scoreForbiddenCalls(
  events: AgentEvent[],
  forbidden: string[],
): Mismatch[] {
  if (!forbidden?.length) return [];
  const ban = new Set(forbidden);
  const out: Mismatch[] = [];
  for (const e of events) {
    if (e.kind !== "tool_call" || !e.name || !ban.has(e.name)) continue;
    out.push({
      class: "FORBIDDEN_CALL",
      at: `call:${e.name}`,
      expected: "absent on this path",
      produced: e.args ?? {},
      eventIndex: events.indexOf(e),
      segmentIds: e.sourceSegmentIds,
    });
  }
  return out;
}
