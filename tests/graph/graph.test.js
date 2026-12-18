"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const Sampler = require("../../graph/sampler.js");
const Analyzer = require("../../graph/analyzer.js");

const ROOT = path.resolve(__dirname, "../..");

function bootApp() {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const dom = new JSDOM(html, {
    url: "http://localhost/",
    runScripts: "outside-only",
  });
  const win = dom.window;
  const srcMatches = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map((m) => m[1]);
  for (const rel of srcMatches) {
    win.eval(fs.readFileSync(path.join(ROOT, rel), "utf8"));
  }
  return {
    dom,
    win,
    doc: win.document,
    close: () => dom.window.close(),
  };
}

test("GraphSampler: Cartesian, piecewise, asymptote splitting, and domain gaps", () => {
  // 1/x over [-5, 5] must split into at least 2 disconnected segments around x = 0
  const invFn = Sampler.compileExpression("1/x", { angleMode: "RAD" });
  const segsInv = Sampler.sampleCartesian(invFn, -5, 5, -5, 5);
  assert.ok(segsInv.length >= 2, `Expected >=2 segments for 1/x, got ${segsInv.length}`);
  for (const seg of segsInv) {
    const xs = seg.map((p) => p.x);
    assert.ok(!(Math.min(...xs) < -0.2 && Math.max(...xs) > 0.2), "Segment crossed x=0 asymptote");
  }

  // tan(x) in RAD over [-4, 4] has poles at -pi/2 and pi/2 -> >= 3 segments
  const tanFn = Sampler.compileExpression("tan(x)", { angleMode: "RAD" });
  const segsTan = Sampler.sampleCartesian(tanFn, -4, 4, -5, 5);
  assert.ok(segsTan.length >= 3, `Expected >=3 segments for tan(x), got ${segsTan.length}`);

  // sqrt(x) over [-4, 4] should only have points for x >= 0
  const sqrtFn = Sampler.compileExpression("sqrt(x)", { angleMode: "RAD" });
  const segsSqrt = Sampler.sampleCartesian(sqrtFn, -4, 4, -4, 4);
  assert.equal(segsSqrt.length, 1);
  assert.ok(segsSqrt[0][0].x >= 0);

  // Piecewise function
  const pw = Sampler.compileExpression("{ x < 0: -x; x >= 0: x^2 }", { angleMode: "RAD" });
  assert.equal(pw({ x: -3 }), 3);
  assert.equal(pw({ x: 3 }), 9);
});

test("GraphSampler: parametric, polar, implicit, and inequality", () => {
  const fx = Sampler.compileExpression("2*cos(t)", { angleMode: "RAD" });
  const fy = Sampler.compileExpression("2*sin(t)", { angleMode: "RAD" });
  const pSegs = Sampler.sampleParametric(fx, fy, 0, 2 * Math.PI, 60);
  assert.equal(pSegs.length, 1);
  assert.ok(Math.abs(pSegs[0][0].x - 2) < 1e-6);

  const fr = Sampler.compileExpression("cos(2*x)", { angleMode: "RAD" });
  const polSegs = Sampler.samplePolar(fr, 0, 2 * Math.PI, "RAD", 120);
  assert.equal(polSegs.length, 1);
  assert.ok(polSegs[0].length > 100);

  const circleLines = Sampler.sampleImplicit("x^2 + y^2 = 9", -4, 4, -4, 4, { angleMode: "RAD" }, 32);
  assert.ok(circleLines.length > 20);
  for (const ln of circleLines) {
    const rMid = Math.hypot(0.5 * (ln.x1 + ln.x2), 0.5 * (ln.y1 + ln.y2));
    assert.ok(Math.abs(rMid - 3) < 0.35);
  }

  const ineq = Sampler.compileInequality("y > x^2 - 1", { angleMode: "RAD" });
  assert.equal(ineq.strict, true);
  assert.equal(ineq.boundaryType, "cartesian");
  assert.equal(ineq.test(0, 0), true);
  assert.equal(ineq.test(0, -2), false);
});

