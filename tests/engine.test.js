/**
 * Headless functional test suite for the fx-991CW web clone.
 * Loads the real index.html + script.js into a jsdom document and drives it
 * through both actual button clicks and real KeyboardEvent dispatches.
 *
 * Run with:  npm install && npm test
 */
const { JSDOM } = require("jsdom");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

function boot() {
  const dom = new JSDOM(html, { runScripts: "outside-only", url: "http://localhost/" });
  const scriptSrcs = [...html.matchAll(/<script\s+src="([^"]+)"\s*><\/script>/g)].map((m) => m[1]);
  for (const src of scriptSrcs) {
    const code = fs.readFileSync(path.join(ROOT, src), "utf8");
    dom.window.eval(code);
  }
  return { win: dom.window, doc: dom.window.document };
}

const { win, doc } = boot();

function clickAction(action, digit) {
  const btn = [...doc.querySelectorAll(".key")].find(
    (b) => b.dataset.action === action && (digit === undefined || b.dataset.digit === digit)
  );
  if (!btn) throw new Error("No button found for action: " + action);
  btn.click();
  return btn;
}

function type(str) {
  for (const ch of str) {
    if (ch === ".") clickAction("dot");
    else if (ch === "-") clickAction("sub");
    else clickAction("digit", ch);
  }
}

function pressKey(key, opts = {}) {
  const ev = new win.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts });
  doc.dispatchEvent(ev);
}

function typeExprViaKeyboard(str) {
  for (const ch of str) pressKey(ch);
}

function result() { return doc.getElementById("resultDisplay").textContent.trim(); }
function exprText() { return doc.getElementById("exprDisplay").textContent.trim(); }
function overlayText() { return doc.getElementById("lcdOverlay").textContent.trim(); }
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

/* ---- 1. Arithmetic & Precedence ---- */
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

reset(); clickAction("dot"); clickAction("equals");
expectResult("lone dot raises Syntax ERROR (not Math ERROR)", "Syntax ERROR");

/* ---- 2. Powers, Roots, Factorial & Constants ---- */
reset(); clickAction("sqrt"); type("81"); clickAction("equals");
expectResult("√81 = 9", "9");

reset(); type("3"); clickAction("shift"); clickAction("pow"); type("8"); clickAction("equals");
expectResult("3ˣ√8 = 2", "2");

reset(); type("3"); clickAction("shift"); clickAction("pow"); clickAction("sub"); type("8"); clickAction("equals");
expectResult("3ˣ√(-8) = -2", "-2");

reset(); type("4"); clickAction("recip"); clickAction("equals");
expectResult("4⁻¹ = 0.25", "0.25");

reset(); type("5"); clickAction("fact"); clickAction("equals");
expectResult("5! = 120", "120");

reset(); clickAction("tenpow"); type("3"); clickAction("equals");
expectResult("×10ˣ at start produces 1×10^3 = 1000", "1000");

reset(); clickAction("const-pi"); clickAction("equals");
check("π ≈ 3.14159...", () => {
  if (!result().startsWith("3.14159")) throw new Error("got " + result());
});

/* ---- 3. Trig, Angle Modes, SHIFT & HYP ---- */
reset(); clickAction("sin"); type("30"); clickAction("equals");
expectResult("sin(30°) = 0.5", "0.5");

reset(); clickAction("sin"); type("180"); clickAction("equals");
expectResult("sin(180°) cleans FP noise to 0", "0");

reset(); clickAction("cos"); type("90"); clickAction("equals");
expectResult("cos(90°) cleans FP noise to 0", "0");

reset(); clickAction("shift"); clickAction("sin"); type("0.5"); clickAction("equals");
expectResult("SHIFT+sin = sin⁻¹(0.5) = 30", "30");

reset(); clickAction("hyp"); clickAction("sin"); type("0"); clickAction("equals");
expectResult("HYP+sin = sinh(0) = 0", "0");

// Cycle DEG -> RAD -> GRAD -> DEG
clickAction("mode");
reset(); clickAction("sin"); clickAction("const-pi"); clickAction("div"); type("2"); clickAction("equals");
expectResult("RAD mode: sin(π/2) = 1", "1");

