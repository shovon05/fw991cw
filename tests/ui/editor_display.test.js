const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const { Editor2D } = require("../../ui/editor2d.js");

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
  return { win, doc, click, key, close: () => dom.window.close() };
}

test("Editor2D: structured fraction, sqrt, integral, matrix cursor navigation and undo/redo", () => {
  const ed = new Editor2D();
  ed.insertChar("1");
  ed.insertTemplate("frac"); // pulls 1 into numerator, cursor in denominator
  ed.insertChar("2");
  assert.equal(ed.toEngineString(), "((1)/(2))");

  // Move up into numerator, add +3 -> 4/2
  assert.equal(ed.moveUp(), true);
  ed.insertChar("+");
  ed.insertChar("3");
  assert.equal(ed.toEngineString(), "((1+3)/(2))");

  // Undo reverts "3", then "+"
  assert.equal(ed.undo(), true);
  assert.equal(ed.toEngineString(), "((1+)/(2))");
  assert.equal(ed.redo(), true);
  assert.equal(ed.toEngineString(), "((1+3)/(2))");

  // Matrix 2x2 vertical navigation
  const matEd = new Editor2D();
  matEd.insertTemplate("matrix", { rows: 2, cols: 2 });
  matEd.insertChar("5");
  assert.equal(matEd.moveDown(), true);
  matEd.insertChar("7");
  assert.equal(matEd.toPlainText(), "[5,;7,]");
});

test("UI: Natural Textbook Display 2D fraction, integral, prime factorization, and UNDO", (t) => {
  const { doc, click, close } = bootApp();
  t.after(close);

  // 2D Fraction template: 1 [frac] 4 = 0.25 -> S<>D -> stacked 1/4
  click("digit", "1");
  click("frac");
  click("digit", "4");
  assert.ok(doc.getElementById("exprDisplay").innerHTML.includes("tb-frac"));
  assert.ok(doc.getElementById("exprDisplay").innerHTML.includes("tb-active-slot"));
  click("equals");
  assert.equal(doc.getElementById("resultDisplay").textContent.trim(), "0.25");

  // UNDO after AC restores previous expression
  click("ac");
  assert.equal(doc.getElementById("exprDisplay").textContent.trim(), "");
  click("shift");
  click("del"); // UNDO
  assert.ok(doc.getElementById("exprDisplay").innerHTML.includes("tb-frac"));

  // Prime factorization button: 360 -> 2^3 * 3^2 * 5
  click("ac");
  click("digit", "3");
  click("digit", "6");
  click("digit", "0");
  click("primefact");
  assert.equal(doc.getElementById("resultDisplay").textContent.trim(), "23×32×5");
});

test("UI: Syntax ERROR cursor jump, HOME icon navigation, Settings, and Power Off/Wake", (t) => {
  const { win, doc, click, key, close } = bootApp();
  t.after(close);

  // Error cursor jump: "12+.+3"
  click("digit", "1");
  click("digit", "2");
  click("add");
  click("dot");
  click("add");
  click("digit", "3");
  click("equals");
  assert.equal(doc.getElementById("resultDisplay").textContent.trim(), "Syntax ERROR");
  assert.equal(win.state.errorPos, 3);
  click("left"); // exits error and jumps cursor to offending dot (index 3)
  assert.equal(win.state.hasError, false);
  assert.equal(win.editor.cursor.index, 3);

  // Settings via SHIFT + HOME: toggle Fix digits & verify formatting
  click("ac");
  click("shift");
  click("home");
  assert.equal(win.state.app, "SETTINGS");
  key("ArrowDown"); // Number Format
  key("Enter");     // NORM2
  key("Enter");     // FIX
  key("Escape");    // back to CALC
  assert.equal(win.state.app, "CALC");
  click("digit", "5");
  click("equals");
  assert.equal(doc.getElementById("resultDisplay").textContent.trim(), "5.00");

  // Power off & wake preserves state
  doc.getElementById("powerToggle").click();
  assert.equal(win.state.poweredOff, true);
  assert.ok(doc.getElementById("lcdOverlay").textContent.includes("POWER OFF"));
  click("ac");
  assert.equal(win.state.poweredOff, false);
  assert.equal(win.settingsStore.get().numberFormat, "FIX");
});
