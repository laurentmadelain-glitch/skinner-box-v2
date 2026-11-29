/*
 * destinations.js — where the data file goes.
 *
 * Chosen by "data": {"destination": ...} in the session file:
 *   "auto"      Pavlovia when the page runs on Pavlovia, otherwise download
 *   "download"  the file is downloaded at the end (lab computers, tests)
 *   "pavlovia"  Pavlovia (pavlovia.js)
 *   "http"      POST to a laboratory server, "url" giving its address
 *
 * Simple saving rule (cahier des charges): the WHOLE file is sent at the
 * end of every phase and replaces the previous copy; no queue, no merge;
 * the last successful copy is the right one. In "download" mode the file
 * is only downloaded at the end (one file per session), and the copy in
 * the browser's storage protects the phases already done.
 *
 * Nothing is ever lost silently: if sending fails at the end, the
 * participant is offered to download the file.
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  /** Offer a text file for download (works offline and from file://). */
  function download(fileName, text) {
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Free the memory a little later: revoking at once can cancel the download.
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function createDestination(config) {
    let kind = config.data.destination;
    if (kind === "auto") kind = SB.pavlovia.isPavloviaHost() ? "pavlovia" : "download";
    const connection = kind === "pavlovia" ? SB.pavlovia.createConnection() : null;
    let pavloviaKey = null; // file name accepted by Pavlovia (see upload())
    let lastSuccess = -Infinity; // time of the last successful remote copy
    let recorder = null;

    function note(entry) {
      const record = Object.assign({ t_session_ms: Math.round(recorder.sessionTime(SB.time.now())), destination: kind }, entry);
      recorder.data.uploads.push(record);
      recorder.markDirty();
      return record;
    }

    // Send the whole file to the remote destination. Returns true on success.
    async function send(when) {
      const text = recorder.serialize();
      if (kind === "pavlovia") {
        if (!connection.storesData()) return false;
        // Pavlovia's own library always names result files .csv. The first
        // send tries .json; if Pavlovia refuses it, the same content is sent
        // under a .csv name and that name is kept for the rest of the session.
        const candidates = pavloviaKey ? [pavloviaKey] : [recorder.fileName(), recorder.fileName() + ".csv"];
        for (const key of candidates) {
          try {
            await connection.upload(key, text);
            pavloviaKey = key;
            lastSuccess = SB.time.now();
            note({ when, key, ok: true, bytes: text.length });
            return true;
          } catch (error) {
            note({ when, key, ok: false, error: String(error.message || error) });
          }
        }
        return false;
      }
      if (kind === "http") {
        try {
          const response = await fetch(config.data.url, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ file_name: recorder.fileName(), data: text }),
          });
          if (!response.ok) throw new Error("HTTP " + response.status);
          lastSuccess = SB.time.now();
          note({ when, ok: true, bytes: text.length });
          return true;
        } catch (error) {
          note({ when, ok: false, error: String(error.message || error) });
          return false;
        }
      }
      return false;
    }

    return {
      get kind() { return kind; },

      /** Prepare the destination before the session starts. */
      async open(rec) {
        recorder = rec;
        if (kind !== "pavlovia") return { destination: kind };
        try {
          const info = await connection.open();
          note({ when: "open", ok: true, pavlovia_status: info.status, pilot: info.pilot, save_format: info.save_format });
          return Object.assign({ destination: kind }, info);
        } catch (error) {
          // Not fatal: the session runs and the file is downloaded at the end.
          note({ when: "open", ok: false, error: String(error.message || error) });
          return { destination: kind, error: String(error.message || error) };
        }
      },

      /**
       * End of a phase. isLast: the final save follows at once, so no copy
       * is sent now. On Pavlovia, a copy is skipped when the previous one is
       * more recent than the minimum interval the server announced; the
       * next phase end or the final save will carry the data.
       */
      async phaseEnd(isLast) {
        recorder.backup(undefined, true);
        if (isLast || (kind !== "pavlovia" && kind !== "http")) return;
        if (kind === "pavlovia" && connection.storesData() && SB.time.now() - lastSuccess < connection.state.throttleMs) {
          note({ when: "phase_end", ok: false, skipped: "upload_throttle" });
          return;
        }
        await send("phase_end");
      },

      /**
       * Final save. Returns {saved, downloaded, expected}: saved = a remote
       * copy is known to be complete; downloaded = the file was offered for
       * download; expected = downloading was the planned way to save.
       */
      async final(status) {
        let saved = false;
        if (kind === "pavlovia" || kind === "http") saved = await send("final");
        if (kind === "pavlovia") {
          try { await connection.close(status === "complete"); } catch (e) { note({ when: "close", ok: false, error: String(e.message || e) }); }
        }
        recorder.backup(undefined, true);
        let downloaded = false;
        if (!saved) { download(recorder.fileName(), recorder.serialize()); downloaded = true; }
        // Downloading is the normal way in "download" mode and in Pavlovia
        // pilot mode; anywhere else it means sending failed.
        const expected = kind === "download" || (kind === "pavlovia" && connection.state.pilot);
        return { saved, downloaded, expected };
      },

      /** The page is closing in the middle of the session: last attempt. */
      pageClosing() {
        recorder.backup(undefined, true);
        if (kind === "pavlovia") connection.beacon(pavloviaKey || recorder.fileName(), recorder.serialize());
      },

      download() { download(recorder.fileName(), recorder.serialize()); },
    };
  }

  SB.createDestination = createDestination;
})();
