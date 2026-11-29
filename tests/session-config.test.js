"use strict";
const { test, assert } = require("./harness.js");
const SB = globalThis.SB;
const fs = require("fs");
const path = require("path");

function errorsOf(raw) { return SB.sessionConfig.validate(raw, "t").errors; }
const PHASE = { schedule: { type: "VI", mean: "30 s", key: "left" }, end: { duration: "3 min" } };

test("the example session files are valid", () => {
  const dir = path.join(__dirname, "..", "sessions");
  fs.readdirSync(dir).filter((f) => f.endsWith(".json")).forEach((f) => {
    const { errors } = SB.sessionConfig.parse(fs.readFileSync(path.join(dir, f), "utf8"), f);
    assert.deepEqual(errors, [], f);
  });
});

test("defaults are filled in and durations become ms", () => {
  const { config } = SB.sessionConfig.validate({ phases: [PHASE] }, "t");
  assert.equal(config.phases[0].schedule.mean, 30000);
  assert.equal(config.phases[0].end.duration, 180000);
  assert.equal(config.phases[0].reinforcer.collect_window, 3000);
  assert.equal(config.phases[0].keys.left, "active");
  assert.equal(config.phases[0].keys.right, "inactive", "the other keys stay visible, greyed");
});

test("a phase value overrides the session value", () => {
  const { config } = SB.sessionConfig.validate({
    reinforcer: { points: 5 }, phases: [Object.assign({ reinforcer: { collect_window: "1 s" } }, PHASE)],
  }, "t");
  assert.equal(config.phases[0].reinforcer.points, 5);
  assert.equal(config.phases[0].reinforcer.collect_window, 1000);
});

test("mistakes give French messages naming the phase and the field", () => {
  const errors = errorsOf({
    phases: [
      { name: "a", schedule: { type: "VI", mean: "30 secs", key: "left" }, end: { duration: "3 min" } },
      { name: "b", schedule: { type: "VI", mean: "30 s", key: "milieu" }, end: { duration: "-3 min" } },
      { name: "c", schedule: { type: "XYZ" }, end: {} },
      { name: "d", schedule: { type: "VI", mean: "30 s", key: "left" }, end: { duraton: "3 min" } },
    ],
  });
  const all = errors.join("\n");
  assert.ok(/phase 1 \(« a »\) › schedule › mean : durée illisible/.test(all), "unreadable duration");
  assert.ok(/phase 2 \(« b »\) › schedule › key : valeur inconnue « milieu »/.test(all), "unknown key");
  assert.ok(/phase 2 \(« b »\) › end › duration : la durée doit être/.test(all), "negative duration");
  assert.ok(/phase 3 \(« c »\) › schedule › type : programme inconnu « XYZ »/.test(all), "unknown schedule");
  assert.ok(/phase 4 \(« d »\) › end › duraton : champ inconnu/.test(all), "misspelt field");
});

test("missing phases and invalid JSON are reported", () => {
  assert.ok(errorsOf({})[0].includes("phases"));
  const { errors } = SB.sessionConfig.parse('{"phases": [}', "t");
  assert.ok(errors[0].includes("JSON valide"));
});

test("a key used by the schedule cannot be set inactive", () => {
  const errors = errorsOf({ phases: [Object.assign({ keys: { left: "inactive" } }, PHASE)] });
  assert.ok(errors.join().includes("doit rester active"));
});

test("operandum: defaults to alternating 12 h / 6 h; bad values are reported", () => {
  const { config } = SB.sessionConfig.validate({ phases: [PHASE] }, "t");
  assert.deepEqual(config.operandum, { placement: "alternate", position: 12 });
  const errors = errorsOf({ operandum: { placement: "spiral", position: 13 }, phases: [PHASE] }).join("\n");
  assert.ok(errors.includes("operandum › placement"));
  assert.ok(errors.includes("operandum › position"));
});
