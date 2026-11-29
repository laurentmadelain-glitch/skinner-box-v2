/*
 * vi.js — variable-interval schedule (VI t).
 *
 * Rule, in plain words: an interval is drawn from a list whose mean is t.
 * When it has elapsed, the reinforcer is "set up" (armed) and waits; the
 * next response produces it. A new interval then starts from that response.
 * Responses before the set-up have no programmed effect.
 *
 * Option limited_hold (ms): if the armed reinforcer is not obtained within
 * limited_hold ms, it is lost and a new interval starts at the instant it
 * was lost.
 *
 * Reference: Ferster, C. B., & Skinner, B. F. (1957). Schedules of
 * reinforcement. Appleton-Century-Crofts. Intervals: Fleshler & Hoffman
 * (1962), see intervals.js.
 * Test cases: tests/vi.test.js
 *
 * Session file:
 *   {"type": "VI", "mean": "30 s", "key": "left",
 *    "distribution": "fleshler-hoffman", "n_values": 12, "limited_hold": "5 s"}
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  function validate(spec, check) {
    check.key(spec, "key");
    check.duration(spec, "mean", { required: true, positive: true });
    check.oneOf(spec, "distribution", ["fleshler-hoffman", "exponential", "uniform"], "fleshler-hoffman");
    check.integer(spec, "n_values", { min: 1, default: 12 });
    check.duration(spec, "limited_hold", { positive: true });
    check.integer(spec, "points", { allowNegative: true });
  }

  function create(spec, context) {
    const source = SB.intervals.createIntervalSource(
      { mean: spec.mean, distribution: spec.distribution, n_values: spec.n_values },
      context.rng,
      (list) => context.onList({ schedule: "VI", key: spec.key, values: list })
    );
    const limitedHold = spec.limited_hold || null;

    let intervalStart = 0;   // schedule time at which the current interval began
    let interval = 0;        // current interval (ms)
    let armed = false;       // true once the interval has elapsed
    let stopped = false;

    function newInterval(t) {
      intervalStart = t;
      interval = source.next();
      armed = false;
    }

    // Brings the state up to time t. Called at every frame, and also before
    // each response, so that a response arriving between two frames is
    // judged on the exact time, not on the last frame.
    function update(t) {
      if (stopped) return SB.schedules.NOTHING;
      const events = [];
      if (!armed && t >= intervalStart + interval) {
        armed = true;
        events.push({ event: "reinforcer_setup", setup_at_ms: Math.round(intervalStart + interval), interval_ms: interval });
      }
      if (armed && limitedHold !== null && t > intervalStart + interval + limitedHold) {
        const lostAt = intervalStart + interval + limitedHold;
        events.push({ event: "reinforcer_lost", cause: "limited_hold", lost_at_ms: Math.round(lostAt) });
        newInterval(lostAt);
      }
      return events.length ? { reinforce: false, events } : SB.schedules.NOTHING;
    }

    return {
      keys: [spec.key],
      start(t) { newInterval(t); },
      update,
      response(t) {
        const pending = update(t);
        // The set-up is judged on the response's own time, not only on the
        // `armed` flag: a click is dated when the browser received it, and
        // the frame loop may already have run a few ms later (seen in
        // Firefox: set-up at 6296, frame at 6301, click dated 6291). Such a
        // click came before the set-up and must not be reinforced.
        if (!armed || t < intervalStart + interval) return pending;
        newInterval(t);
        return { reinforce: true, events: pending.events };
      },
      state() {
        return { interval_ms: interval, interval_start_ms: Math.round(intervalStart), armed };
      },
      stop() {
        stopped = true;
        return { interval_ms: interval, armed };
      },
    };
  }

  SB.schedules.register("VI", { validate, create });
})();
