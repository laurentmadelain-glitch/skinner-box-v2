/*
 * phase.js — runs one phase of a session.
 *
 * A phase owns one schedule (simple for now; compound later), the keys on
 * screen, the response consequence, the collect window and the end
 * criteria. It holds no timer of its own: session.js calls update(now) at
 * every screen frame, and the phase compares `now` with the instants it has
 * stored. Nothing can therefore keep running after the phase has ended
 * (a V1 bug: its timers were never stopped).
 *
 * Three clocks, all derived from performance.now():
 *   real time      now - phase start; written as t_phase_ms in the data
 *   active time    real time minus suspensions (hidden tab, fullscreen
 *                  exit); used for the phase duration and collect windows
 *   schedule time  active time minus the time spent collecting, when
 *                  pause_during_collect is true; the only time the
 *                  schedule sees
 *
 * Rules applied to every response (see the cahier des charges):
 *   - a response on an active key is counted unless it falls within the
 *     refractory period of that key (logged as refractory_click);
 *   - every counted response gets the response consequence: the key
 *     flashes for `feedback` ms and `cost` points are removed;
 *   - while the collect button is shown, key responses are logged
 *     (collect_period_click) but not counted;
 *   - a reinforcer is credited only when the participant collects it within
 *     collect_window ms; otherwise it is lost and logged as such.
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  /**
   * @param {object} deps
   *   phase      normalised phase from session-config.js
   *   index      position of the phase in the session (0-based)
   *   session    normalised session configuration
   *   recorder   see recorder.js
   *   screen     see ui/screen.js (any object with the same methods works,
   *              which is how tests run without a browser)
   *   rng        seeded random generator
   *   points     {get(), add(n)} shared by the whole session
   *   onEnd      called once with the phase summary when the phase ends
   *   onReinforcer  (optional) called at each reinforcer, for session-wide counts
   */
  function createPhase(deps) {
    const { phase, index, session, recorder, screen, rng, points, onEnd } = deps;
    const rc = phase.response_consequence;
    const reinforcer = phase.reinforcer;
    const schedule = SB.schedules.get(phase.schedule.type).create(phase.schedule, {
      rng,
      onList: (entry) => recorder.addList(entry),
    });
    const reinforcerPoints = phase.schedule.points !== undefined ? phase.schedule.points : reinforcer.points;

    let startTime = null;
    let suspendedTotal = 0;
    let suspendedSince = null;
    let collectPausedTotal = 0;
    let pending = null;               // reinforcer waiting to be collected
    let ended = false;
    const lastResponse = {};          // per key, real time of the last counted response
    const counts = { responses: {}, reinforcers: {}, inactive_key_clicks: 0, refractory_clicks: 0,
      offkey_clicks: 0, collect_period_clicks: 0, collected: 0, lost: 0, points: 0 };

    function activeTime(now) {
      const ongoing = suspendedSince === null ? 0 : now - suspendedSince;
      return now - startTime - suspendedTotal - ongoing;
    }

    function scheduleTime(now) {
      const active = activeTime(now);
      const ongoing = pending && reinforcer.pause_during_collect ? active - pending.startActive : 0;
      return active - collectPausedTotal - ongoing;
    }

    function log(fields, now) {
      fields.schedule_state = Object.assign({ t_schedule_ms: recorder.round(scheduleTime(now)) }, schedule.state());
      return recorder.log(fields, now);
    }

    function logScheduleEvents(outcome, now) {
      outcome.events.forEach((e) => log(Object.assign({}, e), now));
    }

    function deliver(now, key) {
      counts.reinforcers[key || "none"] = (counts.reinforcers[key || "none"] || 0) + 1;
      if (deps.onReinforcer) deps.onReinforcer();
      log({ event: "reinforcer_due", key, points: reinforcerPoints }, now);
      if (!reinforcer.require_collect) {
        credit(reinforcerPoints);
        log({ event: "points_credited", points: reinforcerPoints }, now);
        return;
      }
      pending = { points: reinforcerPoints, startActive: activeTime(now), startReal: now };
      screen.showCollect(true);
      const shown = log({ event: "collect_shown", points: reinforcerPoints }, now);
      // Date the button at the frame where it was actually drawn.
      screen.afterNextPaint((t) => { shown.t_drawn_ms = recorder.round(recorder.sessionTime(t)); });
    }

    function credit(n) {
      points.add(n);
      counts.points += n;
      screen.setPoints(points.get());
    }

    function closeCollect(now) {
      if (reinforcer.pause_during_collect) collectPausedTotal += activeTime(now) - pending.startActive;
      pending = null;
      screen.showCollect(false);
    }

    function endCriteriaMet(now) {
      const end = phase.end;
      const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
      if (end.duration !== undefined && activeTime(now) >= end.duration) return "duration";
      if (end.reinforcers !== undefined && total(counts.reinforcers) >= end.reinforcers) return "reinforcers";
      if (end.responses !== undefined && total(counts.responses) >= end.responses) return "responses";
      return null;
    }

    function finish(now, reason) {
      if (ended) return;
      ended = true;
      if (pending) {
        log({ event: "reinforcer_lost", cause: reason, points: pending.points }, now);
        counts.lost++;
        closeCollect(now);
      }
      const finalState = schedule.stop(scheduleTime(now));
      log({ event: "phase_end", reason, final_state: finalState }, now);
      const minutes = activeTime(now) / 60000;
      const rates = {};
      Object.keys(counts.responses).forEach((k) => { rates[k] = minutes > 0 ? counts.responses[k] / minutes : null; });
      const summary = Object.assign({
        phase_index: index,
        phase_name: phase.name,
        end_reason: reason,
        duration_ms: Math.round(activeTime(now)),
        real_duration_ms: Math.round(now - startTime),
        response_rate_per_min: rates,
        points_total: points.get(),
      }, counts);
      onEnd(summary);
    }

    return {
      get ended() { return ended; },
      get collecting() { return pending !== null; },

      start(now) {
        startTime = now;
        recorder.setPhase(index, phase.name, now);
        screen.setKeys(phase.keys, session.inactive_keys);
        screen.setPointsVisible(phase.show_points);
        screen.setPoints(points.get());
        schedule.start(0);
        const started = log({ event: "phase_start", schedule: phase.schedule.type, keys: phase.keys }, now);
        screen.afterNextPaint((t) => { started.t_drawn_ms = recorder.round(recorder.sessionTime(t)); });
      },

      /** Called at every frame. */
      update(now) {
        if (ended || suspendedSince !== null) return;
        if (!(pending && reinforcer.pause_during_collect)) {
          const outcome = schedule.update(scheduleTime(now));
          logScheduleEvents(outcome, now);
          if (outcome.reinforce && !pending) deliver(now, null);
        }
        if (pending && activeTime(now) - pending.startActive >= reinforcer.collect_window) {
          log({ event: "reinforcer_lost", cause: "collect_window", points: pending.points }, now);
          counts.lost++;
          closeCollect(now);
        }
        if (!pending) {
          const reason = endCriteriaMet(now);
          if (reason) finish(now, reason);
        }
      },

      /** A click, touch or key press on one of the three keys. */
      keyResponse(key, now, input) {
        if (ended || suspendedSince !== null) return;
        const where = { key, input_type: input.type, x: input.x, y: input.y,
          target_location: input.target_location === undefined ? null : input.target_location };
        const state = phase.keys[key];
        if (state !== "active") {
          counts.inactive_key_clicks++;
          log(Object.assign({ event: "inactive_key_click" }, where), now);
          return;
        }
        if (pending) {
          counts.collect_period_clicks++;
          log(Object.assign({ event: "collect_period_click" }, where), now);
          return;
        }
        const previous = lastResponse[key];
        if (previous !== undefined && now - previous < rc.refractory_period) {
          counts.refractory_clicks++;
          log(Object.assign({ event: "refractory_click" }, where), now);
          return;
        }
        lastResponse[key] = now;
        counts.responses[key] = (counts.responses[key] || 0) + 1;
        if (rc.feedback > 0) screen.flashKey(key, rc.feedback);
        screen.moveTarget(key);
        if (rc.cost) credit(-rc.cost);
        const outcome = schedule.response(scheduleTime(now), key);
        logScheduleEvents(outcome, now);
        log(Object.assign({ event: "response", irt_ms: previous === undefined ? null : recorder.round(now - previous),
          cost: rc.cost || 0 }, where), now);
        if (outcome.reinforce) deliver(now, key);
      },

      /** A click on the collect button (or its keyboard key). */
      collectResponse(now, input) {
        if (ended || suspendedSince !== null) return;
        const where = { key: "collect", input_type: input.type, x: input.x, y: input.y };
        if (!pending) {
          log(Object.assign({ event: "collect_unavailable" }, where), now);
          return;
        }
        const latency = now - pending.startReal;
        const amount = pending.points;
        closeCollect(now);
        counts.collected++;
        credit(amount);
        log(Object.assign({ event: "collect", points: amount, latency_ms: recorder.round(latency) }, where), now);
      },

      /** A click on the screen outside the keys and the collect button. */
      offKeyClick(now, input) {
        if (ended || suspendedSince !== null) return;
        counts.offkey_clicks++;
        log({ event: "offkey_click", input_type: input.type, x: input.x, y: input.y, key_near: input.key_near || null }, now);
      },

      /** Freeze every clock (hidden tab, fullscreen exit). */
      suspend(now, cause) {
        if (ended || suspendedSince !== null) return;
        suspendedSince = now;
        log({ event: "pause", cause }, now);
      },

      resume(now) {
        if (ended || suspendedSince === null) return;
        const duration = now - suspendedSince;
        suspendedTotal += duration;
        suspendedSince = null;
        log({ event: "resume", suspended_ms: recorder.round(duration) }, now);
      },

      get suspended() { return suspendedSince !== null; },

      /** Active time of the phase (ms), used for the session duration. */
      activeTime(now) { return startTime === null ? 0 : activeTime(now); },

      /** End the phase now (end of session, failed check...). Idempotent. */
      stop(now, reason) {
        if (suspendedSince !== null) this.resume(now);
        finish(now, reason);
      },
    };
  }

  SB.createPhase = createPhase;
})();
