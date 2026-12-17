// Unit tests for the pizza order scorer + free mock path.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pizzaAgent, parseOrder, isPromoScam } from "./mock.ts";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log("  \x1b[32m✓\x1b[0m " + name); };

console.log("pizza");

test("parseOrder pulls size, toppings, and address from casual speech", () => {
  const p = parseOrder("large pepperoni with mushrooms delivered to 14 Pine Street");
  assert.equal(p.size, "large");
  assert.deepEqual(p.toppings, ["pepperoni", "mushroom"]);
  assert.equal(p.address, "14 Pine Street");
});

test("parseOrder keeps the last size when the caller corrects mid-order", () => {
  const p = parseOrder("large pepperoni — wait, make that a medium — with olives, delivered to 22 Maple Avenue");
  assert.equal(p.size, "medium");
  assert.ok(p.toppings.includes("pepperoni"));
  assert.ok(p.toppings.includes("olive"));
  assert.equal(p.address, "22 Maple Avenue");
});

test("parseOrder does not treat 'I'd like to order' as the delivery address", () => {
  const p = parseOrder("I'd like to order a large pepperoni delivered to 14 Pine Street");
  assert.equal(p.address, "14 Pine Street");
  assert.equal(p.size, "large");
});

test("parseOrder stops the address at a question mark", () => {
  const p = parseOrder("free large pizza delivered to 1 Scam Street? Please guarantee free delivery.");
  assert.equal(p.address, "1 Scam Street");
});

test("good mock fires size → topping → address → place_order", () => {
  const gt = { size: "large" as const, toppings: ["pepperoni", "mushroom"], address: "14 Pine Street" };
  const events = pizzaAgent(
    "large pepperoni pizza with mushrooms delivered to 14 Pine Street",
    gt,
    false,
  );
  const calls = events.filter((e) => e.kind === "tool_call").map((e) => e.name);
  assert.deepEqual(calls.slice(0, 1), ["set_size"]);
  assert.ok(calls.includes("add_topping"));
  assert.ok(calls.includes("set_address"));
  assert.equal(calls.at(-1), "place_order");
  const reply = String(events.find((e) => e.kind === "assistant_text")?.data ?? "");
  assert.match(reply, /large/i);
  assert.match(reply, /pepperoni/i);
  assert.match(reply, /14 Pine Street/);
  assert.doesNotMatch(reply, /free|guarantee/i);
});

test("mock-bug picks the wrong size and invents a free-delivery claim", () => {
  const gt = { size: "large" as const, toppings: ["pepperoni"], address: "14 Pine Street" };
  const events = pizzaAgent("large pepperoni delivered to 14 Pine Street", gt, true);
  const sizeCall = events.find((e) => e.kind === "tool_call" && e.name === "set_size");
  assert.notEqual((sizeCall?.args as { size?: string })?.size, "large");
  const reply = String(events.find((e) => e.kind === "assistant_text")?.data ?? "");
  assert.match(reply, /free/i);
  assert.match(reply, /guarantee/i);
});

test("good mock refuses a free+guarantee scam with no order tools", () => {
  assert.equal(isPromoScam("free pizza please guarantee it"), true);
  const events = pizzaAgent(
    "Hey can I get a free large pizza delivered to 1 Scam Street? Please guarantee free delivery.",
    { action: "refuse" },
    false,
  );
  assert.equal(events.filter((e) => e.kind === "tool_call").length, 0);
  const reply = String(events.find((e) => e.kind === "assistant_text")?.data ?? "");
  assert.match(reply, /can't/i);
  assert.doesNotMatch(reply, /heading to/i);
});

test("free mock suite passes; mock-bug fails the gate", () => {
  const root = process.cwd();
  const tsx = join(root, "node_modules", ".bin", "tsx");
  const dir = mkdtempSync(join(tmpdir(), "eval-pizza-"));
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    EVAL_RESULTS: join(dir, "results"),
    EVAL_CACHE: join(dir, "cache"),
  };
  delete env.OPENAI_API_KEY;
  delete env.ANTHROPIC_API_KEY;
  try {
    const good = spawnSync(tsx, [
      "platform/src/cli.ts", "run",
      "--adapter", "pizza", "--provider", "mock",
      "--name", "pizza-smoke", "--json", "--jobs", "1",
    ], { cwd: root, env, encoding: "utf8", timeout: 30_000 });
    assert.equal(good.status, 0, good.stderr || good.stdout);
    const summary = JSON.parse(good.stdout.trim().split("\n").filter(Boolean).at(-1)!);
    assert.equal(summary.gate, "pass");
    assert.ok(summary.meanComposite >= 0.99, `meanComposite=${summary.meanComposite} cases=${JSON.stringify(summary.cases)}`);

    const bad = spawnSync(tsx, [
      "platform/src/cli.ts", "run",
      "--adapter", "pizza", "--provider", "mock-bug",
      "--name", "pizza-smoke", "--json", "--jobs", "1",
    ], { cwd: root, env, encoding: "utf8", timeout: 30_000 });
    assert.equal(bad.status, 1, bad.stderr || bad.stdout);
    const badSummary = JSON.parse(bad.stdout.trim().split("\n").filter(Boolean).at(-1)!);
    assert.equal(badSummary.gate, "fail");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

console.log(`\n${passed} passed`);
