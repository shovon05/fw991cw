const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const AppStats = require("../../apps/statistics.js");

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

test("Phase 6 Statistics: weighted 1-var and 2-var summary statistics", () => {
  const s1 = AppStats.stats1Var([10, 20, 30], [1, 2, 1]); // [10, 20, 20, 30]
  assert.equal(s1.n, 4);
  assert.equal(s1.mean, 20);
  assert.equal(s1.med, 20);
  assert.equal(s1.q1, 15);
  assert.equal(s1.q3, 25);
  assert.ok(Math.abs(s1.sigma - Math.sqrt(50)) < 1e-12);

  const s2 = AppStats.stats2Var([1, 2, 3], [2, 4, 6]);
  assert.equal(s2.n, 3);
  assert.equal(s2.meanX, 2);
  assert.equal(s2.meanY, 4);
  assert.equal(s2.sumXY, 28);
});

test("Phase 6 Statistics: all 7 regression models with reference datasets", () => {
  // Linear: y = 1 + 2x
  const lin = AppStats.fitRegression("linear", [1, 2, 3, 4], [3, 5, 7, 9]);
  assert.ok(Math.abs(lin.a - 1) < 1e-12);
  assert.ok(Math.abs(lin.b - 2) < 1e-12);
  assert.ok(Math.abs(lin.r - 1) < 1e-12);
  assert.ok(Math.abs(lin.predictY(5) - 11) < 1e-12);
  assert.ok(Math.abs(lin.predictX(11) - 5) < 1e-12);

  // Quadratic: y = 2 + 3x + x^2
  const xs = [0, 1, 2, 3, 4];
  const quad = AppStats.fitRegression("quadratic", xs, xs.map((x) => 2 + 3 * x + x * x));
  assert.ok(Math.abs(quad.a - 2) < 1e-10);
  assert.ok(Math.abs(quad.b - 3) < 1e-10);
  assert.ok(Math.abs(quad.c - 1) < 1e-10);
  assert.ok(Math.abs(quad.predictY(5) - 42) < 1e-9);

  // Cubic: y = 1 - x + 2x^2 + x^3
  const cub = AppStats.fitRegression("cubic", xs, xs.map((x) => 1 - x + 2 * x * x + x ** 3));
  assert.ok(Math.abs(cub.a - 1) < 1e-9);
  assert.ok(Math.abs(cub.d - 1) < 1e-9);

  // Logarithmic: y = 2 + 3*ln(x)
  const lx = [1, 2, 4, 8];
  const logReg = AppStats.fitRegression("logarithmic", lx, lx.map((x) => 2 + 3 * Math.log(x)));
  assert.ok(Math.abs(logReg.a - 2) < 1e-10);
  assert.ok(Math.abs(logReg.b - 3) < 1e-10);

  // Exponential: y = 2 * e^(0.5x)
  const expReg = AppStats.fitRegression("exponential", [1, 2, 3], [1, 2, 3].map((x) => 2 * Math.exp(0.5 * x)));
  assert.ok(Math.abs(expReg.a - 2) < 1e-10);
  assert.ok(Math.abs(expReg.b - 0.5) < 1e-10);

  // Power: y = 3 * x^2
  const powReg = AppStats.fitRegression("power", [1, 2, 3, 4], [3, 12, 27, 48]);
  assert.ok(Math.abs(powReg.a - 3) < 1e-10);
  assert.ok(Math.abs(powReg.b - 2) < 1e-10);

  // Inverse: y = 5 + 10/x
  const invReg = AppStats.fitRegression("inverse", [1, 2, 5, 10], [15, 10, 7, 6]);
  assert.ok(Math.abs(invReg.a - 5) < 1e-10);
  assert.ok(Math.abs(invReg.b - 10) < 1e-10);
});

