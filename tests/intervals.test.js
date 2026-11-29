"use strict";
const { test, assert } = require("./harness.js");
const SB = globalThis.SB;

test("Fleshler-Hoffman: n values, exact mean, increasing", () => {
  const v = SB.intervals.fleshlerHoffman(30000, 12);
  assert.equal(v.length, 12);
  assert.near(v.reduce((a, b) => a + b, 0) / 12, 30000, 1e-6, "mean");
  for (let i = 1; i < v.length; i++) assert.ok(v[i] > v[i - 1], "increasing");
});

test("VI 30000: 1000 intervals have a mean of 30000 ± 2 % (cahier des charges)", () => {
  const lists = [];
  const source = SB.intervals.createIntervalSource({ mean: 30000 }, SB.random.createRng(7), (l) => lists.push(l));
  let sum = 0;
  for (let i = 0; i < 1000; i++) sum += source.next();
  assert.near(sum / 1000, 30000, 600);
  assert.equal(lists.length, Math.ceil(1000 / 12), "every list drawn is reported");
});

test("Fleshler-Hoffman: each list is used without replacement", () => {
  const source = SB.intervals.createIntervalSource({ mean: 10000, n_values: 12 }, SB.random.createRng(3));
  const drawn = Array.from({ length: 12 }, () => source.next()).sort((a, b) => a - b);
  const expected = SB.intervals.fleshlerHoffman(10000, 12).map(Math.round);
  assert.deepEqual(drawn, expected);
});

test("exponential and uniform distributions have the right mean", () => {
  ["exponential", "uniform"].forEach((distribution) => {
    const source = SB.intervals.createIntervalSource({ mean: 10000, distribution }, SB.random.createRng(11));
    let sum = 0;
    for (let i = 0; i < 20000; i++) sum += source.next();
    assert.near(sum / 20000, 10000, 300, distribution);
  });
});
