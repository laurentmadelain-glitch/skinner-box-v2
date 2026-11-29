/*
 * intervals.js — lists of intervals (or ratios) for variable schedules.
 *
 * A VI t schedule needs a series of intervals whose mean is t. Three
 * distributions are offered, chosen with "distribution" in the session file:
 *
 *  - "fleshler-hoffman" (default): the n values of Fleshler & Hoffman (1962),
 *    which approximate a constant probability of reinforcement over time
 *    while keeping the exact mean. The list is shuffled and used without
 *    replacement; when it is used up, a new shuffled order is drawn.
 *  - "exponential": independent draws from an exponential distribution
 *    (a random-interval, RI, schedule).
 *  - "uniform": independent draws between 0 and 2t. This is what the V1 did;
 *    it is kept only for comparison.
 *
 * Every list that is drawn is reported through onList() so that the data
 * file holds the exact values used (requirement: sessions can be replayed).
 *
 * Reference: Fleshler, M., & Hoffman, H. S. (1962). A progression for
 * generating variable-interval schedules. Journal of the Experimental
 * Analysis of Behavior, 5(4), 529-530.
 * Test cases: tests/intervals.test.js
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  // x ln x, with the convention 0 ln 0 = 0 used by the formula.
  function xlnx(x) {
    return x === 0 ? 0 : x * Math.log(x);
  }

  /**
   * The n Fleshler-Hoffman values for a mean, in increasing order.
   * t_k = mean * [1 + ln n + (n - k) ln(n - k) - (n - k + 1) ln(n - k + 1)]
   */
  function fleshlerHoffman(mean, n) {
    const values = [];
    for (let k = 1; k <= n; k++) {
      values.push(mean * (1 + Math.log(n) + xlnx(n - k) - xlnx(n - k + 1)));
    }
    return values;
  }

  /**
   * Create a source of intervals.
   * @param {object} options  {mean, distribution, n_values, min}
   * @param {() => number} rng  seeded generator (see random.js)
   * @param {(list: number[]) => void} onList  called with each new list drawn
   * @returns {{next: () => number}}
   */
  function createIntervalSource(options, rng, onList) {
    const mean = options.mean;
    const distribution = options.distribution || "fleshler-hoffman";
    const nValues = options.n_values || 12;
    const min = options.min || 0;
    let list = [];

    function refill() {
      if (distribution === "fleshler-hoffman") {
        list = SB.random.shuffle(fleshlerHoffman(mean, nValues), rng);
      } else if (distribution === "exponential") {
        // -mean * ln(1 - u) has mean `mean`; 1 - u avoids ln(0).
        list = Array.from({ length: nValues }, () => -mean * Math.log(1 - rng()));
      } else if (distribution === "uniform") {
        list = Array.from({ length: nValues }, () => rng() * 2 * mean);
      } else {
        throw new Error("Unknown distribution: " + distribution);
      }
      // Round to the millisecond: finer values would only be noise.
      list = list.map((v) => Math.max(min, Math.round(v)));
      if (onList) onList(list.slice());
    }

    return {
      next() {
        if (list.length === 0) refill();
        return list.shift();
      },
    };
  }

  SB.intervals = { fleshlerHoffman, createIntervalSource };
})();
