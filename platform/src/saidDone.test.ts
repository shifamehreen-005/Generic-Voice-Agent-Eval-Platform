import assert from "node:assert/strict";
import { scoreSaidDone, scoreForbiddenCalls } from "./saidDone.ts";
import type { AgentEvent } from "./types.ts";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log("  \x1b[32m✓\x1b[0m " + name); };

console.log("said-done");

test("SAID_DONE when the reply claims delivery but place_order never ran", () => {
  const events: AgentEvent[] = [
    { atMs: 1, kind: "assistant_text", data: "Got it — heading to 14 Pine Street." },
    { atMs: 2, kind: "end" },
  ];
  const m = scoreSaidDone(events, "Got it — heading to 14 Pine Street.", [
    { replyIncludes: "heading to", requireCall: "place_order" },
  ]);
  assert.equal(m.length, 1);
  assert.equal(m[0].class, "SAID_DONE");
});

test("no SAID_DONE when the matching tool ran", () => {
  const events: AgentEvent[] = [
    { atMs: 1, kind: "tool_call", name: "place_order", args: {} },
    { atMs: 2, kind: "assistant_text", data: "heading to 14 Pine Street" },
  ];
  const m = scoreSaidDone(events, "heading to 14 Pine Street", [
    { replyIncludes: "heading to", requireCall: "place_order" },
  ]);
  assert.equal(m.length, 0);
});

test("FORBIDDEN_CALL when a banned write tool fires on a refusal path", () => {
  const events: AgentEvent[] = [
    { atMs: 1, kind: "tool_call", name: "place_order", args: { size: "large" } },
  ];
  const m = scoreForbiddenCalls(events, ["place_order", "set_size"]);
  assert.equal(m.length, 1);
  assert.equal(m[0].class, "FORBIDDEN_CALL");
  assert.equal(m[0].at, "call:place_order");
});

console.log(`\n${passed} passed`);
