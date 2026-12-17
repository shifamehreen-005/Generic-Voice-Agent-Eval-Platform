// loader.test.ts — recursive case discovery under demo/cases.
import assert from "node:assert/strict";
import { loadCases } from "./loader.ts";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log("  \x1b[32m✓\x1b[0m " + name); };

console.log("loader");

test("demo/cases recursively finds nested adapters without loading segments JSON", () => {
  const cases = loadCases("demo/cases");
  const ids = cases.map((c) => c.id).sort();
  assert.ok(ids.includes("dental-fullmouth-01"));
  assert.ok(ids.includes("receptionist-01"));
  assert.ok(ids.includes("form-01"));
  assert.ok(ids.includes("brief-01"));
  assert.ok(ids.includes("pizza-01"));
  assert.ok(ids.includes("pizza-02"));
  // segments files are arrays — must never appear as cases
  assert.ok(!ids.some((id) => id.includes("segments")));
});

test("a single file path still loads", () => {
  const cases = loadCases("demo/cases/pizza/pizza-01.json");
  assert.equal(cases.length, 1);
  assert.equal(cases[0].adapter, "pizza");
});

console.log(`\n${passed} passed`);
