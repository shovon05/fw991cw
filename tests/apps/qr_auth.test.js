"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const UiQRCode = require("../../ui/qrcode.js");

const ROOT = path.resolve(__dirname, "../..");

function bootAtUrl(url = "http://localhost/") {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const dom = new JSDOM(html, {
    url,
    runScripts: "outside-only",
  });
  const win = dom.window;
  win.HTMLCanvasElement.prototype.getContext = () => null;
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

test("QR Code encoder generates valid matrix & crisp SVG with finder patterns", () => {
  const q = UiQRCode.encodeQRMatrix("https://fw991cw.local/#qr=abc");
  assert.ok(q.version >= 1 && q.version <= 10);
  assert.equal(q.size, q.version * 4 + 17);
  // Top-left finder pattern center (3,3) is dark (1) and separator border (7,0) is light (0)
  assert.equal(q.matrix[3][3], 1);
  assert.equal(q.matrix[7][0], 0);
  assert.equal(q.matrix[0][0], 1);

  const svg = UiQRCode.renderQRSvg("hello-fx991cw", 160);
  assert.ok(svg.startsWith("<svg"));
  assert.ok(svg.includes('width="160"'));
  assert.ok(svg.includes("<rect"));
});

test("L1 & L2: QR drawer generates URL hash that reproduces GRAPH state on fresh boot", (t) => {
  const s1 = bootAtUrl("http://localhost/");
  t.after(s1.close);

  // Set RAD mode, expression, and Graph plots
  s1.win.handleAction("mode"); // DEG -> RAD
  s1.win.graphCtrl.sendFunctions(["cos(x)", "x^2-1"], true);
  s1.win.graphCtrl.graphState.window.xmin = -6;
  s1.win.graphCtrl.graphState.window.xmax = 6;
  s1.win.handleAction("home"); // close overlay or open
  s1.doc.querySelector('[data-home-app="GRAPH"]').click();

  // Open QR drawer via top-tool button
  s1.doc.getElementById("qrToggle").click();
  assert.equal(s1.doc.getElementById("qrPanel").classList.contains("open"), true);
  const svgHtml = s1.doc.getElementById("qrSvgWrap").innerHTML;
  const shareUrl = s1.doc.getElementById("qrUrlText").value;
  assert.ok(svgHtml.includes("<svg"));
  assert.ok(shareUrl.includes("#qr="));

  // Boot a second fresh browser instance at the shared QR URL
  const s2 = bootAtUrl(shareUrl);
  t.after(s2.close);

  assert.equal(s2.win.state.app, "GRAPH");
  assert.equal(s2.win.state.angleMode, "RAD");
  assert.equal(s2.win.graphCtrl.graphState.plots.length, 2);
  assert.equal(s2.win.graphCtrl.graphState.plots[0].expr, "cos(x)");
  assert.equal(s2.win.graphCtrl.graphState.plots[1].expr, "x^2-1");
  assert.equal(s2.win.graphCtrl.graphState.window.xmin, -6);
  assert.equal(s2.win.graphCtrl.graphState.window.xmax, 6);
  assert.equal(s2.doc.getElementById("graphPanel").classList.contains("open"), true);
});

test("L3: Authenticity Verification Simulator renders labeled screen and QR", (t) => {
  const { doc, close } = bootAtUrl("http://localhost/");
  t.after(close);

  doc.getElementById("ind-app").click();
  doc.querySelector('[data-home-app="AUTH"]').click();

  const lcdText = doc.getElementById("lcdOverlay").textContent;
  assert.ok(lcdText.includes("Educational Simulator"));
  assert.ok(lcdText.includes("Not a CASIO Genuine Check"));
  assert.ok(doc.getElementById("lcdOverlay").innerHTML.includes("<svg"));
});

test("M8: End-to-end walkthrough of all 15 HOME apps in running UI", (t) => {
  const { win, doc, close } = bootAtUrl("http://localhost/");
  t.after(close);

  const expectedApps = [
    "CALC", "CMPLX", "BASE-N", "EQN", "TABLE", "STAT",
    "MATRIX", "VECTOR", "INEQ", "RATIO", "SHEET", "MATHBOX",
    "GRAPH", "SETTINGS", "AUTH",
  ];

  for (const id of expectedApps) {
    doc.getElementById("ind-app").click(); // Open HOME
    const btn = doc.querySelector(`[data-home-app="${id}"]`);
    assert.ok(btn, `HOME button missing for ${id}`);
    btn.click();
    assert.equal(win.state.app, id);
    assert.equal(doc.getElementById("ind-app").textContent, id);
    // Ensure screen renders without throwing and displays expected content
    if (id === "CALC" || id === "CMPLX") {
      assert.equal(doc.getElementById("lcdOverlay").hidden, true);
    } else {
      assert.equal(doc.getElementById("lcdOverlay").hidden, false);
      assert.ok(doc.getElementById("lcdOverlay").textContent.trim().length > 0);
    }
  }
});
