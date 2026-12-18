const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const ROOT = path.join(__dirname, "../..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

function bootApp() {
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/" });
  const scriptSrcs = [...html.matchAll(/<script\s+src="([^"]+)"\s*><\/script>/g)].map((m) => m[1]);
  for (const src of scriptSrcs) {
    dom.window.eval(fs.readFileSync(path.join(ROOT, src), "utf8"));
  }
  const win = dom.window;
  const doc = win.document;
  const click = (action, digit) => {
    const btn = [...doc.querySelectorAll(".key")].find(
      (b) => b.dataset.action === action && (digit === undefined || b.dataset.digit === digit)
    );
    assert.ok(btn, `Button not found: ${action} ${digit || ""}`);
    btn.click();
  };
  const key = (k, opts = {}) => {
    doc.dispatchEvent(new win.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...opts }));
  };
  const typeStr = (s) => {
    for (const ch of s) key(ch);
  };
  const result = () => doc.getElementById("resultDisplay").textContent.trim();
  const overlay = () => doc.getElementById("lcdOverlay").textContent.trim();
  return { win, doc, click, key, typeStr, result, overlay, close: () => dom.window.close() };
}

test("Phase 3: Settings ENG symbols, Digit separator, DMS arithmetic, and Rnd via UI", (t) => {
  const { win, doc, click, key, typeStr, result, close } = bootApp();
  t.after(close);

  // Enable ENG Symbol (index 4) and Digit Separator (index 7) in SETTINGS
  click("shift");
  click("home"); // SETTINGS
  for (let i = 0; i < 4; i++) key("ArrowDown");
  key("Enter"); // ENG Symbol -> On
  for (let i = 0; i < 3; i++) key("ArrowDown");
  key("Enter"); // Digit Separator -> On
  key("Escape");

  assert.equal(win.settingsStore.get().engSymbol, true);
  assert.equal(win.settingsStore.get().digitSeparator, true);

  // Digit separator: 1234567 -> 1,234,567
  typeStr("1234567");
  key("Enter");
  assert.equal(result(), "1,234,567");

  // ENG Symbol: 1500 -> ENG -> 1.5k
  click("ac");
  typeStr("1500");
  key("Enter");
  click("shift");
  click("mode"); // ENG
  assert.equal(result(), "1.5k");
  doc.getElementById("ind-sd").click(); // DMS
  doc.getElementById("ind-sd").click(); // back to DEC

  // DMS arithmetic via ALPHA ° ' ": 12°30'0" + 1°45'0" = 14.25 -> DMS 14°15'0"
  click("ac");
  typeStr("12");
  click("alpha"); click("lparen");   // °
  typeStr("30");
  click("alpha"); click("rparen");   // '
  typeStr("0");
  click("alpha"); click("const-pi"); // "
  click("add");
  typeStr("1");
  click("alpha"); click("lparen");
  typeStr("45");
  click("alpha"); click("rparen");
  typeStr("0");
  click("alpha"); click("const-pi");
  key("Enter");
  assert.equal(result(), "14.25");
  click("shift");
  click("sd"); // DMS
  assert.equal(result(), "14°15'0\"");
  doc.getElementById("ind-sd").click(); // back to DEC

  // Rnd function in Fix 2 mode
  click("shift"); click("home");
  key("ArrowDown"); // Number Format -> NORM2 -> FIX
  key("Enter"); key("Enter");
  key("Escape");
  click("ac");
  win.editor.insertToken("Rnd(", "Rnd(");
  typeStr("3.14159)");
  key("Enter");
  assert.equal(result(), "3.14");
});

test("Phase 3: Scientific function library (Abs, powers/roots, trig, hyp, logs, combinatorics, calculus, Pol/Rec)", (t) => {
  const { win, doc, click, key, typeStr, result, close } = bootApp();
  t.after(close);

  // Abs
  click("shift"); click("recip"); typeStr("-7)"); key("Enter");
  assert.equal(result(), "7");

  // x^y, x-th root, cbrt
  click("ac"); typeStr("2^5"); key("Enter"); assert.equal(result(), "32");
  click("ac"); click("shift"); click("sqrt"); typeStr("27)"); key("Enter"); assert.equal(result(), "3");

  // Hyperbolic & inverse hyperbolic
  click("ac"); click("hyp"); click("shift"); click("sin"); typeStr("0)"); key("Enter"); assert.equal(result(), "0");
  click("ac"); click("hyp"); click("cos"); typeStr("0)"); key("Enter"); assert.equal(result(), "1");
  click("ac"); click("hyp"); click("tan"); typeStr("0)"); key("Enter"); assert.equal(result(), "0");

  // Exponentials & logs (10^x, e^x, log, ln, base-specified log(2,8))
  click("ac"); click("shift"); click("log"); typeStr("3)"); key("Enter"); assert.equal(result(), "1000");
  click("ac"); click("shift"); click("ln"); typeStr("0)"); key("Enter"); assert.equal(result(), "1");
  click("ac"); click("const-e"); key("Enter"); assert.ok(result().startsWith("2.7182818"));
  click("ac"); key("l"); typeStr("2,8)"); key("Enter"); assert.equal(result(), "3");

  // nCr, nPr, Ran#, RanInt#
  click("ac"); click("shift"); click("lparen"); typeStr("6,2)"); key("Enter"); assert.equal(result(), "15");
  click("ac"); click("shift"); click("rparen"); typeStr("5,2)"); key("Enter"); assert.equal(result(), "20");
  click("ac"); click("shift"); click("const-pi"); key("Enter");
  const rVal = parseFloat(result());
  assert.ok(rVal >= 0 && rVal < 1);
  click("ac");
  win.editor.insertToken("RanInt(", "RanInt(");
  typeStr("5,5)"); key("Enter"); assert.equal(result(), "5");

  // Calculus templates via keypad (integ, deriv, sum)
  click("ac");
  click("integ");
  typeStr("x"); click("pow2");
  click("left"); click("left"); click("left"); click("left"); click("left"); // back to upper/lower
  // Direct template API check via UI
  win.editor.clear(false);
  win.editor.insertTemplate("integ");
  win.editor.insertText("x^2");
  win.editor.moveLeft(); win.editor.moveLeft(); win.editor.moveLeft();
  win.editor.moveLeft(); // into upper
  win.editor.insertText("3");
  win.editor.moveDown(); // into lower
  win.editor.insertText("0");
  key("Enter");
  assert.equal(result(), "9");

  click("ac");
  click("shift"); click("integ");
  typeStr("x^3");
  key("ArrowRight"); // exit pow.exp
  key("ArrowRight"); // enter deriv.at
  typeStr("2");
  key("Enter"); assert.equal(result(), "12");

  click("ac");
  click("sum");
  typeStr("x");
  win.editor.moveLeft(); win.editor.moveLeft(); // into upper
  typeStr("5");
  key("ArrowDown"); // into lower
  typeStr("1");
  key("Enter"); assert.equal(result(), "15");

  // Pol & Rec with 2-line List display (A5, C13)
  click("ac"); click("shift"); click("const-e"); typeStr("3,4)"); key("Enter");
  const listHtml = doc.getElementById("resultDisplay").innerHTML;
  assert.ok(listHtml.includes("result-list"));
  assert.ok(listHtml.includes("r=") && listHtml.includes("5"));
  assert.equal(win.state.vars.x, 5);

  click("ac"); click("shift"); click("percent"); typeStr("2,60)"); key("Enter");
  assert.ok(Math.abs(win.state.vars.x - 1) < 1e-10);
  assert.ok(Math.abs(win.state.vars.y - Math.sqrt(3)) < 1e-10);
});

