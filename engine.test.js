/**
 * Headless functional test suite for the fx-991CW web clone.
 * Loads the real index.html + script.js into a jsdom document and
 * drives it through actual button clicks, the same way a user would.
 *
 * Run with:  npm install && npm test
 */
const { JSDOM } = require("jsdom");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const script = fs.readFileSync(path.join(ROOT, "script.js"), "utf8");

function boot() {
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/" });
  dom.window.eval(script);
  return dom.window.document;
}

const doc = boot();

function clickAction(action, digit) {
  const btn = [...doc.querySelectorAll(".key")].find(
    (b) => b.dataset.action === action && (digit === undefined || b.dataset.digit === digit)
  );
  if (!btn) throw new Error("No button found for action: " + action);
  btn.click();
}
function type(str) {
  for (const ch of str) {
    if (ch === ".") clickAction("dot");
    else clickAction("digit", ch);
  }
}
function result() { return doc.getElementById("resultDisplay").textContent.trim(); }
function reset() { clickAction("ac"); }

const results = [];
function check(label, fn) {
  try { fn(); results.push({ ok: true, label }); }
  catch (e) { results.push({ ok: false, label, error: e.message }); }
}
function expectResult(label, expected) {
  check(label, () => {
    const r = result();
    if (r !== expected) throw new Error(`expected "${expected}", got "${r}"`);
  });
}

/* ---- arithmetic & precedence ---- */
reset(); type("12"); clickAction("add"); type("30"); clickAction("equals");
expectResult("12 + 30 = 42", "42");

clickAction("mul"); type("2"); clickAction("equals");
expectResult("continues with Ans: (prev) × 2 = 84", "84");

reset(); clickAction("sub"); type("3"); clickAction("pow2"); clickAction("equals");
expectResult("-3² respects precedence = -9", "-9");

reset(); type("2"); clickAction("lparen"); type("3"); clickAction("add"); type("4"); clickAction("equals");
expectResult("implicit multiplication 2(3+4) = 14", "14");

reset(); type("5"); clickAction("div"); type("0"); clickAction("equals");
expectResult("division by zero raises Math ERROR", "Math ERROR");

/* ---- functions ---- */
reset(); clickAction("sqrt"); type("81"); clickAction("equals");
expectResult("√81 = 9", "9");

reset(); type("4"); clickAction("recip"); clickAction("equals");
expectResult("4⁻¹ = 0.25", "0.25");

reset(); type("5"); clickAction("fact"); clickAction("equals");
expectResult("5! = 120", "120");

reset(); clickAction("const-pi"); clickAction("equals");
check("π ≈ 3.14159...", () => {
  if (!result().startsWith("3.14159")) throw new Error("got " + result());
});

/* ---- trig, angle modes, SHIFT and HYP modifiers ---- */
reset(); clickAction("sin"); type("30"); clickAction("equals"); // default mode is DEG
expectResult("sin(30°) = 0.5", "0.5");

reset(); clickAction("shift"); clickAction("sin"); type("0.5"); clickAction("equals");
expectResult("SHIFT+sin = sin⁻¹(0.5) = 30", "30");

reset(); clickAction("hyp"); clickAction("sin"); type("0"); clickAction("equals");
expectResult("HYP+sin = sinh(0) = 0", "0");

/* ---- memory ---- */
reset(); type("5"); clickAction("equals"); clickAction("mplus");
reset(); clickAction("mrecall"); clickAction("add"); type("1"); clickAction("equals");
expectResult("M+ stores 5, MR + 1 = 6", "6");

/* ---- percentage & fraction display ---- */
reset(); type("100"); clickAction("add"); type("10"); clickAction("percent"); clickAction("equals");
expectResult("100 + 10% = 100.1", "100.1");

reset(); type("1"); clickAction("div"); type("4"); clickAction("equals");
doc.getElementById("ind-sd").click();
check("S⇔D renders 1/4 as a stacked fraction", () => {
  const inner = doc.getElementById("resultDisplay").innerHTML;
  if (!inner.includes("fnum") || !inner.includes("fden")) throw new Error("got " + inner);
});

/* ---- report ---- */
for (const r of results) {
  console.log(r.ok ? `PASS  ${r.label}` : `FAIL  ${r.label}\n      ${r.error}`);
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} tests passed`);
process.exit(failed ? 1 : 0);
