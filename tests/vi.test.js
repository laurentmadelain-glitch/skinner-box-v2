"use strict";
const { test, assert } = require("./harness.js");
const SB = globalThis.SB;

function makeVI(extra) {
  const spec = Object.assign({ type: "VI", mean: 30000, key: "left", distribution: "fleshler-hoffman", n_values: 12 }, extra || {});
  const lists = [];
  const vi = SB.schedules.get("VI").create(spec, { rng: SB.random.createRng(5), onList: (l) => lists.push(l) });
  vi.start(0);
  return { vi, lists };
}

test("VI: a response 1 ms before set-up is not reinforced; the next one after set-up is", () => {
  const { vi } = makeVI();
  const interval = vi.state().interval_ms;
  assert.equal(vi.response(interval - 1, "left").reinforce, false);
  const outcome = vi.response(interval, "left");
  assert.equal(outcome.reinforce, true);
  assert.equal(outcome.events[0].event, "reinforcer_setup", "set-up is logged before the reinforcer");
});

test("VI: once set up, the reinforcer waits for a response", () => {
  const { vi } = makeVI();
  const interval = vi.state().interval_ms;
  const setup = vi.update(interval + 10);
  assert.equal(setup.events[0].event, "reinforcer_setup");
  assert.equal(setup.reinforce, false, "VI never reinforces without a response");
  assert.equal(vi.update(interval + 100000).events.length, 0, "set-up logged only once");
  assert.equal(vi.response(interval + 100000, "left").reinforce, true);
});

test("VI: the next interval starts at the reinforced response", () => {
  const { vi } = makeVI();
  const first = vi.state().interval_ms;
  vi.response(first + 5000, "left");
  const second = vi.state().interval_ms;
  assert.equal(vi.state().interval_start_ms, first + 5000);
  assert.equal(vi.response(first + 5000 + second - 1, "left").reinforce, false);
  assert.equal(vi.response(first + 5000 + second, "left").reinforce, true);
});

test("VI with limited hold: an armed reinforcer not taken in time is lost", () => {
  const { vi } = makeVI({ limited_hold: 1000 });
  const interval = vi.state().interval_ms;
  vi.update(interval);
  const lost = vi.update(interval + 1001);
  assert.equal(lost.events[0].event, "reinforcer_lost");
  assert.equal(vi.state().armed, false);
  assert.equal(vi.state().interval_start_ms, interval + 1000, "new interval from the loss");
});

test("VI: same seed gives the same intervals; lists are reported", () => {
  const a = makeVI(), b = makeVI();
  assert.equal(a.vi.state().interval_ms, b.vi.state().interval_ms);
  assert.equal(a.lists.length, 1);
  assert.equal(a.lists[0].values.length, 12);
});

test("VI: stop is idempotent and nothing happens afterwards", () => {
  const { vi } = makeVI();
  vi.stop(10);
  vi.stop(20);
  assert.equal(vi.response(10000000, "left").reinforce, false);
});

test("VI: a click dated just before the set-up is not reinforced, even if a later frame already armed the schedule", () => {
  // Case seen in a Firefox data file: interval 6296, frame at 6301, click dated 6291.
  const { vi } = makeVI();
  const interval = vi.state().interval_ms;
  vi.update(interval + 5);                       // frame: set-up logged, armed
  assert.equal(vi.response(interval - 5, "left").reinforce, false);
  assert.equal(vi.state().armed, true, "the reinforcer still waits");
  assert.equal(vi.response(interval + 500, "left").reinforce, true);
});
