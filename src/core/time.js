/*
 * time.js — durations and the session clock.
 *
 * Every duration in the engine and in the data file is in milliseconds.
 * The session file may also use readable strings such as "15 s", "3 min",
 * "500 ms" or "1.5 h"; parseDuration() turns them into milliseconds once,
 * when the session file is checked, so the engine never sees strings.
 *
 * The only clock is performance.now(): it is monotonic (it never jumps when
 * the computer's date changes) and has sub-millisecond resolution. Browser
 * events carry event.timeStamp on the same time base, which lets us date a
 * click at the moment it happened rather than when our code ran.
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  const UNITS = {
    ms: 1,
    s: 1000, sec: 1000, second: 1000, seconds: 1000, seconde: 1000, secondes: 1000,
    min: 60000, minute: 60000, minutes: 60000,
    h: 3600000, hour: 3600000, hours: 3600000, heure: 3600000, heures: 3600000,
  };

  /**
   * Convert a duration from the session file into milliseconds.
   * @param {number|string} value  a number (already in ms) or a string like "15 s"
   * @returns {number|null}  milliseconds, or null if the value cannot be read
   */
  function parseDuration(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value !== "string") return null;
    // Accept a comma as decimal separator ("1,5 s"), as French users write it.
    const match = value.trim().replace(",", ".").match(/^(-?\d+(?:\.\d+)?)\s*([a-zA-Z]*)$/);
    if (!match) return null;
    const unit = match[2] === "" ? "ms" : match[2].toLowerCase();
    if (!(unit in UNITS)) return null;
    return Number(match[1]) * UNITS[unit];
  }

  /** Current time in ms on the performance.now() time base. */
  function now() {
    return performance.now();
  }

  SB.time = { parseDuration, now };
})();
