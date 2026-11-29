/*
 * pavlovia.js — sending the data file to Pavlovia, without any library.
 *
 * Pavlovia does not publish its server interface; what follows reproduces,
 * request by request, what PsychoJS (Pavlovia's own library, file
 * src/core/ServerManager.js, read on 2026-11-29) does. If Pavlovia changes
 * its interface, this is the only file to update.
 *
 *  1. When the experiment runs on Pavlovia (https://run.pavlovia.org/...),
 *     Pavlovia serves a file config.json next to index.html. It gives the
 *     server address (pavlovia.URL) and the project number
 *     (gitlab.projectId). This file is NOT in the repository: Pavlovia
 *     creates it.
 *  2. Open a session:  POST {URL}/api/v2/experiments/{projectId}/sessions
 *     form fields: pilotToken (only in pilot mode, read from the URL
 *     parameter __pilotToken), participantId (if __participantId is given).
 *     Answer: {token, experiment: {status2, saveFormat, ...}}.
 *  3. Send results:    POST .../sessions/{token}/results
 *     form fields: key (the file name), value (the file content).
 *     Each call with the same key replaces the file (to be confirmed by the
 *     first test on Pavlovia; see docs/pavlovia.md).
 *  4. Close the session: DELETE .../sessions/{token}, form field isCompleted.
 *     If the page is being closed, the same is done with
 *     navigator.sendBeacon on .../sessions/{token}/delete.
 *
 * Like PsychoJS, data are sent to the server only when the experiment is
 * RUNNING and not in pilot mode. In pilot mode, Pavlovia expects the data
 * to be downloaded on the participant's computer; we do the same.
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  const HOSTS = ["https://run.pavlovia.org/", "https://pavlovia.org/run/"];

  function isPavloviaHost(href) {
    const url = href === undefined ? globalThis.location.href : href;
    return HOSTS.some((h) => url.indexOf(h) === 0);
  }

  function form(fields) {
    const data = new FormData();
    Object.keys(fields).forEach((k) => { if (fields[k] !== undefined && fields[k] !== null) data.append(k, fields[k]); });
    return data;
  }

  // Same fetch options as PsychoJS's queryServer().
  async function query(method, url, fields) {
    const response = await fetch(url, {
      method, mode: "cors", cache: "no-cache", credentials: "same-origin",
      redirect: "follow", referrerPolicy: "no-referrer", body: form(fields),
    });
    let body = null;
    try { body = await response.json(); } catch (e) { body = null; }
    if (response.status !== 200) {
      throw new Error(`Pavlovia ${method} ${response.status}: ${body && body.error ? JSON.stringify(body.error) : response.statusText}`);
    }
    return body;
  }

  /**
   * Create a connection. Call open() first; then upload() any number of
   * times; then close(). Every method reports problems by throwing an Error
   * whose message is saved in the data file.
   */
  function createConnection() {
    const params = new URLSearchParams(globalThis.location.search);
    const pilotToken = params.get("__pilotToken");
    const state = { base: null, token: null, status: null, saveFormat: null, open: false, pilot: !!pilotToken };

    async function open() {
      const response = await fetch("config.json", { method: "GET", cache: "no-cache", credentials: "same-origin" });
      if (response.status !== 200) throw new Error("config.json not found (status " + response.status + ")");
      const config = await response.json();
      if (!config.pavlovia || !config.pavlovia.URL || !config.gitlab || config.gitlab.projectId === undefined) {
        throw new Error("config.json has no pavlovia.URL or gitlab.projectId");
      }
      state.base = `${config.pavlovia.URL}/api/v2/experiments/${config.gitlab.projectId}/sessions`;
      const answer = await query("POST", state.base, {
        pilotToken: pilotToken || undefined,
        participantId: params.get("__participantId") || undefined,
      });
      if (!answer || !answer.token) throw new Error("Pavlovia answered without a session token");
      state.token = answer.token;
      state.status = answer.experiment && answer.experiment.status2;
      state.saveFormat = answer.experiment && answer.experiment.saveFormat;
      // Minimum time between two uploads, in minutes, announced by the
      // server (PsychoJS uses 5 when the server says nothing). Sending more
      // often may be refused, so phase-end copies respect it (destinations.js).
      const throttle = answer.experiment && answer.experiment.uploadThrottlePeriod;
      state.throttleMs = (typeof throttle === "number" ? throttle : 5) * 60000;
      state.open = true;
      return { status: state.status, pilot: state.pilot, save_format: state.saveFormat };
    }

    /** True when Pavlovia keeps the data (RUNNING and not piloting). */
    function storesData() {
      return state.open && state.status === "RUNNING" && !state.pilot;
    }

    async function upload(key, text) {
      return query("POST", `${state.base}/${state.token}/results`, { key, value: text });
    }

    async function close(isCompleted) {
      if (!state.open) return null;
      state.open = false;
      return query("DELETE", `${state.base}/${state.token}`, { isCompleted: String(!!isCompleted) });
    }

    /**
     * Last-chance save when the page is closing: no answer can be awaited.
     * Browsers limit a beacon to about 64 KB, so for long sessions only the
     * session close gets through; the copy sent at the end of the previous
     * phase is then the one kept.
     */
    function beacon(key, text) {
      if (!state.open || !navigator.sendBeacon) return;
      if (storesData()) navigator.sendBeacon(`${state.base}/${state.token}/results`, form({ key, value: text }));
      navigator.sendBeacon(`${state.base}/${state.token}/delete`, form({ isCompleted: "false" }));
      state.open = false;
    }

    return { open, storesData, upload, close, beacon, state };
  }

  SB.pavlovia = { isPavloviaHost, createConnection };
})();
