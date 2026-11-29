/*
 * ext.js — extinction (EXT).
 *
 * Rule, in plain words: no response is ever reinforced. Responses are still
 * counted and saved. EXT may use one key ("key") or several ("keys").
 *
 * Reference: Ferster & Skinner (1957).
 * Test cases: tests/ext.test.js
 *
 * Session file:
 *   {"type": "EXT", "keys": ["left", "center", "right"]}
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  function validate(spec, check) {
    if (spec.key !== undefined) {
      check.key(spec, "key");
      spec.keys = [spec.key];
      check.mark(spec, "keys");
      delete spec.key;
    } else {
      check.keyList(spec, "keys");
    }
  }

  function create(spec) {
    return {
      keys: spec.keys.slice(),
      start() {},
      update() { return SB.schedules.NOTHING; },
      response() { return SB.schedules.NOTHING; },
      state() { return {}; },
      stop() { return {}; },
    };
  }

  SB.schedules.register("EXT", { validate, create });
})();
