/*
 * random.js — seeded random numbers.
 *
 * Math.random() cannot be replayed. Every random draw in the engine (VI
 * intervals, list orders) goes through a generator built from a seed, and
 * the seed is written in the data file: running the same session file with
 * the same seed gives exactly the same intervals in the same order.
 *
 * The generator is mulberry32, a small 32-bit generator that is fast and
 * statistically good enough for drawing intervals (it is not meant for
 * cryptography).
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  /**
   * Create a random number generator.
   * @param {number} seed  an integer between 0 and 2^32 - 1
   * @returns {() => number}  a function returning a number in [0, 1)
   */
  function createRng(seed) {
    let state = seed >>> 0;
    return function next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Draw a fresh seed, used when the session file does not fix one. */
  function randomSeed() {
    if (globalThis.crypto && globalThis.crypto.getRandomValues) {
      return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
    }
    return Math.floor(Math.random() * 4294967296);
  }

  /** Return a shuffled copy of an array (Fisher-Yates, every order equally likely). */
  function shuffle(array, rng) {
    const copy = array.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  SB.random = { createRng, randomSeed, shuffle };
})();
