/*
 * recorder.js — the single data file of a session.
 *
 * One session produces one JSON file, <session>_<session_id>.json, and
 * nothing else. It is built in memory from the first instant:
 *
 *   header      software version, copy of the session file (raw and
 *               normalised), seed, participant, browser, screen, frame
 *               rate, start and end dates, status
 *   lists       every random list drawn (VI intervals), for replay
 *   events      one object per event, in order (see EVENT FIELDS below)
 *   phases      one summary per finished phase
 *   uploads     every attempt to send the file, with its result
 *
 * Backup: the whole file is copied into the browser's localStorage at most
 * once per second while something changed (copying after every single
 * event would cost several ms per click on long sessions). If the page
 * crashes, the copy is still there; see docs/donnees.md to recover it.
 *
 * EVENT FIELDS (always present, null when not relevant):
 *   t_session_ms   ms since the session started (performance.now)
 *   t_phase_ms     ms since the current phase started
 *   phase_index    0, 1, 2... (null outside phases)
 *   phase_name
 *   component      reserved for compound schedules (null for now)
 *   event          what happened (response, collect, ...: docs/donnees.md)
 *   key            left / center / right / collect
 *   input_type     mouse / keyboard / touch
 *   x, y           pointer position in fraction of the window (0 to 1)
 *   points_total   points after the event
 *   schedule_state state of the schedule (e.g. current interval, armed)
 * Some events add fields of their own (points, latency_ms, cause...).
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  const BACKUP_PERIOD_MS = 1000;
  // Only the copies of the last few sessions are kept, so that a lab
  // computer running many participants never fills its storage.
  const BACKUPS_KEPT = 5;
  const INDEX_KEY = "skinnerbox:index";

  // Register a backup key and delete the oldest copies beyond BACKUPS_KEPT.
  function registerBackup(storage, key) {
    let index = [];
    try { index = JSON.parse(storage.getItem(INDEX_KEY)) || []; } catch (e) { index = []; }
    if (index.includes(key)) return;
    index.push(key);
    while (index.length > BACKUPS_KEPT) storage.removeItem(index.shift());
    storage.setItem(INDEX_KEY, JSON.stringify(index));
  }

  /**
   * @param {object} header  initial header fields
   * @param {object} hooks   {now(): number, points(): number} to read the
   *                         current time and points total
   */
  function createRecorder(header, hooks) {
    const data = {
      header: Object.assign({ status: "incomplete" }, header),
      lists: [],
      events: [],
      phases: [],
      uploads: [],
    };
    let sessionStart = null;
    let phase = { index: null, name: null, start: null };
    let dirty = false;
    let lastBackup = -Infinity;

    function storageKey() {
      return "skinnerbox:" + fileName();
    }

    function fileName() {
      return `${data.header.session}_${data.header.session_id}.json`;
    }

    /**
     * Add one event. `fields.event` is required; `t` (performance.now time
     * base) defaults to now. Returns the stored object, so that a field
     * such as t_drawn_ms can be added once the screen has been redrawn.
     */
    function log(fields, t) {
      const time = t === undefined ? hooks.now() : t;
      const entry = {
        t_session_ms: sessionStart === null ? 0 : round(time - sessionStart),
        t_phase_ms: phase.start === null ? null : round(time - phase.start),
        phase_index: phase.index,
        phase_name: phase.name,
        component: null,
        event: null,
        key: null,
        input_type: null,
        x: null,
        y: null,
        points_total: hooks.points(),
        schedule_state: null,
      };
      Object.assign(entry, fields);
      // Keep the events in time order. A click is dated when the browser
      // received it, which can be a few ms before the frame that was being
      // handled; such an event is inserted at its place instead of at the end.
      let i = data.events.length;
      while (i > 0 && data.events[i - 1].t_session_ms > entry.t_session_ms) i--;
      data.events.splice(i, 0, entry);
      dirty = true;
      return entry;
    }

    // Times are kept to 0.1 ms: finer digits are below what browsers measure.
    function round(ms) {
      return Math.round(ms * 10) / 10;
    }

    /** Save to localStorage if something changed and the last copy is old enough. */
    function backup(t, force) {
      if (!dirty) return;
      const time = t === undefined ? hooks.now() : t;
      if (!force && time - lastBackup < BACKUP_PERIOD_MS) return;
      lastBackup = time;
      dirty = false;
      try {
        const storage = globalThis.localStorage;
        if (!storage) return;
        registerBackup(storage, storageKey());
        storage.setItem(storageKey(), serialize());
      } catch (error) {
        // Storage full or forbidden (private browsing): the file stays in
        // memory and is still sent at the end of each phase.
        if (!data.header.backup_error) data.header.backup_error = String(error && error.name);
      }
    }

    /**
     * JSON text of the file. Each event is written on its own line, so the
     * file stays readable in a text editor while remaining standard JSON.
     */
    function serialize() {
      const parts = [];
      parts.push('{\n"header": ' + JSON.stringify(data.header, null, 1));
      parts.push(',\n"lists": ' + JSON.stringify(data.lists));
      parts.push(',\n"phases": ' + JSON.stringify(data.phases, null, 1));
      parts.push(',\n"uploads": ' + JSON.stringify(data.uploads));
      parts.push(',\n"events": [\n' + data.events.map((e) => JSON.stringify(e)).join(",\n") + "\n]\n}\n");
      return parts.join("");
    }

    return {
      data,
      log,
      backup,
      serialize,
      fileName,
      round,
      markDirty() { dirty = true; },
      startSession(t) { sessionStart = t; },
      sessionTime(t) { return sessionStart === null ? 0 : t - sessionStart; },
      setPhase(index, name, t) { phase = { index, name, start: t }; },
      clearPhase() { phase = { index: null, name: null, start: null }; },
      addList(entry) { data.lists.push(Object.assign({ phase_index: phase.index }, entry)); dirty = true; },
    };
  }

  SB.createRecorder = createRecorder;
})();
