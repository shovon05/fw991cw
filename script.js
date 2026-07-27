/* =========================================================================
   CASIO fx-991CW — Web Clone
   Engine: tokenizer -> recursive-descent parser -> evaluator
   UI:     linear-entry expression editor with cursor, SHIFT/HYP modifiers,
           memory, history, and fraction<->decimal display.
   No external dependencies. Pure vanilla JS.
   ========================================================================= */

/* -------------------------------------------------------------------------
   1. MATH ENGINE
   ------------------------------------------------------------------------- */

const CalcEngine = (() => {
  const FUNCS = [
    "asinh", "acosh", "atanh", "asin", "acos", "atan",
    "sinh", "cosh", "tanh", "sin", "cos", "tan",
    "log", "ln", "sqrt", "cbrt", "abs", "exp",
  ];
  const IDENTS = ["pi", "e", "Ans", "M"];

  function tokenize(src) {
    src = src
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/−/g, "-")
      .replace(/π/g, "pi")
      .replace(/\s+/g, "");
    const tokens = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (/[0-9.]/.test(c)) {
        let j = i;
        while (j < src.length && /[0-9.]/.test(src[j])) j++;
        const raw = src.slice(i, j);
        if ((raw.match(/\./g) || []).length > 1) throw new Error("Syntax ERROR");
        tokens.push({ t: "NUM", v: parseFloat(raw) });
        i = j;
      } else if (/[a-zA-Z]/.test(c)) {
        let j = i;
        while (j < src.length && /[a-zA-Z]/.test(src[j])) j++;
        let word = src.slice(i, j);
        let consumed = 0;
        for (const name of [...FUNCS, ...IDENTS]) {
          if (word.startsWith(name)) {
            tokens.push({ t: FUNCS.includes(name) ? "FUNC" : "IDENT", v: name });
            consumed = name.length;
            break;
          }
        }
        if (!consumed) throw new Error("Syntax ERROR");
        i += consumed;
      } else if ("+-*/^()!%,".includes(c)) {
        tokens.push({ t: c, v: c });
        i++;
      } else {
        throw new Error("Syntax ERROR");
      }
    }
    return tokens;
  }

  function gammaFactorial(x) {
    if (x < 0) throw new Error("Math ERROR");
    if (Number.isInteger(x)) {
      if (x > 170) throw new Error("Math ERROR");
      let r = 1;
      for (let k = 2; k <= x; k++) r *= k;
      return r;
    }
    // Lanczos approximation for non-integer factorial (Γ(x+1))
    const g = 7;
    const p = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
    ];
    function gamma(z) {
      if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
      z -= 1;
      let a = p[0];
      const t = z + g + 0.5;
      for (let i = 1; i < g + 2; i++) a += p[i] / (z + i);
      return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * a;
    }
    const result = gamma(x + 1);
    if (x > 170) throw new Error("Math ERROR");
    return result;
  }

  class Parser {
    constructor(tokens, ctx) {
      this.tokens = tokens;
      this.pos = 0;
      this.ctx = ctx; // { angleMode, ans, memory }
    }
    peek() { return this.tokens[this.pos]; }
    next() { return this.tokens[this.pos++]; }
    expect(t) {
      const tok = this.next();
      if (!tok || tok.t !== t) throw new Error("Syntax ERROR");
      return tok;
    }
    parse() {
      if (this.tokens.length === 0) return 0;
      const v = this.expression();
      if (this.pos < this.tokens.length) throw new Error("Syntax ERROR");
      return v;
    }
    expression() {
      let v = this.term();
      while (this.peek() && (this.peek().t === "+" || this.peek().t === "-")) {
        const op = this.next().t;
        const rhs = this.term();
        v = op === "+" ? v + rhs : v - rhs;
      }
      return v;
    }
    canStartFactor() {
      const p = this.peek();
      return !!p && (p.t === "NUM" || p.t === "(" || p.t === "FUNC" || p.t === "IDENT");
    }
    term() {
      let v = this.unary();
      while (this.peek() && (this.peek().t === "*" || this.peek().t === "/" || this.canStartFactor())) {
        if (this.peek().t === "*") { this.next(); v *= this.unary(); }
        else if (this.peek().t === "/") {
          this.next();
          const rhs = this.unary();
          if (rhs === 0) throw new Error("Math ERROR");
          v /= rhs;
        } else {
          v *= this.unary(); // implicit multiplication: 2(3+4), 2sin(30)
        }
      }
      return v;
    }
    unary() {
      if (this.peek() && this.peek().t === "-") { this.next(); return -this.unary(); }
      if (this.peek() && this.peek().t === "+") { this.next(); return this.unary(); }
      return this.power();
    }
    power() {
      const base = this.postfix();
      if (this.peek() && this.peek().t === "^") {
        this.next();
        const exp = this.unary(); // right-associative, allows negative exponents
        return Math.pow(base, exp);
      }
      return base;
    }
    postfix() {
      let v = this.primary();
      while (this.peek() && (this.peek().t === "!" || this.peek().t === "%")) {
        const op = this.next().t;
        v = op === "!" ? gammaFactorial(v) : v / 100;
      }
      return v;
    }
    toRad(v) {
      if (this.ctx.angleMode === "DEG") return (v * Math.PI) / 180;
      if (this.ctx.angleMode === "GRAD") return (v * Math.PI) / 200;
      return v;
    }
    fromRad(v) {
      if (this.ctx.angleMode === "DEG") return (v * 180) / Math.PI;
      if (this.ctx.angleMode === "GRAD") return (v * 200) / Math.PI;
      return v;
    }
    primary() {
      const tok = this.peek();
      if (!tok) throw new Error("Syntax ERROR");
      if (tok.t === "NUM") { this.next(); return tok.v; }
      if (tok.t === "IDENT") {
        this.next();
        if (tok.v === "pi") return Math.PI;
        if (tok.v === "e") return Math.E;
        if (tok.v === "Ans") return this.ctx.ans;
        if (tok.v === "M") return this.ctx.memory;
      }
      if (tok.t === "(") {
        this.next();
        const v = this.expression();
        this.expect(")");
        return v;
      }
      if (tok.t === "FUNC") {
        this.next();
        this.expect("(");
        const arg = this.expression();
        this.expect(")");
        switch (tok.v) {
          case "sin": return Math.sin(this.toRad(arg));
          case "cos": return Math.cos(this.toRad(arg));
          case "tan": {
            const r = this.toRad(arg);
            if (Math.abs(Math.cos(r)) < 1e-12) throw new Error("Math ERROR");
            return Math.tan(r);
          }
          case "asin": if (arg < -1 || arg > 1) throw new Error("Math ERROR"); return this.fromRad(Math.asin(arg));
          case "acos": if (arg < -1 || arg > 1) throw new Error("Math ERROR"); return this.fromRad(Math.acos(arg));
          case "atan": return this.fromRad(Math.atan(arg));
          case "sinh": return Math.sinh(arg);
          case "cosh": return Math.cosh(arg);
          case "tanh": return Math.tanh(arg);
          case "asinh": return Math.asinh(arg);
          case "acosh": if (arg < 1) throw new Error("Math ERROR"); return Math.acosh(arg);
          case "atanh": if (arg <= -1 || arg >= 1) throw new Error("Math ERROR"); return Math.atanh(arg);
          case "log": if (arg <= 0) throw new Error("Math ERROR"); return Math.log10(arg);
          case "ln": if (arg <= 0) throw new Error("Math ERROR"); return Math.log(arg);
          case "sqrt": if (arg < 0) throw new Error("Math ERROR"); return Math.sqrt(arg);
          case "cbrt": return Math.cbrt(arg);
          case "abs": return Math.abs(arg);
          case "exp": return Math.exp(arg);
        }
      }
      throw new Error("Syntax ERROR");
    }
  }

  function evaluate(src, ctx) {
    if (!src || !src.trim()) return 0;
    const opens = (src.match(/\(/g) || []).length;
    const closes = (src.match(/\)/g) || []).length;
    const balanced = src + ")".repeat(Math.max(0, opens - closes));
    const tokens = tokenize(balanced);
    const parser = new Parser(tokens, ctx);
    const result = parser.parse();
    if (typeof result !== "number" || !isFinite(result)) {
      if (Number.isNaN(result)) throw new Error("Math ERROR");
      throw new Error("Math ERROR");
    }
    return result;
  }

  // Continued-fraction approximation for S<->D (decimal <-> fraction) display.
  function toFraction(x, maxDen = 100000) {
    if (!isFinite(x)) return null;
    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    const whole = Math.floor(x + 1e-12);
    const frac = x - whole;
    if (frac < 1e-10) return { sign, whole, num: 0, den: 1 };
    let h1 = 1, h2 = 0, k1 = 0, k2 = 1, b = frac, num = 0, den = 1;
    for (let i = 0; i < 40; i++) {
      const a = Math.floor(b);
      const h = a * h1 + h2, k = a * k1 + k2;
      if (k > maxDen) break;
      num = h; den = k;
      h2 = h1; h1 = h; k2 = k1; k1 = k;
      const rem = b - a;
      if (rem < 1e-11) break;
      b = 1 / rem;
    }
    if (den === 0 || Math.abs(x - (whole + num / den)) > 1e-9) return null;
    return { sign, whole, num, den };
  }

  return { evaluate, toFraction, gammaFactorial };
})();

