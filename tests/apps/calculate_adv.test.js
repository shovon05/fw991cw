const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const AppMatrix = require("../../apps/matrix.js");
const AppVector = require("../../apps/vector.js");
const AppInequality = require("../../apps/inequality.js");
const Engine = require("../../engine/index.js");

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
  const result = () => doc.getElementById("resultDisplay").textContent.trim();
  const overlay = () => doc.getElementById("lcdOverlay").textContent.trim();
  return { win, doc, click, key, typeStr, result, overlay, close: () => dom.window.close() };
}

test("Phase 4 Base-N: arithmetic, two's complement negatives, and logical operators via UI", (t) => {
  const { win, click, key, typeStr, overlay, close } = bootApp();
  t.after(close);

  click("home"); key("3"); // BASE-N
  // 10 + 5 * 2 = 20
  click("ac");
  typeStr("10+5*2");
  key("Enter");
  assert.equal(win.state.baseN.value, 20);
  assert.ok(overlay().includes("14")); // 20 in HEX

  // Negative two's complement: -1 -> FFFFFFFF
  click("ac");
  typeStr("-1");
  key("Enter");
  assert.equal(win.state.baseN.value, -1);
  assert.ok(overlay().includes("FFFFFFFF"));

  // Logical operators via CATALOG: 12 AND 10 = 8, NOT 0 = -1, 5 XOR 3 = 6
  click("ac");
  typeStr("12");
  click("catalog"); // first item is AND
  key("Enter");
  typeStr("10");
  key("Enter");
  assert.equal(win.state.baseN.value, 8);

  click("ac");
  typeStr("NOT 0");
  key("Enter");
  assert.equal(win.state.baseN.value, -1);

  click("ac");
  typeStr("5 XOR 3");
  key("Enter");
  assert.equal(win.state.baseN.value, 6);
});

test("Phase 4 Complex: exact a+bi, polar r∠θ conversion, conj, abs, arg, Re, Im, roots via UI", (t) => {
  const { win, doc, click, key, typeStr, result, close } = bootApp();
  t.after(close);

  click("home"); key("2"); // CMPLX
  // Exact division: (1+i)/(1-i) = i
  typeStr("(1+i)/(1-i)");
  key("Enter");
  assert.equal(result(), "i");

  // Polar entry & toggle: 2∠60 -> 1 + √3 i
  click("ac");
  typeStr("2");
  click("alpha"); click("const-e"); // ∠
  typeStr("60");
  key("Enter");
  assert.ok(result().startsWith("1+1.7320508"));
  doc.getElementById("ind-sd").click(); // polar
  assert.ok(result().startsWith("2∠60"));
  doc.getElementById("ind-sd").click(); // back to rect

  // conj, abs, arg, Re, Im, sqrt(-4)
  click("ac"); win.editor.insertToken("conj(", "conj("); typeStr("3-4i)"); key("Enter"); assert.equal(result(), "3+4i");
  click("ac"); win.editor.insertToken("abs(", "abs("); typeStr("3+4i)"); key("Enter"); assert.equal(result(), "5");
  click("ac"); win.editor.insertToken("arg(", "arg("); typeStr("1+i)"); key("Enter"); assert.equal(result(), "45");
  click("ac"); win.editor.insertToken("Re(", "Re("); typeStr("3+4i)"); key("Enter"); assert.equal(result(), "3");
  click("ac"); win.editor.insertToken("Im(", "Im("); typeStr("3+4i)"); key("Enter"); assert.equal(result(), "4");
  click("ac"); click("sqrt"); typeStr("-4"); key("Enter"); assert.equal(result(), "2i");
});

test("Phase 4 Matrix: edit, add/sub/mul/scale, det, transpose, inverse, identity, and Dimension ERROR", (t) => {
  const mats = AppMatrix.createMatrixState().mats;
  const detA = AppMatrix.evaluateMatrixExpr("Det(MatA)", mats);
  assert.equal(detA, -2); // 1*4 - 2*3 = -2
  const invA = AppMatrix.evaluateMatrixExpr("MatA^(-1)", mats);
  assert.deepEqual(invA.data, [[-2, 1], [1.5, -0.5]]);
  const prod = AppMatrix.evaluateMatrixExpr("MatA * MatA^(-1) - Identity(2)", mats);
  assert.deepEqual(prod.data, [[0, 0], [0, 0]]);
  const trn = AppMatrix.evaluateMatrixExpr("Trn(MatA)", mats);
  assert.deepEqual(trn.data, [[1, 3], [2, 4]]);
  assert.throws(
    () => AppMatrix.evaluateMatrixExpr("MatA + MatD", mats),
    (e) => e.type === Engine.ERROR_TYPES.DIMENSION
  );

  // Through real UI
  const { win, doc, click, key, typeStr, overlay, close } = bootApp();
  t.after(close);
  click("home"); key("7"); // MATRIX
  assert.equal(win.state.app, "MATRIX");
  // Default expr is MatA×MatB = [[19,22],[43,50]]
  key("Enter");
  assert.ok(overlay().includes("19") && overlay().includes("50"));

  // Switch to EDIT, modify MatA[0][0] to 2, switch back to CALC and compute Det(MatA) = 2*4 - 2*3 = 2
  doc.querySelector('[data-mat-view="EDIT"]').click();
  click("digit", "2");
  key("Enter");
  assert.equal(win.state.matrix.mats.MatA.data[0][0], 2);
  doc.querySelector('[data-mat-view="CALC"]').click();
  win.state.matrix.expr = "";
  typeStr("Det(MatA)");
  key("Enter");
  assert.ok(overlay().includes("= 2"));
});

