const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const AppEquation = require("../../apps/equation.js");
const AppTable = require("../../apps/table.js");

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
  const overlay = () => doc.getElementById("lcdOverlay").textContent.trim();
  return { win, doc, click, key, overlay, close: () => dom.window.close() };
}

test("Phase 5 Equation: 2x2, 3x3, 4x4 linear systems and exact rational roots", () => {
  // Exact rational 2x2: 3x + y = 1, x - y = 1 -> x = 1/2, y = -1/2
  const r2 = AppEquation.solveLinear([[3, 1, 1], [1, -1, 1]], { fractionMode: "MIXED" });
  assert.deepEqual(r2, ["x = 1/2", "y = -1/2"]);

  // 4x4 linear system: x=1, y=2, z=3, t=4
  const r4 = AppEquation.solveLinear([
    [1, 1, 1, 1, 10],
    [1, -1, 1, -1, -2],
    [2, 1, -1, 1, 5],
    [1, 2, -1, -2, -6],
  ]);
  assert.deepEqual(r4, ["x = 1", "y = 2", "z = 3", "t = 4"]);

  // Exact quadratic surd roots: x^2 - 2 = 0 -> √2, -√2
  const qExact = AppEquation.solveQuadratic(1, 0, -2);
  assert.equal(qExact[0], "x₁ = √2");
  assert.equal(qExact[1], "x₂ = -√2");

  // Complex quadratic roots: x^2 + 2x + 5 = 0 -> -1+2i, -1-2i
  const qComp = AppEquation.solveQuadratic(1, 2, 5);
  assert.equal(qComp[0], "x₁ = -1+2i");
  assert.equal(qComp[1], "x₂ = -1−2i");

  // Degree 3 with complex roots: x^3 - 1 = 0 -> 1, -0.5+0.866...i, -0.5-0.866...i
  const deg3 = AppEquation.solveCubic(1, 0, 0, -1);
  assert.equal(deg3[0], "x₁ = 1");
  assert.ok(deg3[1].includes("i") && deg3[2].includes("i"));

  // Degree 4: (x^2 - 1)(x^2 - 4) = 0 -> 2, 1, -1, -2
  const deg4 = AppEquation.solveQuartic(1, 0, -5, 0, 4);
  assert.equal(deg4.length, 4);
  const vals = deg4.map((s) => Number(s.split("=")[1].trim())).sort((a, b) => a - b);
  assert.deepEqual(vals, [-2, -1, 1, 2]);
});

test("Phase 5 Equation & Table UI: 4x4, deg 4, Solver tab, Table f/g link and CSV export", (t) => {
  const { win, doc, click, key, overlay, close } = bootApp();
  t.after(close);

  click("home"); key("4"); // EQN
  // Degree 4 tab
  doc.querySelector('[data-eqn-type="quartic"]').click();
  assert.ok(overlay().includes("x₁ = 2"));
  assert.ok(overlay().includes("x₄ = -2"));

  // 4x4 tab
  doc.querySelector('[data-eqn-type="lin4"]').click();
  assert.ok(overlay().includes("x = 1"));
  assert.ok(overlay().includes("t = 4"));

  // Solver tab inside EQN
  doc.querySelector('[data-eqn-type="solver"]').click();
  win.state.solveState.expr = "3*x-12=0";
  key("Enter");
  assert.ok(overlay().includes("x = 4"));

  // TABLE: f/g link + CSV export
  click("home"); key("5"); // TABLE
  win.state.functions.f = "2*x";
  win.state.functions.g = "x+1";
  doc.querySelector("[data-tbl-link]").click();
  assert.equal(win.state.table.fExpr, "2*x");
  assert.equal(win.state.table.gExpr, "x+1");
  assert.ok(overlay().includes("-4")); // 2*(-2)

  doc.querySelector("[data-tbl-export]").click();
  assert.ok(win.state.lastTableCSV.startsWith("x,f(x),g(x)"));
  assert.ok(win.state.lastTableCSV.includes("-2,-4,-1"));
  assert.equal(AppTable.exportTableCSV(win.state.table), win.state.lastTableCSV);
});
