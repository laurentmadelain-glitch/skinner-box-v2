"use strict";
const { test, assert } = require("./harness.js");
const SB = globalThis.SB;

test("time: readable durations are converted to ms", () => {
  const p = SB.time.parseDuration;
  assert.equal(p(1500), 1500);
  assert.equal(p("15 s"), 15000);
  assert.equal(p("3 min"), 180000);
  assert.equal(p("500 ms"), 500);
  assert.equal(p("1,5 s"), 1500, "decimal comma");
  assert.equal(p("2 secondes"), 2000);
  assert.equal(p("1 h"), 3600000);
  assert.equal(p("250"), 250, "number without unit = ms");
  assert.equal(p("trente s"), null);
  assert.equal(p("3 jours"), null, "unknown unit");
});

test("random: same seed gives the same sequence", () => {
  const a = SB.random.createRng(42), b = SB.random.createRng(42), c = SB.random.createRng(43);
  const sa = [a(), a(), a()], sb = [b(), b(), b()], sc = [c(), c(), c()];
  assert.deepEqual(sa, sb);
  assert.ok(JSON.stringify(sa) !== JSON.stringify(sc), "different seeds differ");
  assert.ok(sa.every((x) => x >= 0 && x < 1));
});