/* -------------------------------------------------------------------------
   2. NUMBER FORMATTING
   ------------------------------------------------------------------------- */

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function formatNumber(x) {
  if (x === null || x === undefined || Number.isNaN(x)) return "Math ERROR";
  if (!isFinite(x)) return "Math ERROR";
  if (Object.is(x, -0)) x = 0;
  if (x === 0) return "0";
  const abs = Math.abs(x);
  if (abs >= 1e10 || abs < 1e-9) {
    let exp = x.toExponential(9);
    let [mant, e] = exp.split("e");
    mant = parseFloat(mant).toString();
    const expNum = parseInt(e, 10);
    return `${mant}×10<sup>${expNum}</sup>`;
  }
  let s = x.toPrecision(10);
  if (s.includes("e")) return formatNumber(parseFloat(s));
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s;
}

function formatFractionHTML(x) {
  const f = CalcEngine.toFraction(x);
  if (!f || f.den === 1) return null;
  const signStr = f.sign < 0 ? "-" : "";
  if (f.whole === 0) {
    return `${signStr}<span class="frac"><span class="fnum">${f.num}</span><span class="fden">${f.den}</span></span>`;
  }
  return `${signStr}${f.whole}<span class="frac"><span class="fnum">${f.num}</span><span class="fden">${f.den}</span></span>`;
}

