"use strict";
const { test, assert } = require("./harness.js");
const SB = globalThis.SB;
const fs = require("fs");
const path = require("path");

test("instructions: screens, titles, bold, lists, variables, comments", () => {
  const text = [
    "// a comment",
    "[messages]",
    "continue = Continuer",
    "[ecran: intro]",
    "# Bonjour",
    "Vous avez **{points_total} points**.",
    "",
    "- un",
    "- deux",
    "[screen: other]",
    "{unknown} <b>",
  ].join("\n");
  const parsed = SB.instructions.parse(text);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.messages.continue, "Continuer");
  assert.equal(parsed.messages.collect, "Collect", "default message kept");
  const intro = SB.instructions.render(parsed.screens.intro, { points_total: 12 });
  assert.equal(intro.html, "<h1>Bonjour</h1>\n<p>Vous avez <strong>12 points</strong>.</p>\n<ul><li>un</li><li>deux</li></ul>");
  const other = SB.instructions.render(parsed.screens.other, {});
  assert.deepEqual(other.missing, ["unknown"]);
  assert.ok(other.html.includes("&lt;b&gt;"), "HTML is escaped");
});

test("instructions: mistakes are reported with their line", () => {
  const parsed = SB.instructions.parse("texte orphelin\n[ecran: a]\n[ecran: a]\n[ecrann: b]");
  assert.equal(parsed.errors.length, 3);
  assert.ok(parsed.errors[0].startsWith("ligne 1"));
});

test("instructions: the FR and EN files define the same screens and messages", () => {
  const read = (f) => SB.instructions.parse(fs.readFileSync(path.join(__dirname, "..", "instructions", f), "utf8"));
  const fr = read("instructions_fr.txt"), en = read("instructions_en.txt");
  assert.deepEqual(fr.errors, []);
  assert.deepEqual(en.errors, []);
  assert.deepEqual(Object.keys(fr.screens).sort(), Object.keys(en.screens).sort());
  assert.deepEqual(Object.keys(fr.messages).sort(), Object.keys(en.messages).sort());
});

test("instructions: screens named in the example sessions exist", () => {
  const fr = SB.instructions.parse(fs.readFileSync(path.join(__dirname, "..", "instructions", "instructions_fr.txt"), "utf8"));
  ["demo_vi.json", "test_rapide.json"].forEach((f) => {
    const { config } = SB.sessionConfig.parse(fs.readFileSync(path.join(__dirname, "..", "sessions", f), "utf8"), f);
    assert.deepEqual(SB.instructions.checkReferences(config, fr), [], f);
  });
});

test("prolific: parameters are read and the completion URL depends on the status", () => {
  const SB = globalThis.SB;
  const p = SB.prolific.read("?PROLIFIC_PID=abc&STUDY_ID=s&SESSION_ID=x");
  assert.deepEqual(p, { prolific_pid: "abc", study_id: "s", prolific_session_id: "x" });
  assert.equal(SB.prolific.read("?participant=P1"), null);
  const config = { prolific: { completion_code: "C1", stopped_code: "C2" } };
  assert.equal(SB.prolific.completionUrl(config, "complete"), "https://app.prolific.com/submissions/complete?cc=C1");
  assert.equal(SB.prolific.completionUrl(config, "stopped_by_check"), "https://app.prolific.com/submissions/complete?cc=C2");
});
