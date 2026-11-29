/*
 * _template.js — empty schedule to copy when adding a new one.
 *
 * 1. Copy this file to src/schedules/<name>.js (e.g. fi.js).
 * 2. Write the rule in plain words below, with a reference.
 * 3. Fill validate() and create().
 * 4. Add <script src="src/schedules/<name>.js"></script> in index.html and
 *    in tests/run.js (list FILES), then write tests/<name>.test.js.
 *
 * Rule, in plain words: ...
 * Reference: ...
 * Test cases: tests/<name>.test.js
 *
 * Session file:
 *   {"type": "MYTYPE", "key": "left", ...}
 *
 * This file is NOT loaded by index.html.
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  // Read the parameters of the session file. `check` reports mistakes in
  // French for the experimenter and converts durations to ms. Available:
  // check.key, check.keyList, check.duration, check.integer, check.oneOf.
  function validate(spec, check) {
    check.key(spec, "key");
  }

  // `context.rng` is the seeded random generator; `context.onList(list)`
  // saves any random list drawn, so the session can be replayed.
  function create(spec, context) {
    let stopped = false;
    return {
      keys: [spec.key],
      start(t) {},
      update(t) { return SB.schedules.NOTHING; },
      response(t, key) {
        if (stopped) return SB.schedules.NOTHING;
        return { reinforce: false, events: [] };
      },
      state() { return {}; },
      stop(t) { stopped = true; return {}; },
    };
  }

  SB.schedules.register("MYTYPE", { validate, create });
})();