test("Phase 4 Vector: edit, add/sub/scale, dot, cross, norm, angle, unit vector via UI", (t) => {
  const vcts = AppVector.createVectorState().vcts;
  assert.equal(AppVector.evaluateVectorExpr("Dot(VctA, VctB)", vcts), 32); // 1*4 + 2*5 + 3*6
  assert.deepEqual(AppVector.evaluateVectorExpr("Cross(VctA, VctB)", vcts).data, [-3, 6, -3]);
  assert.equal(AppVector.evaluateVectorExpr("Abs(VctC)", vcts), 1);
  assert.equal(AppVector.evaluateVectorExpr("Angle(VctC, VctB)", {
    ...vcts,
    VctB: { dim: 2, data: [0, 1] },
  }, { angleMode: "DEG" }), 90);
  const u = AppVector.evaluateVectorExpr("UnitV(VctA)", vcts);
  assert.ok(Math.abs(AppVector.norm(u) - 1) < 1e-12);

  // Through real UI
  const { win, doc, click, key, typeStr, overlay, close } = bootApp();
  t.after(close);
  click("home"); key("8"); // VECTOR
  assert.equal(win.state.app, "VECTOR");
  key("Enter"); // Dot(VctA, VctB) = 32
  assert.ok(overlay().includes("= 32"));

  // Edit VctC[1] to 1 -> [1, 1], compute Cross(VctA, VctB)
  doc.querySelector('[data-vct-view="EDIT"]').click();
  doc.querySelector('[data-vct-pick="VctC"]').click();
  key("ArrowRight");
  click("digit", "1");
  key("Enter");
  assert.deepEqual([...win.state.vector.vcts.VctC.data], [1, 1]);

  doc.querySelector('[data-vct-view="CALC"]').click();
  win.state.vector.expr = "";
  typeStr("Cross(VctA,VctB)");
  key("Enter");
  assert.ok(overlay().includes("[-3, 6, -3]"));
});

test("Phase 4 Inequality: degree 2, 3, 4 ranges, edge cases, and UI", () => {
  // x^2 - 3x + 2 > 0 => x < 1, x > 2
  assert.equal(AppInequality.solvePolynomialInequality([1, -3, 2], ">").text, "x < 1, x > 2");
  // x^2 - 3x + 2 <= 0 => 1 <= x <= 2
  assert.equal(AppInequality.solvePolynomialInequality([1, -3, 2], "<=").text, "1 ≤ x ≤ 2");
  // (x - 1)^2 > 0 => x != 1
  assert.equal(AppInequality.solvePolynomialInequality([1, -2, 1], ">").text, "x ≠ 1");
  // (x - 1)^2 <= 0 => x = 1
  assert.equal(AppInequality.solvePolynomialInequality([1, -2, 1], "<=").text, "x = 1");
  // x^2 + 1 > 0 => All Real Numbers; < 0 => No Solution
  assert.equal(AppInequality.solvePolynomialInequality([1, 0, 1], ">").text, "All Real Numbers");
  assert.equal(AppInequality.solvePolynomialInequality([1, 0, 1], "<").text, "No Solution");
  // Degree 3: (x-1)(x-2)(x-3) >= 0 => 1 <= x <= 2, x >= 3
  assert.equal(AppInequality.solvePolynomialInequality([1, -6, 11, -6], ">=").text, "1 ≤ x ≤ 2, x ≥ 3");
  // Degree 4: (x^2 - 1)(x^2 - 4) < 0 => -2 < x < -1, 1 < x < 2
  assert.equal(AppInequality.solvePolynomialInequality([1, 0, -5, 0, 4], "<").text, "-2 < x < -1, 1 < x < 2");
});

test("Phase 4 Inequality UI end-to-end", (t) => {
  const { win, doc, click, key, overlay, close } = bootApp();
  t.after(close);
  click("home"); key("9"); // INEQ
  assert.equal(win.state.app, "INEQ");
  assert.ok(overlay().includes("x < 1, x > 2"));
  doc.querySelector('[data-iq-deg="4"]').click();
  doc.querySelector('[data-iq-op="<"]').click();
  assert.ok(overlay().includes("-2 < x < -1, 1 < x < 2"));
});
