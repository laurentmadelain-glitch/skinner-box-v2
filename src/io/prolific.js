/*
 * prolific.js — link with Prolific.
 *
 * Prolific opens the study with three URL parameters, which the study URL
 * on Prolific must contain (Prolific adds them when "URL parameters" is
 * selected): PROLIFIC_PID, STUDY_ID, SESSION_ID.
 *
 * The Prolific ID is kept in the data file: it is anonymous for the
 * research team (only Prolific links it to a person) and it is needed to
 * pay participants and bonuses. The consent text must say so.
 *
 * At the end, the participant is sent back to Prolific with a completion
 * code: completion_code for a finished session, stopped_code for a session
 * stopped by a check (so the two cases can be told apart on Prolific).
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  const COMPLETE_URL = "https://app.prolific.com/submissions/complete?cc=";

  /** Read the Prolific parameters of the page URL (null if absent). */
  function read(search) {
    const params = new URLSearchParams(search === undefined ? globalThis.location.search : search);
    const pid = params.get("PROLIFIC_PID");
    if (!pid) return null;
    return {
      prolific_pid: pid,
      study_id: params.get("STUDY_ID"),
      prolific_session_id: params.get("SESSION_ID"),
    };
  }

  /** URL to send the participant back to, or null if no code is configured. */
  function completionUrl(config, status) {
    const code = status === "complete" ? config.prolific.completion_code : config.prolific.stopped_code;
    return code ? COMPLETE_URL + encodeURIComponent(code) : null;
  }

  SB.prolific = { read, completionUrl };
})();
