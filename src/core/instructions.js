/*
 * instructions.js — reads the participant instructions file.
 *
 * All the text a participant reads lives in one plain-text file per
 * language (instructions/instructions_fr.txt, instructions_en.txt), so that
 * instructions can be edited or translated without touching the code.
 *
 * Format (full description at the top of instructions_fr.txt):
 *
 *   [ecran: welcome]       starts a screen named "welcome" ([screen: ...] also works)
 *   # Title                a title; ## Subtitle for a smaller one
 *   **bold**  *italic*     emphasis inside a line
 *   - item                 a bulleted list
 *   {points_total}         replaced by a value when the screen is shown
 *   (empty line)           starts a new paragraph
 *   // note                a comment, never shown
 *
 *   [messages]             short texts of the interface (buttons, notices),
 *   continue = Continuer   one per line: name = text
 *
 * The session file refers to screens by their name (start_instructions,
 * the "instructions" of each phase, end_instructions).
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  // Interface texts used when the file does not define them.
  const DEFAULT_MESSAGES = {
    continue: "Continue",
    collect: "Collect",
    points: "Points:",
    paused: "The task is paused. Click the button to resume.",
    resume: "Resume",
    saving: "Saving your data, please wait…",
    saved: "Your data have been saved.",
    downloaded: "The data file has been downloaded to this computer.",
    save_failed: "Your data could not be sent. Please download the file and send it to the experimenter.",
    download: "Download the data file",
    redirect: "You will now be redirected to Prolific.",
    end: "The session is over. Thank you!",
    stopped: "The session has been stopped.",
    prolific_missing: "This study must be opened from Prolific.",
    participant_code: "Participant code",
    start: "Start",
  };

  const TAG = /^\[\s*(ecran|écran|screen)\s*:\s*([A-Za-z0-9_\-]+)\s*\]$/i;
  const MESSAGES_TAG = /^\[\s*messages\s*\]$/i;

  /**
   * Parse the text of an instructions file.
   * @returns {{screens: object, messages: object, errors: string[]}}
   */
  function parse(text) {
    const screens = {};
    const messages = Object.assign({}, DEFAULT_MESSAGES);
    const errors = [];
    let current = null;   // {type: "screen"|"messages", id}
    const lines = String(text).replace(/\r\n?/g, "\n").split("\n");

    lines.forEach((rawLine, i) => {
      const line = rawLine.trim();
      const lineNo = i + 1;
      if (line.startsWith("//")) return;
      const tag = line.match(TAG);
      if (tag) {
        const id = tag[2];
        if (screens[id]) errors.push(`ligne ${lineNo} : l'écran « ${id} » existe déjà plus haut.`);
        screens[id] = [];
        current = { type: "screen", id };
        return;
      }
      if (MESSAGES_TAG.test(line)) { current = { type: "messages" }; return; }
      if (line.startsWith("[") && line.endsWith("]")) {
        errors.push(`ligne ${lineNo} : balise non reconnue « ${line} ». Écrivez [ecran: nom] ou [messages].`);
        return;
      }
      if (current === null) {
        if (line !== "") errors.push(`ligne ${lineNo} : ce texte n'appartient à aucun écran. Ajoutez une balise [ecran: nom] au-dessus.`);
        return;
      }
      if (current.type === "messages") {
        if (line === "") return;
        const m = line.match(/^([A-Za-z0-9_]+)\s*[=:]\s*(.*)$/);
        if (!m) errors.push(`ligne ${lineNo} : dans [messages], écrivez nom = texte.`);
        else messages[m[1]] = m[2];
        return;
      }
      screens[current.id].push(rawLine);
    });
    return { screens, messages, errors };
  }

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // Inline formatting of one (already escaped) line.
  function inline(s) {
    return s
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>");
  }

  /** Replace {name} with variables[name]; unknown names are left visible and reported. */
  function substitute(line, variables, missing) {
    return line.replace(/\{([A-Za-z0-9_]+)\}/g, (whole, name) => {
      if (Object.prototype.hasOwnProperty.call(variables, name)) return String(variables[name]);
      missing.add(name);
      return whole;
    });
  }

  /**
   * Turn the lines of a screen into HTML.
   * @returns {{html: string, missing: string[]}}  missing = unknown variables
   */
  function render(lines, variables) {
    const missing = new Set();
    const out = [];
    let paragraph = [];
    let list = [];
    const flushParagraph = () => { if (paragraph.length) out.push("<p>" + paragraph.join("<br>") + "</p>"); paragraph = []; };
    const flushList = () => { if (list.length) out.push("<ul>" + list.map((li) => "<li>" + li + "</li>").join("") + "</ul>"); list = []; };

    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      const text = (s) => inline(escapeHtml(substitute(s, variables, missing)));
      if (line === "") { flushParagraph(); flushList(); return; }
      if (line.startsWith("## ")) { flushParagraph(); flushList(); out.push("<h2>" + text(line.slice(3)) + "</h2>"); return; }
      if (line.startsWith("# ")) { flushParagraph(); flushList(); out.push("<h1>" + text(line.slice(2)) + "</h1>"); return; }
      if (line.startsWith("- ")) { flushParagraph(); list.push(text(line.slice(2))); return; }
      flushList();
      paragraph.push(text(line));
    });
    flushParagraph();
    flushList();
    return { html: out.join("\n"), missing: Array.from(missing) };
  }

  /** Check that every screen named in the session exists in the file. */
  function checkReferences(config, parsed) {
    const errors = [];
    const need = (ids, where) => ids.forEach((id) => {
      if (!parsed.screens[id]) errors.push(`${where} : l'écran de consignes « ${id} » n'existe pas dans le fichier de consignes.`);
    });
    need(config.start_instructions, "start_instructions");
    need(config.end_instructions, "end_instructions");
    config.phases.forEach((p, i) => need(p.instructions, `phase ${i + 1} (« ${p.name} ») › instructions`));
    return errors;
  }

  SB.instructions = { parse, render, checkReferences, DEFAULT_MESSAGES };
})();