/* -------------------------------------------------------------------------
   3. UI STATE + CONTROLLER
   ------------------------------------------------------------------------- */

const state = {
  expr: "",
  cursor: 0,
  shiftActive: false,
  hypActive: false,
  alphaActive: false,
  angleMode: "DEG", // DEG | RAD | GRAD
  memory: 0,
  ans: 0,
  justEvaluated: false,
  hasError: false,
  history: [],
  showFraction: false,
  lastResultValue: 0,
};

const el = {
  exprDisplay: document.getElementById("exprDisplay"),
  resultDisplay: document.getElementById("resultDisplay"),
  indShift: document.getElementById("ind-shift"),
  indAlpha: document.getElementById("ind-alpha"),
  indHyp: document.getElementById("ind-hyp"),
  indMode: document.getElementById("ind-mode"),
  indM: document.getElementById("ind-m"),
  indSd: document.getElementById("ind-sd"),
  historyList: document.getElementById("historyList"),
  historyPanel: document.getElementById("historyPanel"),
  historyToggle: document.getElementById("historyToggle"),
  clearHistory: document.getElementById("clearHistory"),
};

function ctx() {
  return { angleMode: state.angleMode, ans: state.ans, memory: state.memory };
}

function insertAtCursor(str) {
  state.expr = state.expr.slice(0, state.cursor) + str + state.expr.slice(state.cursor);
  state.cursor += str.length;
}

function startFreshIfNeeded(isOperator) {
  if (!state.justEvaluated) return;
  if (isOperator) {
    state.expr = "Ans";
    state.cursor = state.expr.length;
  } else {
    state.expr = "";
    state.cursor = 0;
  }
  state.justEvaluated = false;
  state.hasError = false;
}

function livePreview() {
  if (!state.expr.trim()) return null;
  try {
    const v = CalcEngine.evaluate(state.expr, ctx());
    return v;
  } catch (e) {
    return null;
  }
}

