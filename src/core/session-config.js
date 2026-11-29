/*
 * session-config.js — reads and checks a session file.
 *
 * The session file (sessions/*.json) is the only thing an experimenter
 * edits. Before anything is shown to a participant, it is checked here:
 * every mistake (missing field, misspelt field, unknown key, unreadable or
 * negative duration...) produces a message in French that names the phase
 * and the field, so that a non-programmer can fix it. All mistakes are
 * reported at once rather than one at a time.
 *
 * The check also fills in default values and converts every duration to
 * milliseconds, so the rest of the code can rely on a complete, clean
 * configuration. The data file stores both the file as written (raw) and
 * this normalised version.
 *
 * The full list of fields is in docs/format-session.md.
 */
(function () {
  "use strict";
  const SB = (globalThis.SB = globalThis.SB || {});

  const KEYS = ["left", "center", "right"];
  const KEY_STATES = ["active", "inactive", "hidden"];
  const INPUTS = ["mouse", "keyboard", "touch"];
  const DESTINATIONS = ["auto", "download", "pavlovia", "http"];

  const DEFAULTS = {
    language: "fr",
    input: ["mouse", "keyboard"],
    keyboard: { left: "ArrowLeft", center: "ArrowUp", right: "ArrowRight", collect: " " },
    inactive_keys: "greyed",
    show_points: true,
    response_consequence: { feedback: 100, refractory_period: 0, cost: 0 },
    reinforcer: { points: 10, collect_window: 3000, pause_during_collect: true, require_collect: true },
    ask_participant_id: true,
    fullscreen: false,
    max_hidden_duration: 120000,
  };

  function isObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }

  /**
   * A "checker" reads fields of one object of the session file, reports
   * mistakes with a readable location, and remembers which fields it read so
   * that leftover (unknown, often misspelt) fields can be reported.
   */
  function createChecker(errors, location) {
    const seen = new WeakMap();
    function mark(obj, field) {
      if (!seen.has(obj)) seen.set(obj, new Set());
      seen.get(obj).add(field);
    }
    function where(field) {
      return location ? location + " › " + field : field;
    }
    function fail(field, message) {
      errors.push(where(field) + " : " + message);
    }

    const check = {
      at(sublocation) {
        return createChecker(errors, location ? location + " › " + sublocation : sublocation);
      },
      fail,
      mark,
      duration(obj, field, opts = {}) {
        mark(obj, field);
        if (obj[field] === undefined || obj[field] === null) {
          if (opts.required) fail(field, "champ obligatoire manquant (une durée, par ex. \"30 s\").");
          else if (opts.default !== undefined) obj[field] = opts.default;
          return;
        }
        const ms = SB.time.parseDuration(obj[field]);
        if (ms === null) {
          fail(field, `durée illisible « ${obj[field]} ». Exemples valides : 30000 (en ms), "30 s", "2 min", "500 ms".`);
        } else if (ms < 0 || (opts.positive && ms === 0)) {
          fail(field, `la durée doit être ${opts.positive ? "strictement positive" : "positive ou nulle"} (lu : « ${obj[field]} »).`);
        } else {
          obj[field] = ms;
        }
      },
      integer(obj, field, opts = {}) {
        mark(obj, field);
        if (obj[field] === undefined || obj[field] === null) {
          if (opts.required) fail(field, "champ obligatoire manquant (un nombre entier).");
          else if (opts.default !== undefined) obj[field] = opts.default;
          return;
        }
        const v = obj[field];
        if (!Number.isInteger(v)) fail(field, `un nombre entier est attendu (lu : « ${v} »).`);
        else if (!opts.allowNegative && v < 0) fail(field, `le nombre doit être positif (lu : ${v}).`);
        else if (opts.min !== undefined && v < opts.min) fail(field, `le nombre doit valoir au moins ${opts.min} (lu : ${v}).`);
      },
      boolean(obj, field, defaultValue) {
        mark(obj, field);
        if (obj[field] === undefined) obj[field] = defaultValue;
        else if (typeof obj[field] !== "boolean") fail(field, `true ou false est attendu (lu : « ${obj[field]} »).`);
      },
      string(obj, field, opts = {}) {
        mark(obj, field);
        if (obj[field] === undefined || obj[field] === null) {
          if (opts.required) fail(field, "champ obligatoire manquant (un texte).");
          else if (opts.default !== undefined) obj[field] = opts.default;
          return;
        }
        if (typeof obj[field] !== "string") fail(field, `un texte entre guillemets est attendu (lu : « ${obj[field]} »).`);
      },
      oneOf(obj, field, allowed, defaultValue) {
        mark(obj, field);
        if (obj[field] === undefined) {
          if (defaultValue !== undefined) obj[field] = defaultValue;
          else fail(field, `champ obligatoire manquant. Valeurs possibles : ${allowed.join(", ")}.`);
          return;
        }
        if (!allowed.includes(obj[field])) {
          fail(field, `valeur inconnue « ${obj[field]} ». Valeurs possibles : ${allowed.join(", ")}.`);
        }
      },
      key(obj, field) {
        check.oneOf(obj, field, KEYS);
      },
      keyList(obj, field) {
        mark(obj, field);
        const v = obj[field];
        if (!Array.isArray(v) || v.length === 0) {
          fail(field, `une liste de clés est attendue, par ex. ["left", "right"]. Clés possibles : ${KEYS.join(", ")}.`);
          return;
        }
        v.forEach((k) => {
          if (!KEYS.includes(k)) fail(field, `clé inconnue « ${k} ». Clés possibles : ${KEYS.join(", ")}.`);
        });
      },
      /** Report the fields of obj that nobody read: usually typos. */
      unknown(obj, ignore = []) {
        const known = seen.get(obj) || new Set();
        Object.keys(obj).forEach((field) => {
          if (!known.has(field) && !ignore.includes(field)) {
            fail(field, "champ inconnu (vérifiez l'orthographe ; la liste des champs est dans docs/format-session.md).");
          }
        });
      },
    };
    return check;
  }

  // Merge default values into an object of the session file, field by field.
  function withDefaults(value, defaults) {
    return Object.assign({}, defaults, isObject(value) ? value : {});
  }

  function checkScreenList(check, obj, field) {
    check.mark(obj, field);
    if (obj[field] === undefined || obj[field] === null) { obj[field] = []; return; }
    if (typeof obj[field] === "string") obj[field] = [obj[field]];
    if (!Array.isArray(obj[field]) || obj[field].some((id) => typeof id !== "string")) {
      check.fail(field, "un identifiant d'écran de consignes (texte) ou une liste d'identifiants est attendu.");
    }
  }

  function checkResponseConsequence(check, rc) {
    check.duration(rc, "feedback", { default: 0 });
    check.duration(rc, "refractory_period", { default: 0 });
    check.integer(rc, "cost", { allowNegative: true, default: 0 });
    check.unknown(rc);
  }

  function checkReinforcer(check, r) {
    check.integer(r, "points", { allowNegative: true, default: 10 });
    check.duration(r, "collect_window", { positive: true, default: 3000 });
    check.boolean(r, "pause_during_collect", true);
    check.boolean(r, "require_collect", true);
    check.unknown(r);
  }

  function checkEnd(check, end, required) {
    if (!isObject(end)) {
      if (required) check.fail("", "un critère de fin est obligatoire, par ex. \"end\": {\"duration\": \"3 min\"}.");
      return;
    }
    check.duration(end, "duration", { positive: true });
    check.integer(end, "reinforcers", { min: 1 });
    check.integer(end, "responses", { min: 1 });
    check.unknown(end);
    if (required && end.duration === undefined && end.reinforcers === undefined && end.responses === undefined) {
      check.fail("", "indiquez au moins un critère de fin : duration, reinforcers ou responses.");
    }
  }

  function checkSchedule(check, spec) {
    if (!isObject(spec)) {
      check.fail("", "champ obligatoire manquant, par ex. \"schedule\": {\"type\": \"VI\", \"mean\": \"30 s\", \"key\": \"left\"}.");
      return;
    }
    check.mark(spec, "type");
    const definition = SB.schedules.get(spec.type);
    if (!definition) {
      check.fail("type", `programme inconnu « ${spec.type} ». Programmes disponibles : ${SB.schedules.list().join(", ")}.`);
      return;
    }
    spec.type = String(spec.type).toUpperCase();
    definition.validate(spec, check);
    check.unknown(spec);
  }

  function checkPhase(check, phase, index, session) {
    check.string(phase, "name", { default: "phase_" + (index + 1) });
    checkScreenList(check, phase, "instructions");
    checkSchedule(check.at("schedule"), phase.schedule);
    check.mark(phase, "schedule");
    check.mark(phase, "response_consequence");
    check.mark(phase, "reinforcer");
    check.mark(phase, "end");
    check.mark(phase, "keys");
    check.boolean(phase, "show_points", session.show_points);

    // Phase values override session values, field by field.
    phase.response_consequence = withDefaults(phase.response_consequence, session.response_consequence);
    checkResponseConsequence(check.at("response_consequence"), phase.response_consequence);
    phase.reinforcer = withDefaults(phase.reinforcer, session.reinforcer);
    checkReinforcer(check.at("reinforcer"), phase.reinforcer);
    checkEnd(check.at("end"), phase.end, true);

    // Keys: by default, the keys of the schedule are active and the other
    // keys stay visible but inactive (greyed), so that the participant
    // always sees the three keys. "keys" can hide a key ("hidden").
    const used = (phase.schedule && (phase.schedule.keys || [phase.schedule.key])) || [];
    const keys = {};
    KEYS.forEach((k) => { keys[k] = used.includes(k) ? "active" : "inactive"; });
    if (phase.keys !== undefined) {
      if (!isObject(phase.keys)) {
        check.fail("keys", "un objet est attendu, par ex. {\"center\": \"inactive\"}.");
      } else {
        const keyCheck = check.at("keys");
        Object.keys(phase.keys).forEach((k) => {
          if (!KEYS.includes(k)) { keyCheck.fail(k, `clé inconnue. Clés possibles : ${KEYS.join(", ")}.`); return; }
          keyCheck.oneOf(phase.keys, k, KEY_STATES);
          if (used.includes(k) && phase.keys[k] !== "active") {
            keyCheck.fail(k, "cette clé est utilisée par le programme de la phase : elle doit rester active.");
          }
          keys[k] = phase.keys[k];
        });
      }
    }
    phase.keys = keys;
    check.mark(phase, "comment"); // free text for the experimenter
    check.unknown(phase);
  }

  /**
   * Check a session file.
   * @param {object} raw  the parsed JSON of the session file
   * @param {string} fileName  name of the file, used in messages and as default session name
   * @returns {{config: object|null, errors: string[]}}
   */
  function validate(raw, fileName) {
    const errors = [];
    if (!isObject(raw)) {
      return { config: null, errors: ["Le fichier de session doit contenir un objet JSON { ... }."] };
    }
    const c = JSON.parse(JSON.stringify(raw)); // work on a copy; raw stays as written
    const check = createChecker(errors, "");

    check.string(c, "session", { default: fileName || "session" });
    check.oneOf(c, "language", ["fr", "en"], DEFAULTS.language);
    check.mark(c, "instructions_file");
    if (typeof c.instructions_file === "string") c.instructions_file = { [c.language]: c.instructions_file };
    if (c.instructions_file !== undefined && !isObject(c.instructions_file)) {
      check.fail("instructions_file", "un chemin de fichier ou un objet {\"fr\": \"...\", \"en\": \"...\"} est attendu.");
    }

    check.mark(c, "input");
    c.input = c.input === undefined ? DEFAULTS.input.slice() : c.input;
    if (!Array.isArray(c.input) || c.input.some((i) => !INPUTS.includes(i))) {
      check.fail("input", `une liste parmi ${INPUTS.join(", ")} est attendue, par ex. ["mouse", "keyboard"].`);
    }
    check.mark(c, "keyboard");
    c.keyboard = withDefaults(c.keyboard, DEFAULTS.keyboard);
    check.oneOf(c, "inactive_keys", ["greyed", "hidden"], DEFAULTS.inactive_keys);
    check.boolean(c, "show_points", DEFAULTS.show_points);
    check.mark(c, "operandum");
    c.operandum = withDefaults(c.operandum, { placement: "alternate", position: 12 });
    const opCheck = check.at("operandum");
    opCheck.oneOf(c.operandum, "placement", ["alternate", "random", "fixed"], "alternate");
    opCheck.integer(c.operandum, "position", { min: 1, default: 12 });
    if (c.operandum.position > 12) opCheck.fail("position", "une position de 1 à 12 (comme sur un cadran) est attendue.");
    opCheck.unknown(c.operandum);
    check.boolean(c, "ask_participant_id", DEFAULTS.ask_participant_id);
    check.boolean(c, "fullscreen", DEFAULTS.fullscreen);
    check.duration(c, "max_hidden_duration", { positive: true, default: DEFAULTS.max_hidden_duration });
    check.integer(c, "seed", {});

    check.mark(c, "response_consequence");
    c.response_consequence = withDefaults(c.response_consequence, DEFAULTS.response_consequence);
    checkResponseConsequence(check.at("response_consequence"), c.response_consequence);
    check.mark(c, "reinforcer");
    c.reinforcer = withDefaults(c.reinforcer, DEFAULTS.reinforcer);
    checkReinforcer(check.at("reinforcer"), c.reinforcer);

    check.mark(c, "end");
    c.end = isObject(c.end) ? c.end : {};
    checkEnd(check.at("end"), c.end, false);

    check.mark(c, "data");
    c.data = withDefaults(c.data, { destination: "auto" });
    const dataCheck = check.at("data");
    dataCheck.oneOf(c.data, "destination", DESTINATIONS, "auto");
    dataCheck.string(c.data, "url");
    if (c.data.destination === "http" && !c.data.url) dataCheck.fail("url", "obligatoire quand destination vaut \"http\".");
    dataCheck.unknown(c.data);

    check.mark(c, "prolific");
    c.prolific = withDefaults(c.prolific, {});
    const prolificCheck = check.at("prolific");
    prolificCheck.string(c.prolific, "completion_code");
    prolificCheck.string(c.prolific, "stopped_code");
    prolificCheck.boolean(c.prolific, "required", false);
    prolificCheck.unknown(c.prolific);

    checkScreenList(check, c, "start_instructions");
    checkScreenList(check, c, "end_instructions");
    check.mark(c, "variables");
    if (c.variables !== undefined && !isObject(c.variables)) check.fail("variables", "un objet {\"nom\": \"valeur\"} est attendu.");
    c.variables = c.variables || {};
    check.mark(c, "comment"); // free text for the experimenter, ignored by the engine

    check.mark(c, "phases");
    if (!Array.isArray(c.phases) || c.phases.length === 0) {
      check.fail("phases", "une liste d'au moins une phase est attendue.");
    } else {
      c.phases.forEach((phase, i) => {
        const label = `phase ${i + 1}` + (phase && phase.name ? ` (« ${phase.name} »)` : "");
        if (!isObject(phase)) { errors.push(label + " : un objet { ... } est attendu."); return; }
        checkPhase(check.at(label), phase, i, c);
      });
    }
    check.unknown(c);
    return { config: errors.length ? null : c, errors };
  }

  /**
   * Parse the text of a session file. JSON errors are translated with the
   * line number, because "Unexpected token" means nothing to most users.
   */
  function parse(text, fileName) {
    try {
      return validate(JSON.parse(text), fileName);
    } catch (error) {
      let where = "";
      const m = String(error.message).match(/position (\d+)/);
      if (m) where = ` (vers la ligne ${text.slice(0, Number(m[1])).split("\n").length})`;
      return {
        config: null,
        errors: [`Le fichier de session n'est pas un JSON valide${where} : vérifiez les virgules, guillemets et accolades. Détail : ${error.message}`],
      };
    }
  }

  SB.sessionConfig = { parse, validate, KEYS };
})();