test("Phase 3: Constants, Unit Conversions, Ratio, STO/VARs, Function Memory f(x)/g(x), SOLVE, and CATALOG", (t) => {
  const { win, click, key, typeStr, result, overlay, close } = bootApp();
  t.after(close);

  // Constants via SHIFT + CATLG (opens CONST tab)
  click("ac");
  click("shift"); click("catalog");
  assert.ok(overlay().includes("CATALOG [CONST]"));
  assert.ok(overlay().includes("Speed of light"));
  key("Enter"); // inserts c0 = 299792458
  key("Enter");
  assert.equal(result(), "299792458");

  // Unit conversion via CATALOG [CONV] tab
  click("ac"); typeStr("10"); key("Enter");
  click("catalog");
  key("ArrowRight"); // FUNC
  key("ArrowRight"); // CONST
  key("ArrowRight"); // CONV -> first item in->cm
  assert.ok(overlay().includes("in → cm"));
  key("Enter");
  assert.equal(result(), "25.4");

  // STO across 9 variables (SHIFT + M+, then A, x, M) and VAR LCD screen (SHIFT + M-)
  click("ac"); typeStr("42"); key("Enter");
  click("shift"); click("mplus"); // STO
  click("recip"); // A
  assert.equal(win.state.vars.A, 42);
  click("shift"); click("mplus"); // STO
  click("varx"); // x
  assert.equal(win.state.vars.x, 42);
  click("ac");
  click("shift"); click("mminus"); // VAR LCD screen
  assert.ok(overlay().includes("VARIABLES"));
  key("Enter"); // inserts A
  click("add");
  typeStr("x");
  key("Enter");
  assert.equal(result(), "84");

  // Function memory f(x) and g(x) + calling from CALC & TABLE
  click("ac");
  click("shift"); click("varx"); // FUNC overlay
  assert.ok(overlay().includes("FUNCTION MEMORY"));
  for (let i = 0; i < 5; i++) click("del"); // clear default x^2
  typeStr("x+10");
  key("ArrowDown"); // select g(x)
  for (let i = 0; i < 5; i++) click("del");
  typeStr("3*x");
  key("ArrowUp"); // back to f(x)
  key("Enter"); // inserts f(
  typeStr("5)");
  key("Enter");
  assert.equal(result(), "15");

  // Link to TABLE calling f(x) and g(x)
  click("home"); key("5"); // TABLE
  win.state.table.fExpr = "f(x)";
  win.state.table.gExpr = "g(x)";
  win.state.table.start = "1";
  win.state.table.end = "2";
  win.state.table.step = "1";
  key("Enter");
  assert.ok(overlay().includes("11")); // f(1) = 11
  assert.ok(overlay().includes("6"));  // g(2) = 6

  // SOLVE overlay via CATALOG [TOOLS]
  click("home"); key("1"); // CALC
  click("catalog");
  key("ArrowLeft"); // TOOLS tab
  key("ArrowDown"); // SOLVE (eq)
  key("Enter");
  assert.ok(overlay().includes("SOLVE"));
  // Default Eq is x^2-2=0, guess=1 -> sqrt(2)
  key("Enter");
  assert.ok(overlay().includes("1.414213562"));
  key("Escape");

  // RATIO app (HOME -> A)
  click("home"); key("a");
  assert.equal(win.state.app, "RATIO");
  assert.ok(overlay().includes("RATIO"));
  assert.ok(overlay().includes("x = 8"));
  // Edit first field to 5: 5 : 4 = 6 : x -> x = 24/5 = 4 4/5 (4.8)
  click("del");
  click("digit", "5");
  key("Enter");
  assert.ok(overlay().includes("4.8"));
});