function render() {
  // expression line with caret
  const before = escapeHtml(state.expr.slice(0, state.cursor));
  const after = escapeHtml(state.expr.slice(state.cursor));
  el.exprDisplay.innerHTML = `${before}<span class="caret"></span>${after}`;
  el.exprDisplay.scrollLeft = el.exprDisplay.scrollWidth;

  // result / live preview line
  if (state.justEvaluated) {
    el.resultDisplay.classList.remove("preview");
    if (state.hasError) {
      el.resultDisplay.textContent = "Math ERROR";
    } else if (state.showFraction) {
      const fracHtml = formatFractionHTML(state.lastResultValue);
      el.resultDisplay.innerHTML = fracHtml || formatNumber(state.lastResultValue);
    } else {
      el.resultDisplay.innerHTML = formatNumber(state.lastResultValue);
    }
  } else {
    const preview = livePreview();
    el.resultDisplay.classList.add("preview");
    if (preview === null || state.expr.trim() === "") {
      el.resultDisplay.innerHTML = "&nbsp;";
    } else {
      el.resultDisplay.innerHTML = "= " + formatNumber(preview);
    }
  }

  // indicators
  el.indShift.classList.toggle("active", state.shiftActive);
  el.indAlpha.classList.toggle("active", state.alphaActive);
  el.indHyp.classList.toggle("active", state.hypActive);
  el.indM.classList.toggle("active", state.memory !== 0);
  el.indMode.textContent = state.angleMode;
  el.indSd.classList.toggle("active", state.showFraction);
}

function doEquals() {
  try {
    const v = CalcEngine.evaluate(state.expr, ctx());
    state.ans = v;
    state.lastResultValue = v;
    state.hasError = false;
    pushHistory(state.expr, v);
  } catch (e) {
    state.hasError = true;
  }
  state.justEvaluated = true;
  render();
}

function pushHistory(expr, value) {
  state.history.unshift({ expr, value });
  if (state.history.length > 50) state.history.pop();
  renderHistory();
}

function renderHistory() {
  el.historyList.innerHTML = "";
  if (state.history.length === 0) {
    const empty = document.createElement("li");
    empty.className = "history-empty";
    empty.textContent = "No calculations yet.";
    el.historyList.appendChild(empty);
    return;
  }
  for (const item of state.history) {
    const li = document.createElement("li");
    li.className = "history-item";
    li.innerHTML = `<span class="h-expr">${escapeHtml(item.expr)}</span><span class="h-eq">=</span><span class="h-val">${formatNumber(item.value)}</span>`;
    li.addEventListener("click", () => {
      insertAtCursor(formatNumber(item.value).replace(/<sup>|<\/sup>/g, ""));
      state.justEvaluated = false;
      render();
    });
    el.historyList.appendChild(li);
  }
}

function getCurrentValue() {
  if (state.justEvaluated) return state.lastResultValue;
  try {
    return CalcEngine.evaluate(state.expr, ctx());
  } catch (e) {
    return state.ans;
  }
}

function trigAction(base) {
  const hyp = state.hypActive;
  const shift = state.shiftActive;
  let fn;
  if (hyp && shift) fn = "a" + base + "h";
  else if (hyp) fn = base + "h";
  else if (shift) fn = "a" + base;
  else fn = base;
  insertAtCursor(fn + "(");
}

/* -------------------------------------------------------------------------
   4. KEY DISPATCH
   ------------------------------------------------------------------------- */

const MODES = ["DEG", "RAD", "GRAD"];

