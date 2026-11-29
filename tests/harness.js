/*
 * harness.js — a minimal test runner (no library needed).
 * test("name", fn) registers a test; fn may be async; assert.* throw on failure.
 */
"use strict";
const tests = [];

function test(name, fn) { tests.push({ name, fn }); }

const assert = {
  equal(actual, expected, message) {
    if (actual !== expected) throw new Error(`${message || "equal"}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  },
  deepEqual(actual, expected, message) {
    const a = JSON.stringify(actual), e = JSON.stringify(expected);
    if (a !== e) throw new Error(`${message || "deepEqual"}: expected ${e}, got ${a}`);
  },
  ok(value, message) { if (!value) throw new Error(message || "expected a true value"); },
  near(actual, expected, tolerance, message) {
    if (Math.abs(actual - expected) > tolerance) throw new Error(`${message || "near"}: expected ${expected} ± ${tolerance}, got ${actual}`);
  },
};

async function run() {
  let failed = 0;
  for (const t of tests) {
    try { await t.fn(); console.log("  ok    " + t.name); }
    catch (error) { failed++; console.log("  FAIL  " + t.name + "\n        " + error.message); }
  }
  console.log(`\n${tests.length - failed} / ${tests.length} tests passed`);
  return failed;
}

module.exports = { test, assert, run };