test("GraphAnalyzer: roots, extrema, y-int, intersections, value, tangent, integral, autoFitY", () => {
  const fn1 = Sampler.compileExpression("x^2 - 4", { angleMode: "RAD" });
  const fn2 = Sampler.compileExpression("2 - x", { angleMode: "RAD" });

  const roots = Analyzer.findRoots(fn1, -5, 5);
  assert.equal(roots.length, 2);
  assert.ok(Math.abs(roots[0] + 2) < 1e-6);
  assert.ok(Math.abs(roots[1] - 2) < 1e-6);

  const { minima, maxima } = Analyzer.findExtrema(fn1, -5, 5);
  assert.equal(minima.length, 1);
  assert.equal(maxima.length, 0);
  assert.ok(Math.abs(minima[0].x) < 1e-5);
  assert.ok(Math.abs(minima[0].y + 4) < 1e-5);

  const yint = Analyzer.findYIntercept(fn1);
  assert.equal(yint.y, -4);

  const ints = Analyzer.findIntersections(fn1, fn2, -5, 5);
  assert.equal(ints.length, 2); // x^2+x-6=0 -> x=-3, 2
  assert.ok(Math.abs(ints[0].x + 3) < 1e-5);
  assert.ok(Math.abs(ints[1].x - 2) < 1e-5);

  assert.equal(Analyzer.valueAt(fn1, 3).y, 5);
  const tan = Analyzer.tangentAt(fn1, 3);
  assert.ok(Math.abs(tan.slope - 6) < 1e-5);

  const integ = Analyzer.integralBetween(Sampler.compileExpression("x^2", { angleMode: "RAD" }), 0, 3);
  assert.ok(Math.abs(integ - 9) < 1e-6);

  const fit = Analyzer.autoFitY([fn1], -3, 3);
  assert.ok(fit.ymin < -4 && fit.ymax > 5);
});

test("UI Graph Drawer + Canvas Mock + Cross-App Send + Export SVG/PNG", (t) => {
  const { win, doc, close } = bootApp();
  t.after(close);

  // Mock 2D context & toDataURL on #graphCanvas for JSDOM verification
  const canvas = doc.getElementById("graphCanvas");
  const drawnOps = [];
  canvas.getContext = () => ({
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    setLineDash: () => {},
    clearRect: () => drawnOps.push("clear"),
    fillRect: () => drawnOps.push("fillRect"),
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: () => {},
    closePath: () => {},
    stroke: () => drawnOps.push("stroke"),
    fill: () => drawnOps.push("fill"),
  });
  canvas.toDataURL = (mime) => `data:${mime || "image/png"};base64,MOCKPNG`;

  // Open Graph app via click / handleAction
  win.handleAction("graphtoggle");
  assert.equal(doc.getElementById("graphPanel").classList.contains("open"), true);
  assert.ok(drawnOps.includes("stroke"));

  // Cross-app send from TABLE -> Graph
  doc.getElementById("ind-app").click();
  doc.querySelector('[data-home-app="TABLE"]').click();
  win.state.table.fExpr = "x^2-1";
  win.state.table.gExpr = "x+1";
  win.handleAction("mode"); // ensure re-render or direct render via click
  doc.querySelector("[data-tbl-graph]").click();
  assert.equal(win.graphCtrl.graphState.plots.length, 2);
  assert.equal(win.graphCtrl.graphState.plots[0].expr, "x^2-1");
  assert.equal(win.graphCtrl.graphState.plots[1].expr, "x+1");

  // Run intersection & roots analysis via DOM buttons
  doc.querySelector('[data-graph-analyze="roots"]').click();
  assert.ok(doc.getElementById("graphStatus").textContent.includes("-1"));
  assert.ok(Math.abs(Math.abs(win.state.ans) - 1) < 1e-4);

  // Pan/zoom & window inputs
  const prevXmin = win.graphCtrl.graphState.window.xmin;
  doc.getElementById("graphZoomIn").click();
  assert.ok(win.graphCtrl.graphState.window.xmin > prevXmin);
  doc.getElementById("graphReset").click();
  assert.equal(win.graphCtrl.graphState.window.xmin, -10);

  // Trace toggle
  doc.getElementById("graphToggleTrace").click();
  assert.equal(win.graphCtrl.graphState.trace.active, true);
  assert.ok(doc.getElementById("graphStatus").textContent.includes("Trace:"));

  // Stat overlay from STAT -> Graph
  win.state.stat.data = [1, 2, 3, 4];
  win.state.stat.yData = [2, 4, 6, 8];
  doc.getElementById("ind-app").click();
  doc.querySelector('[data-home-app="STAT"]').click();
  doc.querySelector("[data-stat-graph]").click();
  assert.equal(win.graphCtrl.graphState.showStatOverlay, true);

  // SVG & PNG export
  doc.getElementById("graphExportSvg").click();
  doc.getElementById("graphExportPng").click();
  const exports = win.graphCtrl.getLastExports();
  assert.ok(exports.svg.startsWith("<svg"));
  assert.ok(exports.svg.includes("<polyline"));
  assert.ok(exports.svg.includes("<circle"));
  assert.equal(exports.png, "data:image/png;base64,MOCKPNG");
});
