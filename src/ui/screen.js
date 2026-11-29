/*
 * screen.js — everything the participant sees and touches.
 *
 * The look is that of the V1 (MARCEL_1, files ResponseKeyManager.js,
 * OperantDiskManager.js and StatusDisplay.js):
 *
 *  - three keys (left, center, right) at one third of the height, each a
 *    ring of 12 small dots around a central dot. An active key has grey
 *    dots with a dark outline; an inactive key is pale (or invisible).
 *  - on an active key, one dot of the ring is the red disk: the response is
 *    a click on the red disk. After each counted response the disk moves
 *    (by default it alternates between 12 o'clock and 6 o'clock, as in the
 *    last version of the V1; it can also jump at random or stay fixed, see
 *    "operandum" in docs/format-session.md). Its position (1 to 12, as on a
 *    clock face) is saved with each response as target_location.
 *  - while points wait to be collected, the red disk disappears (as in V1).
 *  - at the bottom: the points counter, and below it the Collect button,
 *    always visible, greyed out when there is nothing to collect.
 *
 * The screen makes no decision: it reports inputs to the session through
 * handlers and applies the display changes it is asked for. Inputs are
 * dated with event.timeStamp, the moment the browser received them, on the
 * same time base as performance.now(). Responses use "pointerdown" rather
 * than "click", which is only sent when the button is released.
 *
 * Display changes are dated when they are actually drawn: afterNextPaint()
 * calls back with the time of the screen frame that shows the change.
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  const KEYS = ["left", "center", "right"];
  const RING = 12;                 // dots per key
  const RADIUS_VMIN = 12.5;        // ring radius: 1/8 of the smaller side of the window (V1)

  // Dot i is at angle i × 30°, starting at 3 o'clock and turning clockwise
  // (screen y axis points down), as in the V1: i = 0 → 3 h, 3 → 6 h,
  // 6 → 9 h, 9 → 12 h.
  function clockHour(i) {
    const h = (i + 3) % 12;
    return h === 0 ? 12 : h;
  }
  function indexOfHour(hour) {
    return (hour + 9) % 12;
  }

  /**
   * @param {HTMLElement} root  element that receives the screen
   * @param {object} options  {keyboard, input, messages, operandum, rng}
   * @param {object} handlers  {onKey(key, t, input), onCollect(t, input), onOffKey(t, input)}
   */
  function createScreen(root, options, handlers) {
    const messages = options.messages;
    const operandum = options.operandum || { placement: "alternate", position: 12 };
    const rng = options.rng || Math.random;

    const ringHtml = Array.from({ length: RING }, (_, i) => {
      const angle = (i * Math.PI) / 6;
      const x = (RADIUS_VMIN * Math.cos(angle)).toFixed(3);
      const y = (RADIUS_VMIN * Math.sin(angle)).toFixed(3);
      return `<div class="sb-dot" data-index="${i}" style="left: calc(50% + ${x}vmin); top: calc(50% + ${y}vmin)"></div>`;
    }).join("");

    root.innerHTML = `
      <div class="sb-app">
        <div class="sb-stimulus"></div>
        ${KEYS.map((k) => `<div class="sb-key sb-hidden" data-key="${k}">${ringHtml}<div class="sb-center-dot"></div></div>`).join("")}
        <div class="sb-status">
          <div class="sb-points" hidden><span class="sb-points-label"></span><span class="sb-points-value">0</span></div>
          <button type="button" class="sb-collect" disabled></button>
        </div>
        <div class="sb-overlay" hidden><div class="sb-overlay-box"><div class="sb-overlay-content"></div><div class="sb-overlay-actions"></div></div></div>
      </div>`;
    const app = root.querySelector(".sb-app");
    const keyEls = {};
    KEYS.forEach((k) => { keyEls[k] = root.querySelector(`.sb-key[data-key="${k}"]`); });
    const status = root.querySelector(".sb-status");
    const pointsBox = root.querySelector(".sb-points");
    const pointsValue = root.querySelector(".sb-points-value");
    root.querySelector(".sb-points-label").textContent = messages.points + " ";
    const collectButton = root.querySelector(".sb-collect");
    collectButton.textContent = messages.collect;
    const overlay = root.querySelector(".sb-overlay");
    const overlayContent = root.querySelector(".sb-overlay-content");
    const overlayActions = root.querySelector(".sb-overlay-actions");

    const states = { left: "hidden", center: "hidden", right: "hidden" };
    const target = {};         // key -> index (0..11) of the red disk
    const flashes = {};        // key -> time at which the flash ends
    let collecting = false;    // red disks hidden while points wait
    let paintQueue = [];
    let responding = false;    // true while a phase is running

    // --- red disk -------------------------------------------------------------
    function nextIndex(key) {
      const previous = target[key];
      if (operandum.placement === "fixed") return indexOfHour(operandum.position);
      if (operandum.placement === "random") {
        let i;
        do { i = Math.floor(rng() * RING); } while (i === previous);
        return i;
      }
      // "alternate": 12 o'clock first, then 6, 12, 6...
      return previous === indexOfHour(12) ? indexOfHour(6) : indexOfHour(12);
    }

    function drawDisks() {
      KEYS.forEach((k) => {
        const dots = keyEls[k].querySelectorAll(".sb-dot");
        dots.forEach((d) => d.classList.remove("sb-target"));
        if (states[k] === "active" && !collecting && target[k] !== undefined) dots[target[k]].classList.add("sb-target");
      });
    }

    // --- inputs ------------------------------------------------------------------
    // Event time on the performance.now() time base. Very old browsers gave
    // timeStamp as a date; then we fall back on the current time.
    function eventTime(e) {
      const t = e.timeStamp;
      const now = performance.now();
      return typeof t === "number" && t > 0 && Math.abs(now - t) < 10000 ? t : now;
    }

    function pointerInput(e) {
      return {
        type: e.pointerType === "touch" || e.pointerType === "pen" ? "touch" : "mouse",
        x: Math.round((e.clientX / window.innerWidth) * 10000) / 10000,
        y: Math.round((e.clientY / window.innerHeight) * 10000) / 10000,
        trusted: e.isTrusted,
      };
    }

    function targetLocation(key) {
      return target[key] === undefined ? null : clockHour(target[key]);
    }

    app.addEventListener("pointerdown", (e) => {
      if (!responding || !overlay.hidden) return;
      const t = eventTime(e);
      const input = pointerInput(e);
      if (!options.input.includes(input.type)) return;
      e.preventDefault(); // no text selection, no double-tap zoom
      const keyEl = e.target.closest(".sb-key");
      const key = keyEl && keyEl.dataset.key;
      if (e.target.classList.contains("sb-target")) {
        input.target_location = targetLocation(key);
        handlers.onKey(key, t, input);
      } else if (key && states[key] === "inactive" && e.target.closest(".sb-dot, .sb-center-dot")) {
        handlers.onKey(key, t, input); // the phase logs it as inactive_key_click
      } else if (e.target === collectButton) {
        handlers.onCollect(t, input);
      } else {
        // Includes the grey dots of an active key: only the red disk responds.
        input.key_near = key || null;
        handlers.onOffKey(t, input);
      }
    });

    window.addEventListener("keydown", (e) => {
      if (!responding || !overlay.hidden || e.repeat) return; // a held key is one response
      if (!options.input.includes("keyboard")) return;
      const t = eventTime(e);
      const map = options.keyboard;
      if (e.key === map.collect) {
        e.preventDefault();
        handlers.onCollect(t, { type: "keyboard", x: null, y: null, trusted: e.isTrusted });
        return;
      }
      const key = KEYS.find((k) => map[k] === e.key);
      if (key) {
        e.preventDefault();
        handlers.onKey(key, t, { type: "keyboard", x: null, y: null, trusted: e.isTrusted, target_location: targetLocation(key) });
      }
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

      /** Show the keys of a phase: states = {left: "active"|"inactive"|"hidden", ...}. */
      setKeys(newStates, inactiveStyle) {
        KEYS.forEach((k) => {
          states[k] = newStates[k];
          const el = keyEls[k];
          el.classList.toggle("sb-hidden", states[k] === "hidden" || (states[k] === "inactive" && inactiveStyle === "hidden"));
          el.classList.toggle("sb-inactive", states[k] === "inactive");
          el.classList.remove("sb-flash");
          if (states[k] === "active") target[k] = nextIndex(k);
        });
        app.classList.remove("sb-ended");
        drawDisks();
      },

      /** After a counted response: the red disk moves to its next position. */
      moveTarget(key) {
        target[key] = nextIndex(key);
        drawDisks();
      },

      /** Response feedback: the outline of the red disk turns white for ms (V1: 80 ms). */
      flashKey(key, ms) {
        keyEls[key].classList.add("sb-flash");
        flashes[key] = performance.now() + ms;
      },

      /** Points available: the Collect button lights up and the red disks disappear. */
      showCollect(available) {
        collecting = available;
        collectButton.disabled = !available;
        collectButton.classList.toggle("sb-available", available);
        drawDisks();
      },

      setPoints(n) {
        const changed = pointsValue.textContent !== String(n);
        pointsValue.textContent = String(n);
        if (changed && n > 0) {
          // Short "pop" of the counter when points are won (V1), done by CSS.
          pointsBox.classList.remove("sb-pop");
          void pointsBox.offsetWidth;
          pointsBox.classList.add("sb-pop");
        }
      },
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
        await showOverlay(html, buttonLabel, field);
        return field.querySelector("input").value.trim();
      },

      /** Message without button (e.g. "saving..."); stays until replaced. */
      showMessage(html, extra) { showOverlay(html, null, extra); },
      hideOverlay() { overlay.hidden = true; },
      get overlayVisible() { return !overlay.hidden; },

      /** Between phases and at the end: keys and status hidden. */
      clear() {
        KEYS.forEach((k) => { states[k] = "hidden"; keyEls[k].classList.add("sb-hidden"); });
        collecting = false;
        collectButton.disabled = true;
        collectButton.classList.remove("sb-available");
        drawDisks();
        status.hidden = true;
      },
      restore() { status.hidden = false; },
    };
  }

  SB.createScreen = createScreen;
  SB.screenGeometry = { clockHour, indexOfHour };
})();
