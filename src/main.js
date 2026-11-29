/*
 * main.js — starts the experiment when index.html opens.
 *
 * URL parameters (all optional):
 *   session=demo_vi      session file to use: sessions/demo_vi.json
 *   lang=en              language of the instructions (overrides the session file)
 *   participant=P01      participant code (otherwise asked on screen in the lab)
 *   PROLIFIC_PID, STUDY_ID, SESSION_ID   added by Prolific
 *
 * Opening index.html directly from a folder (file://, lab computer without
 * Internet): browsers forbid a page to read other files of the folder by
 * itself. The page then asks the experimenter to choose the session file
 * and the instructions file; everything else works the same.
 *
 * Messages on this page are for the experimenter, hence in French.
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});
  const root = document.getElementById("app");

  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function showErrors(title, errors) {
    root.innerHTML = `<div class="sb-setup"><h1>${escapeHtml(title)}</h1>
      <ul class="sb-errors">${errors.map((e) => "<li>" + escapeHtml(e) + "</li>").join("")}</ul>
      <p>Corrigez le fichier puis rechargez la page.</p></div>`;
  }

  async function fetchText(path) {
    const response = await fetch(path, { cache: "no-cache" });
    if (!response.ok) throw new Error(`${path} : ${response.status}`);
    return response.text();
  }

  /** Ask the experimenter to choose files (used when the page cannot read them itself). */
  function pickFiles(needSession, needInstructions, reason) {
    return new Promise((resolve) => {
      root.innerHTML = `<div class="sb-setup"><h1>Boîte de Skinner — préparation</h1>
        <p>${escapeHtml(reason)}</p>
        ${needSession ? '<p><label>Fichier de session (.json) : <input type="file" id="sb-session-file" accept=".json,application/json"></label></p>' : ""}
        ${needInstructions ? '<p><label>Fichier de consignes (.txt) : <input type="file" id="sb-instructions-file" accept=".txt,text/plain"></label></p>' : ""}
        <p><button type="button" class="sb-button" id="sb-load">Continuer</button></p></div>`;
      root.querySelector("#sb-load").addEventListener("click", async () => {
        const read = async (id) => {
          const input = root.querySelector(id);
          if (!input || !input.files[0]) return null;
          return { name: input.files[0].name, text: await input.files[0].text() };
        };
        const session = needSession ? await read("#sb-session-file") : null;
        const instructions = needInstructions ? await read("#sb-instructions-file") : null;
        if ((needSession && !session) || (needInstructions && !instructions)) {
          alert("Choisissez le ou les fichiers demandés.");
          return;
        }
        resolve({ session, instructions });
      });
    });
  }

  async function start() {
    const params = new URLSearchParams(location.search);
    const sessionName = (params.get("session") || "demo_vi").replace(/\.json$/, "");
    const lang = params.get("lang");

    // 1. Session file.
    let sessionText = null;
    let sessionFile = sessionName + ".json";
    try {
      sessionText = await fetchText("sessions/" + sessionFile);
    } catch (error) {
      const reason = location.protocol === "file:"
        ? "La page est ouverte depuis un dossier : choisissez les fichiers à utiliser."
        : `Le fichier sessions/${sessionFile} est introuvable. Choisissez un fichier de session.`;
      const picked = await pickFiles(true, location.protocol === "file:", reason);
      sessionText = picked.session.text;
      sessionFile = picked.session.name;
      if (picked.instructions) start.pickedInstructions = picked.instructions;
    }
    let rawConfig;
    try { rawConfig = JSON.parse(sessionText); } catch (e) { rawConfig = null; }
    const checked = SB.sessionConfig.parse(sessionText, sessionFile.replace(/\.json$/, ""));
    if (checked.errors.length) { showErrors(`Erreurs dans le fichier de session ${sessionFile}`, checked.errors); return; }
    const config = checked.config;
    if (lang) {
      if (lang !== "fr" && lang !== "en") { showErrors("Paramètre lang", [`lang=${lang} : valeurs possibles fr ou en.`]); return; }
      config.language = lang;
    }

    // 2. Instructions file, in the chosen language.
    let instructionsText = start.pickedInstructions ? start.pickedInstructions.text : null;
    const path = config.instructions_file && config.instructions_file[config.language];
    if (instructionsText === null && path) {
      try {
        instructionsText = await fetchText(path);
      } catch (error) {
        const picked = await pickFiles(false, true, `Le fichier de consignes ${path} est introuvable. Choisissez-le.`);
        instructionsText = picked.instructions.text;
      }
    }
    const instructions = SB.instructions.parse(instructionsText || "");
    const errors = instructions.errors.concat(SB.instructions.checkReferences(config, instructions));
    if (errors.length) { showErrors("Erreurs dans le fichier de consignes", errors); return; }

    // 3. Run.
    root.innerHTML = "";
    const result = await SB.runSession({
      config, rawConfig, sessionFile, instructions, root,
      participantId: params.get("participant"),
    });
    SB.lastResult = result; // handy for automated tests and the browser console
  }

  start().catch((error) => {
    console.error(error);
    showErrors("Erreur inattendue", [String(error && error.stack || error)]);
  });
})();
