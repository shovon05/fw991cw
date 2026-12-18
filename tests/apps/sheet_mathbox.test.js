const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const AppSheet = require("../../apps/spreadsheet.js");
const AppMathBox = require("../../apps/mathbox.js");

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
  const key = (k) => {
    doc.dispatchEvent(new win.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
  };
  const typeStr = (s) => { for (const c of s) key(c); };
  const overlay = () => doc.getElementById("lcdOverlay").textContent.trim();
  return { win, doc, click, key, typeStr, overlay, close: () => dom.window.close() };
}

test("Phase 7 Spreadsheet: 5x45 grid, 170-item limit, formulas, circular detection, fill, ranges, f(x)/g(x), copy/paste", () => {
  const sh = AppSheet.createSpreadsheetState();
  const c = { functions: { f: "x^2 + 1", g: "2*x" } };

  // Basic + formula + recursive fill-down (1..5)
  AppSheet.setCell(sh, 0, 0, "1");            // A1 = 1
  AppSheet.setCell(sh, 0, 1, "=A1+1");        // A2 = =A1+1
  AppSheet.fillDown(sh, 0, 1, 3, c);          // A3..A5 -> 3, 4, 5
  assert.equal(sh.values.A1, 1);
  assert.equal(sh.values.A5, 5);

  // Range aggregate functions
  AppSheet.setCell(sh, 1, 0, "=Sum(A1:A5)");  // B1 = 15
  AppSheet.setCell(sh, 1, 1, "=Mean(A1:A5)"); // B2 = 3
  AppSheet.setCell(sh, 1, 2, "=Min(A1:A5)");  // B3 = 1
  AppSheet.setCell(sh, 1, 3, "=Max(A1:A5)");  // B4 = 5
  // Call stored f(x) & g(x)
  AppSheet.setCell(sh, 1, 4, "=f(A3) + g(A2)"); // f(3)+g(2) = 10 + 4 = 14
  AppSheet.recalculate(sh, c);
  assert.equal(sh.values.B1, 15);
  assert.equal(sh.values.B2, 3);
  assert.equal(sh.values.B3, 1);
  assert.equal(sh.values.B4, 5);
  assert.equal(sh.values.B5, 14);

  // Fill-right with absolute ref $A$1
  AppSheet.setCell(sh, 0, 5, "=$A$1*10"); // A6 = 10
  AppSheet.fillRight(sh, 0, 5, 2, c);     // B6, C6 = 10
  assert.equal(sh.values.B6, 10);
  assert.equal(sh.values.C6, 10);

  // Copy & Paste shifts relative refs
  sh.activeCol = 0; sh.activeRow = 1; // A2: =A1+1
  AppSheet.copyCell(sh);
  sh.activeCol = 2; sh.activeRow = 1; // C2 -> =C1+1
  AppSheet.setCell(sh, 2, 0, "100");
  AppSheet.pasteCell(sh, c);
  assert.equal(sh.cells.C2, "=C1+1");
  assert.equal(sh.values.C2, 101);

  // Circular reference detection
  AppSheet.setCell(sh, 3, 0, "=E1");
  AppSheet.setCell(sh, 4, 0, "=D1");
  AppSheet.recalculate(sh, c);
  assert.equal(sh.values.D1, "Circular ERROR");

  // 170-item limit enforced on 5x45 grid (225 slots total, max 170 populated)
  const shLimit = AppSheet.createSpreadsheetState();
  let added = 0;
  for (let r = 0; r < AppSheet.NUM_ROWS && added < 170; r++) {
    for (let col = 0; col < AppSheet.NUM_COLS && added < 170; col++) {
      AppSheet.setCell(shLimit, col, r, "1");
      added++;
    }
  }
  assert.equal(AppSheet.countNonEmpty(shLimit.cells), 170);
  assert.throws(() => AppSheet.setCell(shLimit, 4, 44, "1"), /Memory Full/);
});

test("Phase 7 Math Box: deterministic RNG dice/coin simulations and bar chart SVG", () => {
  // Deterministic linear congruential generator
  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const dice = AppMathBox.simulateDice(120, 1, rng);
  assert.equal(dice.trials, 120);
  assert.equal(dice.rows.length, 6);
  const sumCounts = dice.rows.reduce((a, r) => a + r.count, 0);
  assert.equal(sumCounts, 120);

  const coin = AppMathBox.simulateCoin(100, 1, rng);
  assert.equal(coin.rows.length, 2);
  assert.equal(coin.rows[0].count + coin.rows[1].count, 100);

  const svg = AppMathBox.renderBarChartSvg(dice);
  assert.ok(svg.includes("<svg") && svg.includes("<rect"));
});

test("Phase 7 Spreadsheet & Math Box UI end-to-end", (t) => {
  const { win, doc, click, key, typeStr, overlay, close } = bootApp();
  t.after(close);

  // Open Spreadsheet via HOME -> B
  click("home"); key("b");
  assert.equal(win.state.app, "SHEET");

  // Enter A1 = 5, A2 = =A1*2, A3 = =f(A1) (default f(x)=x^2 -> 25)
  typeStr("5"); key("Enter");
  typeStr("=A1*2"); key("Enter");
  typeStr("=f(A1)"); key("Enter");
  assert.equal(win.state.sheet.values.A1, 5);
  assert.equal(win.state.sheet.values.A2, 10);
  assert.equal(win.state.sheet.values.A3, 25);
  assert.ok(overlay().includes("25"));

  // Fill Down & Copy/Paste buttons work in UI
  key("ArrowUp"); // back to A3 (=f(A1))
  doc.querySelector('[data-sh-act="copy"]').click();
  key("ArrowRight"); // B3
  doc.querySelector('[data-sh-act="paste"]').click();
  assert.equal(win.state.sheet.cells.B3, "=f(B1)");

  // Open Math Box via HOME -> C
  click("home"); key("c");
  assert.equal(win.state.app, "MATHBOX");
  doc.querySelector('[data-mb-mode="coin"]').click();
  assert.ok(overlay().includes("Outcome"));
  doc.querySelector("[data-mb-view]").click(); // Chart view
  assert.ok(doc.getElementById("lcdOverlay").innerHTML.includes("<svg"));
});