function handleAction(action, shiftAction) {
  const effectiveAction = state.shiftActive && shiftAction ? shiftAction : action;

  switch (action) {
    case "shift":
      state.shiftActive = !state.shiftActive;
      render();
      return;
    case "alpha":
      state.alphaActive = !state.alphaActive;
      render();
      return;
    case "mplus":
      if (state.shiftActive) state.memory = getCurrentValue();
      else state.memory += getCurrentValue();
      state.shiftActive = false;
      render();
      return;
    case "mminus":
      state.memory -= getCurrentValue();
      render();
      return;
    case "mclear":
      state.memory = 0;
      render();
      return;
    case "hyp":
      state.hypActive = !state.hypActive;
      render();
      return;
    case "mode": {
      const idx = MODES.indexOf(state.angleMode);
      state.angleMode = MODES[(idx + 1) % MODES.length];
      render();
      return;
    }
    case "left":
      if (state.shiftActive) state.cursor = 0;
      else state.cursor = Math.max(0, state.cursor - 1);
      state.shiftActive = false;
      render();
      return;
    case "right":
      if (state.shiftActive) state.cursor = state.expr.length;
      else state.cursor = Math.min(state.expr.length, state.cursor + 1);
      state.shiftActive = false;
      render();
      return;
    case "del":
      if (state.justEvaluated) { state.expr = ""; state.cursor = 0; state.justEvaluated = false; state.hasError = false; }
      else if (state.cursor > 0) {
        state.expr = state.expr.slice(0, state.cursor - 1) + state.expr.slice(state.cursor);
        state.cursor -= 1;
      }
      render();
      return;
    case "ac":
      state.expr = ""; state.cursor = 0; state.justEvaluated = false; state.hasError = false;
      state.shiftActive = false; state.hypActive = false;
      render();
      return;
    case "sd":
      state.showFraction = !state.showFraction;
      render();
      return;
    case "historytoggle":
      el.historyPanel.classList.toggle("open");
      return;
    case "equals":
      doEquals();
      state.shiftActive = false; state.hypActive = false;
      return;
  }

  // Everything below inserts text: figure out if we must reset after '='.
  startFreshIfNeeded(isOperatorClass(action));

  switch (action) {
    case "digit": insertAtCursor(shiftAction); break; // shiftAction carries the digit char here
    case "sin": trigAction("sin"); break;
    case "cos": trigAction("cos"); break;
    case "tan": trigAction("tan"); break;
    case "mrecall": insertAtCursor("M"); break;
    case "ans": insertAtCursor("Ans"); break;
    default:
      if (effectiveAction) insertAtCursor(effectiveAction);
  }

  state.shiftActive = false;
  if (["sin", "cos", "tan"].includes(action)) state.hypActive = false; // HYP is consumed by the trig key that follows it
  render();
}

function isOperatorClass(action) {
  return ["add", "sub", "mul", "div", "pow", "pow2", "recip", "percent", "fact"].includes(action);
}

/* -------------------------------------------------------------------------
   5. DOM WIRING
   ------------------------------------------------------------------------- */

document.querySelectorAll(".key").forEach((btn) => {
  const action = btn.dataset.action;
  const insertText = btn.dataset.insert;
  const shiftInsert = btn.dataset.shiftInsert;
  const shiftAction = btn.dataset.shiftAction;

  btn.addEventListener("click", () => {
    if (action === "digit") {
      handleAction("digit", btn.dataset.digit);
      return;
    }
    if (insertText !== undefined) {
      const isOp = isOperatorClass(action);
      startFreshIfNeeded(isOp);
      const text = state.shiftActive && shiftInsert !== undefined ? shiftInsert : insertText;
      insertAtCursor(text);
      state.shiftActive = false;
      render();
      return;
    }
    handleAction(action, shiftAction);
  });
});

el.indMode.addEventListener("click", () => handleAction("mode"));
el.indSd.addEventListener("click", () => handleAction("sd"));
el.historyToggle.addEventListener("click", () => handleAction("historytoggle"));
el.clearHistory.addEventListener("click", (e) => {
  e.stopPropagation();
  state.history = [];
  renderHistory();
});

document.addEventListener("keydown", (e) => {
  const k = e.key;
  if (/^[0-9]$/.test(k)) { handleAction("digit", k); return; }
  if (k === ".") { const isOp = false; startFreshIfNeeded(isOp); insertAtCursor("."); render(); return; }
  if (k === "+") { startFreshIfNeeded(true); insertAtCursor("+"); render(); return; }
  if (k === "-") { startFreshIfNeeded(true); insertAtCursor("-"); render(); return; }
  if (k === "*") { startFreshIfNeeded(true); insertAtCursor("×"); render(); return; }
  if (k === "/") { e.preventDefault(); startFreshIfNeeded(true); insertAtCursor("÷"); render(); return; }
  if (k === "^") { startFreshIfNeeded(true); insertAtCursor("^"); render(); return; }
  if (k === "(") { startFreshIfNeeded(false); insertAtCursor("("); render(); return; }
  if (k === ")") { insertAtCursor(")"); render(); return; }
  if (k === "%") { startFreshIfNeeded(true); insertAtCursor("%"); render(); return; }
  if (k === "!") { startFreshIfNeeded(true); insertAtCursor("!"); render(); return; }
  if (k === "Enter" || k === "=") { e.preventDefault(); doEquals(); return; }
  if (k === "Backspace") { handleAction("del"); return; }
  if (k === "Escape" || k === "Delete") { handleAction("ac"); return; }
  if (k === "ArrowLeft") { handleAction("left"); return; }
  if (k === "ArrowRight") { handleAction("right"); return; }
});

/* initial paint */
renderHistory();
render();
