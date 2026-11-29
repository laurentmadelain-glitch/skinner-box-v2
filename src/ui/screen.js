/*
 * screen.js — everything the participant sees and touches.
 *
 * The screen has three fixed key positions (left, center, right), a points
 * counter, a collect button, an optional stimulus area above the keys
 * (empty for now), and an overlay used for instructions and messages.
 *
 * The screen makes no decision: it reports inputs to the session through
 * handlers and applies display changes it is asked for. Inputs are dated
 * with event.timeStamp, i.e. the moment the browser received them, on the
 * same time base as performance.now().
 *
 * Responses use "pointerdown" rather than "click": a click is only sent
 * when the button is released, which would add the duration of the press
 * to every latency.
 *
 * Display changes are dated when they are actually drawn: afterNextPaint()
 * calls back with the time of the screen frame that shows the change.
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  const KEYS = ["left", "center", "right"];

  /**
   * @param {HTMLElement} root  element that receives the screen
   * @param {object} options  {keyboard: {left, center, right, collect}, input: [...], messages}
   * @param {object} handlers  {onKey(key, t, input), onCollect(t, input), onOffKey(t, input)}
   */
  function createScreen(root, options, handlers) {
    const messages = options.messages;
    root.innerHTML = `
      <div class="sb-app">
        <div class="sb-points" hidden><span class="sb-points-label"></span> <span class="sb-points-value">0</span></div>
        <div class="sb-stimulus"></div>
        <div class="sb-keys">
          ${KEYS.map((k) => `<div class="sb-key sb-hidden" data-key="${k}" role="button" aria-label="${k}"></div>`).join("")}
        </div>
        <div class="sb-collect-area"><button type="button" class="sb-collect" hidden></button></div>
        <div class="sb-overlay" hidden><div class="sb-overlay-box"><div class="sb-overlay-content"></div><div class="sb-overlay-actions"></div></div></div>
      </div>`;
    const app = root.querySelector(".sb-app");
    const keyEls = {};
    KEYS.forEach((k) => { keyEls[k] = root.querySelector(`.sb-key[data-key="${k}"]`); });
    const pointsBox = root.querySelector(".sb-points");
    const pointsValue = root.querySelector(".sb-points-value");
    root.querySelector(".sb-points-label").textContent = messages.points;
    const collectButton = root.querySelector(".sb-collect");
    collectButton.textContent = messages.collect;
    const overlay = root.querySelector(".sb-overlay");
    const overlayContent = root.querySelector(".sb-overlay-content");
    const overlayActions = root.querySelector(".sb-overlay-actions");

    const flashes = {};        // key -> time at which the flash ends
    let paintQueue = [];
    let responding = false;    // true while a phase is running

    // Event time on the performance.now() time base. Very old browsers gave
    // timeStamp as a date; then we fall back on the current time.
    function eventTime(e) {
      const t = e.timeStamp;
      const now = performance.now();
      return typeof t === "number" && t > 0 && Math.abs(now - t) < 10000 ? t : now;
    }

    function pointerInput(e) {
      return {
        type: e.pointerType === "touch" ? "touch" : e.pointerType === "pen" ? "touch" : "mouse",
        x: Math.round((e.clientX / window.innerWidth) * 10000) / 10000,
        y: Math.round((e.clientY / window.innerHeight) * 10000) / 10000,
        trusted: e.isTrusted,
      };
    }

    function allowed(input) {
      return options.input.includes(input.type);
    }

    app.addEventListener("pointerdown", (e) => {
      if (!responding || !overlay.hidden) return;
      const t = eventTime(e);
      const input = pointerInput(e);
      if (!allowed(input)) return;
      const keyEl = e.target.closest(".sb-key");
      e.preventDefault(); // no text selection, no double-tap zoom
      if (keyEl && !keyEl.classList.contains("sb-hidden")) handlers.onKey(keyEl.dataset.key, t, input);
      else if (e.target.closest(".sb-collect") && !collectButton.hidden) handlers.onCollect(t, input);
      else handlers.onOffKey(t, input);
    });

    window.addEventListener("keydown", (e) => {
      if (!responding || !overlay.hidden || e.repeat) return; // a held key is one response
      if (!options.input.includes("keyboard")) return;
      const t = eventTime(e);
      const input = { type: "keyboard", x: null, y: null, trusted: e.isTrusted };
      const map = options.keyboard;
      if (e.key === map.collect) { e.preventDefault(); handlers.onCollect(t, input); return; }
      const key = KEYS.find((k) => map[k] === e.key);
      if (key) { e.preventDefault(); handlers.onKey(key, t, input); }
    });

    /** Overlay with HTML content and one button; resolves with the click time. */
    function showOverlay(html, buttonLabel, extra) {
      overlayContent.innerHTML = html;
      overlayActions.innerHTML = "";
      if (extra) overlayActions.appendChild(extra);
      overlay.hidden = false;
      return new Promise((resolve) => {
        if (!buttonLabel) return; // message without button: never resolves
        const button = document.createElement("button");
        button.type = "button";
        button.className = "sb-button";
        button.textContent = buttonLabel;
        button.addEventListener("click", (e) => {
          overlay.hidden = true;
          resolve(eventTime(e));
        }, { once: true });
        overlayActions.appendChild(button);
        button.focus();
      });
    }

    return {
      setResponding(on) { responding = on; },

      setKeys(states, inactiveStyle) {
        KEYS.forEach((k) => {
          const el = keyEls[k];
          const state = states[k];
          el.classList.toggle("sb-hidden", state === "hidden" || (state === "inactive" && inactiveStyle === "hidden"));
          el.classList.toggle("sb-inactive", state === "inactive");
          el.classList.remove("sb-flash");
        });
      },

      flashKey(key, ms) {
        keyEls[key].classList.add("sb-flash");
        flashes[key] = performance.now() + ms;
      },

      showCollect(visible) { collectButton.hidden = !visible; },
      setPoints(n) { pointsValue.textContent = String(n); },
      setPointsVisible(visible) { pointsBox.hidden = !visible; },

      /** Call `callback(t)` with the time of the frame that shows the latest change. */
      afterNextPaint(callback) { paintQueue.push(callback); },

      /** Called at every frame, after the session has updated. */
      frame(now) {
        KEYS.forEach((k) => {
          if (flashes[k] !== undefined && now >= flashes[k]) { keyEls[k].classList.remove("sb-flash"); delete flashes[k]; }
        });
        if (paintQueue.length) { const queue = paintQueue; paintQueue = []; queue.forEach((cb) => cb(now)); }
      },

      showScreen(html, buttonLabel) { return showOverlay(html, buttonLabel); },

      /** Overlay asking for a text (participant code); resolves with the text. */
      async askText(html, label, buttonLabel) {
        const field = document.createElement("label");
        field.className = "sb-field";
        field.innerHTML = `<span></span> <input type="text" autocomplete="off">`;
        field.querySelector("span").textContent = label;
        const p = showOverlay(html, buttonLabel, field);
        await p;
        return field.querySelector("input").value.trim();
      },

      /** Message without button (e.g. "saving..."); stays until replaced. */
      showMessage(html, extra) { showOverlay(html, null, extra); },
      hideOverlay() { overlay.hidden = true; },
      get overlayVisible() { return !overlay.hidden; },
      clear() { root.querySelector(".sb-keys").hidden = true; collectButton.hidden = true; pointsBox.hidden = true; },
    };
  }

  SB.createScreen = createScreen;
})();
