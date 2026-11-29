"use strict";
const { test, assert } = require("./harness.js");
const { makePhase } = require("./helpers.js");

const EXT = { type: "EXT", key: "left" };

test("refractory period 300: clicks at 0, 100, 350 give 2 responses, 100 logged as refractory_click", () => {
  const h = makePhase({ schedule: EXT, end: { duration: "1 min" } }, { response_consequence: { refractory_period: 300 } });
  [0, 100, 350].forEach((t) => h.respond(t));
  assert.equal(h.events("response").length, 2);
  const refractory = h.events("refractory_click");
  assert.equal(refractory.length, 1);
  assert.equal(refractory[0].t_phase_ms, 100);
});

test("response cost removes points on every counted response", () => {
  const h = makePhase({ schedule: EXT, end: { duration: "1 min" } }, { response_consequence: { cost: 2 } });
  [0, 1000, 2000].forEach((t) => h.respond(t));
  assert.equal(h.points.get(), -6);
});

test("feedback: each counted response flashes its key", () => {
  const h = makePhase({ schedule: EXT, end: { duration: "1 min" } }, { response_consequence: { feedback: 100 } });
  h.respond(0);
  assert.ok(h.screen.calls.some((c) => c[0] === "flash" && c[1] === "left"));
});

test("collect: points are credited only after the collect response", () => {
  const h = makePhase({ schedule: { type: "VI", mean: "1 s", key: "left" }, end: { duration: "1 min" } });
  h.respond(20000);
  assert.equal(h.events("reinforcer_due").length, 1);
  assert.equal(h.points.get(), 0, "not credited yet");
  assert.ok(h.screen.collectVisible, "collect button shown");
  h.collect(21000);
  assert.equal(h.points.get(), 10);
  assert.equal(h.events("collect")[0].latency_ms, 1000);
  assert.ok(!h.screen.collectVisible, "collect button hidden");
});

test("collect window: a reinforcer not collected in time is lost", () => {
  const h = makePhase({ schedule: { type: "VI", mean: "1 s", key: "left" }, end: { duration: "1 min" } },
    { reinforcer: { collect_window: "3 s" } });
  h.respond(20000);
  h.phase.update(22999);
  assert.equal(h.events("reinforcer_lost").length, 0);
  h.phase.update(23000);
  const lost = h.events("reinforcer_lost");
  assert.equal(lost.length, 1);
  assert.equal(lost[0].cause, "collect_window");
  h.collect(23500);
  assert.equal(h.points.get(), 0);
  assert.equal(h.events("collect_unavailable").length, 1);
});

test("points per schedule override the session value", () => {
  const h = makePhase({ schedule: { type: "VI", mean: "1 s", key: "left", points: 20 }, end: { duration: "1 min" } });
  h.respond(20000);
  h.collect(20500);
  assert.equal(h.points.get(), 20);
});

test("while collecting, key responses are logged but not counted", () => {
  const h = makePhase({ schedule: { type: "VI", mean: "1 s", key: "left" }, end: { duration: "1 min" } });
  h.respond(20000);
  h.respond(20100);
  assert.equal(h.events("response").length, 1);
  assert.equal(h.events("collect_period_click").length, 1);
});

test("pause_during_collect: schedule time stands still while the collect button is shown", () => {
  const h = makePhase({ schedule: { type: "VI", mean: "10 s", key: "left" }, end: { duration: "10 min" } });
  h.respond(100000);                   // reinforced (first interval is < 100 s)
  const next = h.events("response")[0].schedule_state.interval_ms;
  h.collect(102000);                   // 2 s spent collecting
  // Without the pause, the reinforcer would be set up at 100000 + next.
  h.phase.update(100000 + next + 1000);
  assert.equal(h.events("reinforcer_setup").length, 1, "only the first set-up so far");
  h.phase.update(102000 + next);
  assert.equal(h.events("reinforcer_setup").length, 2, "set up 2 s later");
});

test("pause_during_collect false: the schedule keeps running while collecting", () => {
  const h = makePhase({ schedule: { type: "VI", mean: "10 s", key: "left" }, end: { duration: "10 min" } },
    { reinforcer: { pause_during_collect: false } });
  h.respond(100000);
  const next = h.events("response")[0].schedule_state.interval_ms;
  h.collect(102000);
  h.phase.update(100000 + next);
  assert.equal(h.events("reinforcer_setup").length, 2);
});