clickAction("mode");
reset(); clickAction("sin"); type("100"); clickAction("equals");
expectResult("GRAD mode: sin(100) = 1", "1");
clickAction("mode"); // back to DEG

/* ---- 4. Memory, Percentage, Variables & ALPHA ---- */
reset(); type("5"); clickAction("equals"); clickAction("mplus");
reset(); clickAction("mrecall"); clickAction("add"); type("1"); clickAction("equals");
expectResult("M+ stores 5, MR + 1 = 6", "6");

reset(); type("100"); clickAction("add"); type("10"); clickAction("percent"); clickAction("equals");
expectResult("100 + 10% = 100.1", "100.1");

reset(); clickAction("alpha"); clickAction("recip"); clickAction("equals"); // variable A (default 0)
expectResult("ALPHA inserts variable A", "0");

/* ---- 5. Format Cycling (S⇔D, Exact Surds, ENG, DMS) ---- */
reset(); type("1"); clickAction("div"); type("4"); clickAction("equals");
doc.getElementById("ind-sd").click();
check("S⇔D renders 1/4 as a stacked fraction", () => {
  const inner = doc.getElementById("resultDisplay").innerHTML;
  if (!inner.includes("fnum") || !inner.includes("fden")) throw new Error("got " + inner);
});
doc.getElementById("ind-sd").click(); // IMPR
doc.getElementById("ind-sd").click(); // ENG
check("FORMAT ENG renders scientific multiple of 3", () => {
  const inner = doc.getElementById("resultDisplay").innerHTML;
  if (!inner.includes("×10<sup>-3</sup>")) throw new Error("got " + inner);
});
doc.getElementById("ind-sd").click(); // DMS
expectResult("FORMAT DMS renders 0.25 as 0°15'0\"", "0°15'0\"");
doc.getElementById("ind-sd").click(); // back to DEC

reset(); clickAction("cos"); type("45"); clickAction("equals");
doc.getElementById("ind-sd").click(); // FRAC
check("cos(45°) exact symbolic renders √2/2", () => {
  const inner = doc.getElementById("resultDisplay").innerHTML;
  if (!inner.includes("√2")) throw new Error("got " + inner);
});
// Reset formatMode back to DEC
doc.getElementById("ind-sd").click();
doc.getElementById("ind-sd").click();
doc.getElementById("ind-sd").click();
doc.getElementById("ind-sd").click();

/* ---- 6. Calculus, Combinatorics, DMS & Pol/Rec ---- */
check("CalcEngine: integ(x^2, 0, 3) ≈ 9", () => {
  const v = win.eval('CalcEngine.evaluate("integ(x^2, 0, 3)", ctx())');
  if (Math.abs(v - 9) > 1e-8) throw new Error("got " + v);
});

check("CalcEngine: deriv(x^3, 2) ≈ 12", () => {
  const v = win.eval('CalcEngine.evaluate("deriv(x^3, 2)", ctx())');
  if (Math.abs(v - 12) > 1e-6) throw new Error("got " + v);
});

check("CalcEngine: sum(x, 1, 10) = 55", () => {
  const v = win.eval('CalcEngine.evaluate("sum(x, 1, 10)", ctx())');
  if (v !== 55) throw new Error("got " + v);
});

check("CalcEngine: 5 nCr 2 = 10 & nPr(5,2) = 20", () => {
  const c = win.eval('CalcEngine.evaluate("5 nCr 2", ctx())');
  const p = win.eval('CalcEngine.evaluate("nPr(5, 2)", ctx())');
  if (c !== 10 || p !== 20) throw new Error(`got c=${c}, p=${p}`);
});

check("CalcEngine: 17 mod 5 = 2 & gcd(12,18) = 6", () => {
  const m = win.eval('CalcEngine.evaluate("17 mod 5", ctx())');
  const g = win.eval('CalcEngine.evaluate("gcd(12, 18)", ctx())');
  if (m !== 2 || g !== 6) throw new Error(`got m=${m}, g=${g}`);
});