test("Phase 6 Statistics: Normal, Binomial, Poisson, Student-t, Chi-square distributions", () => {
  // Standard normal PDF(0) = 1/sqrt(2*pi)
  assert.ok(Math.abs(AppStats.normalPdf(0, 0, 1) - 0.3989422804) < 1e-8);
  // Standard normal CDF(-1, 1) ≈ 0.68268949
  assert.ok(Math.abs(AppStats.normalCdf(-1, 1, 0, 1) - 0.6826894921) < 1e-6);
  // Inverse normal 0.975 -> 1.95996398
  assert.ok(Math.abs(AppStats.invNormal(0.975, 0, 1) - 1.9599639845) < 1e-7);

  // Binomial(n=5, p=0.5): P(X=2) = 10/32 = 0.3125, P(X<=2) = 16/32 = 0.5
  assert.ok(Math.abs(AppStats.binomialPd(2, 5, 0.5) - 0.3125) < 1e-12);
  assert.ok(Math.abs(AppStats.binomialCd(2, 5, 0.5) - 0.5) < 1e-12);

  // Poisson(lambda=2): P(X=0) = e^-2, P(X<=1) = 3*e^-2
  assert.ok(Math.abs(AppStats.poissonPd(0, 2) - Math.exp(-2)) < 1e-12);
  assert.ok(Math.abs(AppStats.poissonCd(1, 2) - 3 * Math.exp(-2)) < 1e-12);

  // Student's t(df=1, t=1) = 0.75 (Cauchy CDF at 1 is 0.5 + atan(1)/pi = 0.75)
  assert.ok(Math.abs(AppStats.studentTCdf(1, 1) - 0.75) < 1e-10);
  // Chi-square(df=2, x=2) = 1 - e^(-1)
  assert.ok(Math.abs(AppStats.chiSquareCdf(2, 2) - (1 - Math.exp(-1))) < 1e-10);
});

test("Phase 6 Statistics UI: 1-Var Freq, 2-Var, Regression, Distribution, and SVG Plots", (t) => {
  const { win, doc, click, key, overlay, close } = bootApp();
  t.after(close);

  click("home"); key("6"); // STAT
  // Enable Freq and enter x=10, Freq=2 and x=20, Freq=2 -> mean=15
  doc.querySelector("[data-stat-freq]").click();
  click("digit", "1"); click("digit", "0"); key("Enter");
  key("ArrowRight"); // Freq col
  click("digit", "2"); key("Enter");
  key("ArrowLeft");  // x col
  click("digit", "2"); click("digit", "0"); key("Enter");
  key("ArrowRight");
  click("digit", "2"); key("Enter");
  assert.ok(overlay().includes("n=4"));
  assert.ok(overlay().includes("x̄=15"));

  // Switch to 2-Var, set paired data, then inspect Regression
  doc.querySelector("[data-stat-freq]").click(); // Freq Off
  doc.querySelector('[data-stat-mode="2VAR"]').click();
  win.state.stat.data = [1, 2, 3, 4];
  win.state.stat.yData = [3, 5, 7, 9];
  doc.querySelector('[data-stat-mode="REG"]').click();
  assert.ok(overlay().includes("a=1") && overlay().includes("b=2") && overlay().includes("r=1"));

  // Distribution tab: normCD(-1, 1, 0, 1)
  doc.querySelector('[data-stat-mode="DIST"]').click();
  win.state.stat.distParams = ["-1", "1", "0", "1"];
  key("Enter");
  assert.ok(overlay().includes("0.682689"));

  // Plot tab: scatter + regression curve + boxplot + histogram
  doc.querySelector('[data-stat-mode="PLOT"]').click();
  assert.ok(doc.getElementById("lcdOverlay").innerHTML.includes("<svg"));
  doc.querySelector('[data-plot-kind="scatter"]').click();
  assert.ok(doc.getElementById("lcdOverlay").innerHTML.includes("<polyline"));
  doc.querySelector('[data-plot-kind="boxplot"]').click();
  assert.ok(doc.getElementById("lcdOverlay").innerHTML.includes("<rect"));
});
