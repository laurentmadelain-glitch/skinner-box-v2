/*
 * helpers.js — a fake screen and a phase factory, so that phases can be
 * tested with responses at chosen instants, without a browser.
 */
"use strict";
const SB = globalThis.SB;

function fakeScreen() {
  const calls = [];
  return {
    calls,
    collectVisible: false,
    setKeys() {}, setPointsVisible() {}, setPoints(n) { calls.push(["points", n]); },
    showCollect(v) { this.collectVisible = v; calls.push(["collect", v]); },
    flashKey(k) { calls.push(["flash", k]); },
    moveTarget(k) { calls.push(["move", k]); },
    afterNextPaint(cb) { cb(0); },
  };
}

/**
 * Build a phase from a phase description as written in a session file.
 * Returns {phase, recorder, screen, points, ended()}.
 */
function makePhase(phaseSpec, sessionExtra, seed) {
  const raw = Object.assign({ session: "test", phases: [phaseSpec] }, sessionExtra || {});
  const { config, errors } = SB.sessionConfig.validate(raw, "test");
  if (errors.length) throw new Error(errors.join("\n"));
  let total = 0;
  const points = { get: () => total, add: (n) => { total += n; } };
  const recorder = SB.createRecorder({ session: "test", session_id: "x" }, { now: () => 0, points: points.get });
  recorder.startSession(0);
  const screen = fakeScreen();
  let summary = null;
  const phase = SB.createPhase({
    phase: config.phases[0], index: 0, session: config, recorder, screen,
    rng: SB.random.createRng(seed || 1), points, onEnd: (s) => { summary = s; },
  });
  phase.start(0);
  return {
    phase, recorder, screen, points,
    summary: () => summary,
    events: (name) => recorder.data.events.filter((e) => !name || e.event === name),
    respond: (t, key) => { phase.update(t); phase.keyResponse(key || "left", t, { type: "mouse", x: 0.5, y: 0.5 }); },
    collect: (t) => { phase.update(t); phase.collectResponse(t, { type: "mouse", x: 0.5, y: 0.9 }); },
  };
}

module.exports = { fakeScreen, makePhase };