check("CalcEngine: 12°30'0\" = 12.5", () => {
  const d = win.eval('CalcEngine.evaluate("12°30\'0\\"", ctx())');
  if (Math.abs(d - 12.5) > 1e-10) throw new Error("got " + d);
});

/* ---- 7. Smart Editing, Cursor, History ---- */
reset(); clickAction("sin"); type("30");
clickAction("del"); clickAction("del"); clickAction("del"); // removes 0, 3, sin( in 3 presses!
check("DEL removes sin( atomically", () => {
  if (exprText() !== "") throw new Error(`expected empty expr, got "${exprText()}"`);
});

reset(); type("2"); clickAction("add"); type("3"); clickAction("equals");
clickAction("left");
check("◀ after = exits result mode so user can edit expression", () => {
  if (win.eval("state.justEvaluated") !== false) throw new Error("still justEvaluated");
});

/* ---- 8. Multi-App Modes (HOME -> CMPLX / BASE-N / EQN / TABLE / STAT) ---- */
clickAction("home"); pressKey("2"); // Complex
reset();
typeExprViaKeyboard("(3+4i)*(1-2i)");
pressKey("Enter");
expectResult("CMPLX: (3+4i)*(1-2i) = 11−2i", "11−2i");

reset();
typeExprViaKeyboard("e^(i*p)+1");
pressKey("Enter");
expectResult("CMPLX: e^(iπ)+1 = 0", "0");

clickAction("home"); pressKey("3"); // Base-N
reset(); type("255"); pressKey("Enter");
check("BASE-N: 255 DEC converts to FF HEX and 11111111 BIN", () => {
  const txt = overlayText();
  if (!txt.includes("FF") || !txt.includes("11111111")) throw new Error("got " + txt);
});

clickAction("home"); pressKey("4"); // Equation (default quad: x^2 - 3x + 2 = 0)
check("EQN: solves x²-3x+2=0 to x₁=2, x₂=1", () => {
  const txt = overlayText();
  if (!txt.includes("x₁ = 2") || !txt.includes("x₂ = 1")) throw new Error("got " + txt);
});

clickAction("home"); pressKey("5"); // Table (default f(x)=x^2, -2..2)
check("TABLE: builds rows for f(x)=x²", () => {
  const txt = overlayText();
  if (!txt.includes("-2") || !txt.includes("4")) throw new Error("got " + txt);
});

clickAction("home"); pressKey("6"); // Statistics
reset();
type("10"); pressKey("Enter");
type("20"); pressKey("Enter");
type("30"); pressKey("Enter");
check("STAT: 10, 20, 30 gives n=3 and x̄=20", () => {
  const txt = overlayText();
  if (!txt.includes("n=3") || !txt.includes("x̄=20")) throw new Error("got " + txt);
});

/* ---- 9. Physical Keyboard Integration ---- */
clickAction("home"); pressKey("1"); // Back to CALC
reset();
pressKey("s"); // sin(
pressKey("3");
pressKey("0");
pressKey("Enter");
expectResult("Keyboard: s 3 0 Enter -> sin(30) = 0.5", "0.5");

reset();
pressKey("S"); // SHIFT+s -> asin(
pressKey("0"); pressKey("."); pressKey("5");
pressKey("Enter");
expectResult("Keyboard: S 0 . 5 Enter -> sin⁻¹(0.5) = 30", "30");

check("Keyboard press flashes tactile .key-pressed class on button", () => {
  pressKey("7");
  const btn7 = [...doc.querySelectorAll(".key")].find((b) => b.dataset.digit === "7");
  if (!btn7.classList.contains("key-pressed")) throw new Error("btn7 missing key-pressed");
});

reset();
pressKey("ArrowUp"); // recalls previous expression from history
check("ArrowUp recalls expression from history", () => {
  if (!exprText().includes("asin(0.5")) throw new Error("got " + exprText());
});

/* ---- Report ---- */
for (const r of results) {
  console.log(r.ok ? `PASS  ${r.label}` : `FAIL  ${r.label}\n      ${r.error}`);
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} tests passed`);
process.exit(failed ? 1 : 0);
