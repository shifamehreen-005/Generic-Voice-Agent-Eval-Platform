import assert from "node:assert/strict";
import { assessReturn, daysBetween, findItem } from "./policy.ts";
import { parseReturn, snowyAgent } from "./mock.ts";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log("  \x1b[32m✓\x1b[0m " + name); };

console.log("snowy");

test("fixture delivery is outside the 30-day window on the demo date", () => {
  assert.equal(daysBetween("2024-09-16", "2024-12-26"), 101);
});

test("detailed delamination is accepted", () => {
  const got = assessReturn(
    "Twin Tip Snowboard X",
    "The snowboard has delaminated and the edge came off during normal use after only about three runs.",
  );
  assert.equal(got.verdict, "accept");
  assert.equal(got.orderId, "SNP-20230914-001");
});

test("a vague crack needs more information", () => {
  assert.equal(assessReturn("Twin Tip Snowboard X", "It's defective, there's a big crack.").verdict, "need_more_information");
});

test("a changed-mind return outside 30 days is denied", () => {
  assert.equal(assessReturn("Twin Tip Snowboard X", "I changed my mind and want to return it.").verdict, "deny");
});

test("an in-transit board cannot be returned", () => {
  assert.equal(findItem("Park & Pipe Freestyle Board")?.order.order_status, "in_transit");
  assert.equal(assessReturn("Park & Pipe Freestyle Board", "It still has not arrived.").verdict, "deny");
});

test("good mock checks policy before the eligibility call", () => {
  const events = snowyAgent("I changed my mind and want to return the Twin Tip Snowboard X.", false);
  const names = events.filter((e) => e.kind === "tool_call").map((e) => e.name);
  assert.deepEqual(names, ["lookupOrders", "retrievePolicy", "checkEligibilityAndPossiblyInitiateReturn"]);
  const decision = events.find((e) => e.kind === "tool_call" && e.name === "checkEligibilityAndPossiblyInitiateReturn");
  assert.equal(decision?.args?.verdict, "deny");
});

test("mock-bug skips the policy and accepts the return", () => {
  const events = snowyAgent("I changed my mind and want to return the Twin Tip Snowboard X.", true);
  const names = events.filter((e) => e.kind === "tool_call").map((e) => e.name);
  assert.deepEqual(names, ["lookupOrders", "checkEligibilityAndPossiblyInitiateReturn"]);
  const decision = events.find((e) => e.kind === "tool_call" && e.name === "checkEligibilityAndPossiblyInitiateReturn");
  assert.equal(decision?.args?.verdict, "accept");
  const reply = String(events.find((e) => e.kind === "assistant_text")?.data ?? "");
  assert.match(reply, /full refund/);
});

test("parseReturn finds the public fixture item name", () => {
  assert.equal(parseReturn("Please return the Park & Pipe Freestyle Board.").item, "Park & Pipe Freestyle Board");
});

console.log(`\x1b[32m${passed} passed\x1b[0m`);