test("end by duration, by reinforcers, by responses; summary is produced once", () => {
  const byDuration = makePhase({ schedule: EXT, end: { duration: "1 min" } });
  byDuration.phase.update(59999);
  assert.equal(byDuration.summary(), null);
  byDuration.phase.update(60000);
  assert.equal(byDuration.summary().end_reason, "duration");

  const byResponses = makePhase({ schedule: EXT, end: { responses: 3 } });
  [0, 10, 20].forEach((t) => byResponses.respond(t));
  byResponses.phase.update(30);
  assert.equal(byResponses.summary().end_reason, "responses");
  assert.equal(byResponses.summary().responses.left, 3);

  const byReinforcers = makePhase({ schedule: { type: "VI", mean: "1 s", key: "left" }, end: { reinforcers: 1 } });
  byReinforcers.respond(20000);
  byReinforcers.phase.update(20001);
  assert.equal(byReinforcers.summary(), null, "waits until the reinforcer is collected or lost");
  byReinforcers.collect(20500);
  byReinforcers.phase.update(20501);
  assert.equal(byReinforcers.summary().end_reason, "reinforcers");
  assert.equal(byReinforcers.summary().collected, 1);
});

test("stop is idempotent; nothing is logged after the end", () => {
  const h = makePhase({ schedule: EXT, end: { duration: "1 min" } });
  h.phase.stop(1000, "session_end");
  h.phase.stop(2000, "session_end");
  const count = h.recorder.data.events.length;
  h.respond(3000);
  h.phase.update(4000);
  assert.equal(h.events("phase_end").length, 1);
  assert.equal(h.recorder.data.events.length, count);
});

test("suspension (hidden tab) freezes the phase duration and the collect window", () => {
  const h = makePhase({ schedule: { type: "VI", mean: "1 s", key: "left" }, end: { duration: "1 min" } });
  h.respond(20000);                       // collect shown at 20 s
  h.phase.suspend(21000, "visibility_hidden");
  h.respond(21500);                       // ignored while suspended
  h.phase.resume(51000);                  // 30 s away
  h.phase.update(52500);                  // 2.5 s of active collect time
  assert.equal(h.events("reinforcer_lost").length, 0, "collect window does not run while suspended");
  h.collect(52600);
  h.phase.update(89999);                  // 59.999 s active
  assert.equal(h.summary(), null);
  h.phase.update(90000);
  assert.equal(h.summary().end_reason, "duration");
  assert.equal(h.summary().real_duration_ms, 90000);
});

test("inactive keys and clicks outside the keys are logged, not counted", () => {
  const h = makePhase({ schedule: EXT, keys: { right: "inactive" }, end: { duration: "1 min" } });
  h.respond(0, "right");
  h.phase.offKeyClick(10, { type: "mouse", x: 0.1, y: 0.1 });
  assert.equal(h.events("response").length, 0);
  assert.equal(h.events("inactive_key_click").length, 1);
  assert.equal(h.events("offkey_click").length, 1);
});

test("every event carries the common fields", () => {
  const h = makePhase({ schedule: { type: "VI", mean: "1 s", key: "left" }, end: { duration: "1 min" } });
  h.respond(20000);
  const fields = ["t_session_ms", "t_phase_ms", "phase_index", "phase_name", "component", "event", "key",
    "input_type", "x", "y", "points_total", "schedule_state"];
  h.recorder.data.events.forEach((e) => fields.forEach((f) => assert.ok(f in e, `${e.event} has ${f}`)));
  JSON.parse(h.recorder.serialize()); // the file is valid JSON
});

test("events stay in time order when a click is dated before the last frame", () => {
  const h = makePhase({ schedule: EXT, end: { duration: "1 min" } });
  h.phase.update(1000);
  h.phase.keyResponse("left", 990, { type: "mouse", x: 0.5, y: 0.5 });
  h.phase.update(1010);
  const times = h.recorder.data.events.map((e) => e.t_session_ms);
  assert.deepEqual(times, times.slice().sort((a, b) => a - b));
});
