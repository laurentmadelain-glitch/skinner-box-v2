/*
 * registry.js — the common interface of all schedules, and the list of
 * schedules the engine knows.
 *
 * A schedule is a small object that only decides WHEN a reinforcer is due.
 * It never touches the screen, the points, the data file or any timer:
 * the phase (src/core/phase.js) gives it the time and the responses, and it
 * answers with an "outcome". This is what makes every schedule testable
 * without a browser, and what will let compound schedules (concurrent,
 * chained...) assemble simple ones without modifying them.
 *
 * Time given to a schedule is "schedule time" in ms: it starts at 0 when the
 * schedule starts and stands still while the clocks are paused (for instance
 * while the participant collects points). A schedule therefore never needs
 * pause() or resume().
 *
 * Interface of a schedule object:
 *   keys                  array of the keys it uses, e.g. ["left"]
 *   start(t)              called once, at schedule time t (usually 0)
 *   update(t)             called at every frame; returns an outcome
 *   response(t, key)      called for each counted response; returns an outcome
 *   state()               small object describing the current state, saved
 *                         with each event (field schedule_state)
 *   stop(t)               called once at the end; returns the final state.
 *                         A second call does nothing.
 *
 * An outcome is { reinforce: boolean, events: [ {event: "...", ...} ] }:
 * reinforce tells the phase to deliver a reinforcer now; events are extra
 * lines for the data file (for example the instant a VI interval elapsed).
 *
 * To add a schedule: copy src/schedules/_template.js, give it a type, and
 * add a <script> line in index.html. See docs/ajouter-un-programme.md.
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  const types = {};

  /**
   * Register a schedule type.
   * @param {string} type  name used in the session file, e.g. "VI"
   * @param {object} definition  {validate(spec, check), create(spec, context)}
   *   validate() reads and normalises the parameters of the session file
   *   (durations become ms) and reports mistakes through `check`;
   *   create() returns a schedule object following the interface above.
   */
  function register(type, definition) {
    types[type.toUpperCase()] = definition;
  }

  function get(type) {
    return typeof type === "string" ? types[type.toUpperCase()] : undefined;
  }

  function list() {
    return Object.keys(types);
  }

  /** The outcome "nothing happens", shared to avoid creating objects at every frame. */
  const NOTHING = Object.freeze({ reinforce: false, events: Object.freeze([]) });

  SB.schedules = { register, get, list, NOTHING };
})();
