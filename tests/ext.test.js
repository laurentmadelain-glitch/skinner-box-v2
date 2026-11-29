"use strict";
const { test, assert } = require("./harness.js");
const { makePhase } = require("./helpers.js");

test("EXT: 1000 responses give 0 reinforcers", () => {
  const h = makePhase({ schedule: { type: "EXT", keys: ["left", "center", "right"] }, end: { duration: "10 min" } });
  for (let i = 0; i < 1000; i++) h.respond(i * 100, ["left", "center", "right"][i % 3]);
  assert.equal(h.events("response").length, 1000);
  assert.equal(h.events("reinforcer_due").length, 0);
});
