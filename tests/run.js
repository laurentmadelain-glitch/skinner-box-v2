/*
 * run.js — runs all automated tests without a browser.
 *
 *   node tests/run.js
 *
 * The source files are the same as in index.html: they attach themselves
 * to globalThis.SB, so they can be loaded here one after the other.
 */
"use strict";
const path = require("path");

const FILES = [
  "src/core/time.js",
  "src/core/random.js",
  "src/schedules/registry.js",
  "src/schedules/intervals.js",
  "src/schedules/vi.js",
  "src/schedules/ext.js",
  "src/core/session-config.js",
  "src/core/instructions.js",
  "src/core/recorder.js",
  "src/core/phase.js",
  "src/io/prolific.js",
];

const TESTS = [
  "tests/time.test.js",
  "tests/intervals.test.js",
  "tests/vi.test.js",
  "tests/ext.test.js",
  "tests/phase.test.js",
  "tests/session-config.test.js",
  "tests/instructions.test.js",
];

const root = path.join(__dirname, "..");
FILES.forEach((f) => require(path.join(root, f)));
const harness = require("./harness.js");
TESTS.forEach((f) => require(path.join(root, f)));
harness.run().then((failed) => process.exit(failed ? 1 : 0));
