/* =========================================================================
   CASIO fx-991CW — Web Clone
   -------------------------------------------------------------------------
   Architecture:
     1. CalcEngine       — Tokenizer, recursive-descent parser & evaluator
                           (real arithmetic, trig cleanup, calculus, DMS,
                            combinatorics, exact rational/radical formatter)
     2. ComplexEngine    — Complex arithmetic & polar/rectangular conversions
     3. SolverEngines    — Equation solver (Quad/Cubic/2x2/3x3), 1-Var Stat
     4. Formatting       — Plain, HTML scientific, engineering, DMS, fraction
     5. State & Storage  — Application state + safe localStorage persistence
     6. DOM & Helpers    — Screen references, cursor editing, live preview
     7. Menu Catalog     — CATALOG & HOME app registry
     8. Rendering        — Main LCD, mode overlays, history & variables drawers
     9. App Workflows    — Evaluation, Base-N, Equation, Table, Stat handlers
    10. Action Dispatch  — Unified handler for buttons, overlays & modes
    11. Keyboard & DOM   — Tactile keyboard mapping, clipboard & button wiring
   Zero external dependencies. Pure vanilla ES2025 JavaScript.
   ========================================================================= */

/* -------------------------------------------------------------------------
   1. REAL MATH & EXPRESSION ENGINE
   ------------------------------------------------------------------------- */

const CalcEngine = (() => {
  // Ordered longest-first so prefix functions (e.g. asinh before asin before sin) match cleanly.
  const FUNCS = [
    "asinh", "acosh", "atanh", "asin", "acos", "atan",
    "sinh", "cosh", "tanh", "sin", "cos", "tan",
    "RanInt", "integ", "deriv", "floor", "round", "ceil",
    "sqrt", "cbrt", "conj", "nPr", "nCr", "gcd", "lcm",
    "mod", "Pol", "Rec", "sum", "arg", "abs", "exp", "log", "ln", "Re", "Im",
  ];

  // Symbolic constants & user variables.
  const IDENTS = ["PreAns", "Ans", "Ran#", "pi", "e", "M", "A", "B", "C", "D", "E", "F", "x", "y", "i"];

  // Scientific physical constants (CODATA SI values) accessible via CATALOG.
  const PHYS_CONSTS = [
    { symbol: "c", name: "Speed of light", value: 299792458, unit: "m/s" },
    { symbol: "g", name: "Std gravity", value: 9.80665, unit: "m/s²" },
    { symbol: "h", name: "Planck const", value: 6.62607015e-34, unit: "J·s" },
    { symbol: "G", name: "Gravitation", value: 6.6743e-11, unit: "m³/kg·s²" },
    { symbol: "NA", name: "Avogadro", value: 6.02214076e23, unit: "mol⁻¹" },
    { symbol: "kB", name: "Boltzmann", value: 1.380649e-23, unit: "J/K" },
    { symbol: "R", name: "Molar gas", value: 8.314462618, unit: "J/mol·K" },
    { symbol: "qe", name: "Elem charge", value: 1.602176634e-19, unit: "C" },
  ];

  /**
   * Tokenize a calculator expression string into a flat token array.
   * Normalizes display symbols (×, ÷, −, π) before scanning.
   */
  function tokenize(src) {
    src = String(src)
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/−/g, "-")
      .replace(/π/g, "pi")
      .replace(/\s+/g, "");

    const tokens = [];
    let i = 0;

    while (i < src.length) {
      const c = src[i];

      // Numeric literals (including leading dot like .5; lone "." is rejected)
      if (/[0-9.]/.test(c)) {
        let j = i;
        while (j < src.length && /[0-9.]/.test(src[j])) j++;
        const raw = src.slice(i, j);
        if (raw === "." || (raw.match(/\./g) || []).length > 1) {
          throw new Error("Syntax ERROR");
        }
        tokens.push({ t: "NUM", v: parseFloat(raw) });
        i = j;
        continue;
      }

      // Special infix nth-root operator: ˣ√
      if (src.startsWith("ˣ√", i)) {
        tokens.push({ t: "ROOT", v: "ˣ√" });
        i += 2;
        continue;
      }

      // Unicode square/cube root symbols if pasted
      if (c === "√") {
        tokens.push({ t: "FUNC", v: "sqrt" });
        i++;
        continue;
      }
      if (c === "∛") {
        tokens.push({ t: "FUNC", v: "cbrt" });
        i++;
        continue;
      }

      // Degree / minute / second markers & polar angle operator
      if (c === "°" || c === "'" || c === "\"" || c === "∠") {
        tokens.push({ t: c, v: c });
        i++;
        continue;
      }

      // Identifiers & functions (handle Ran# special suffix)
      if (/[a-zA-Z]/.test(c)) {
        if (src.startsWith("Ran#", i)) {
          tokens.push({ t: "IDENT", v: "Ran#" });
          i += 4;
          continue;
        }

        let j = i;
        while (j < src.length && /[a-zA-Z]/.test(src[j])) j++;
        const word = src.slice(i, j);

        let matched = null;
        let isFunc = false;

        for (const name of FUNCS) {
          if (word.startsWith(name)) {
            matched = name;
            isFunc = true;
            break;
          }
        }

        if (!matched) {
          for (const name of IDENTS) {
            if (word.startsWith(name)) {
              matched = name;
              break;
            }
          }
        }

        // Friendly case aliases for keyboard typing (PI -> pi, ans -> Ans)
        if (!matched) {
          const lower = word.toLowerCase();
          if (lower.startsWith("preans")) matched = "PreAns";
          else if (lower.startsWith("ans")) matched = "Ans";
          else if (lower.startsWith("pi")) matched = "pi";
        }

        if (!matched) throw new Error("Syntax ERROR");

        // Support infix `nCr`, `nPr`, `mod` when NOT followed by `(`
        if (isFunc && (matched === "nCr" || matched === "nPr" || matched === "mod") && src[i + matched.length] !== "(") {
          tokens.push({ t: "INFIX_OP", v: matched });
        } else {
          tokens.push({ t: isFunc ? "FUNC" : "IDENT", v: matched });
        }

        i += matched.length;
        continue;
      }

      // Single-character operators and delimiters
      if ("+-*/^()!%,".includes(c)) {
        tokens.push({ t: c, v: c });
        i++;
        continue;
      }

      throw new Error("Syntax ERROR");
    }

    return tokens;
  }

  /**
   * Factorial for integers (up to 170!) and Lanczos Gamma(x+1) for non-integers.
   */
  function gammaFactorial(x) {
    if (x < 0 || !Number.isFinite(x)) throw new Error("Math ERROR");
    if (Number.isInteger(x)) {
      if (x > 170) throw new Error("Math ERROR");
      let r = 1;
      for (let k = 2; k <= x; k++) r *= k;
      return r;
    }
    if (x > 170) throw new Error("Math ERROR");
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
    return gamma(x + 1);
  }

  function nCr(n, r) {
    if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
      throw new Error("Math ERROR");
    }
    if (r > n - r) r = n - r;
    let res = 1;
    for (let i = 1; i <= r; i++) {
      res = (res * (n - r + i)) / i;
      if (!Number.isFinite(res)) throw new Error("Math ERROR");
    }
    return Math.round(res);
  }

  function nPr(n, r) {
    if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
      throw new Error("Math ERROR");
    }
    let res = 1;
    for (let i = 0; i < r; i++) {
      res *= n - i;
      if (!Number.isFinite(res)) throw new Error("Math ERROR");
    }
    return res;
  }

  function gcd(a, b) {
    if (!Number.isInteger(a) || !Number.isInteger(b)) throw new Error("Math ERROR");
    a = Math.abs(a);
    b = Math.abs(b);
    while (b !== 0) {
      const t = b;
      b = a % b;
      a = t;
    }
    return a;
  }

  function lcm(a, b) {
    if (!Number.isInteger(a) || !Number.isInteger(b)) throw new Error("Math ERROR");
    if (a === 0 || b === 0) return 0;
    return Math.abs((a / gcd(a, b)) * b);
  }

  function nthRoot(n, x) {
    if (n === 0 || !Number.isFinite(n) || !Number.isFinite(x)) throw new Error("Math ERROR");
    if (x < 0) {
      if (Number.isInteger(n) && Math.abs(n) % 2 === 1) {
        return -Math.pow(-x, 1 / n);
      }
      throw new Error("Math ERROR");
    }
    return Math.pow(x, 1 / n);
  }

  // Clean tiny trig floating-point noise (e.g. sin(180°) = 0 instead of 1.22e-16).
  function cleanTrigResidual(val, angleRad) {
    if (Math.abs(val) < 1e-13 && Math.abs(angleRad) > 1e-10) return 0;
    return val;
  }

  class Parser {
    constructor(tokens, ctx) {
      this.tokens = tokens;
      this.pos = 0;
      this.ctx = ctx; // { angleMode, ans, preAns, memory, vars, sideOutput }
    }

    peek(offset = 0) { return this.tokens[this.pos + offset]; }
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
      let v = this.combinatoric();
      while (
        this.peek() &&
        (this.peek().t === "*" ||
          this.peek().t === "/" ||
          (this.peek().t === "INFIX_OP" && this.peek().v === "mod") ||
          this.canStartFactor())
      ) {
        const tok = this.peek();
        if (tok.t === "*") {
          this.next();
          v *= this.combinatoric();
        } else if (tok.t === "/") {
          this.next();
          const rhs = this.combinatoric();
          if (rhs === 0) throw new Error("Math ERROR");
          v /= rhs;
        } else if (tok.t === "INFIX_OP" && tok.v === "mod") {
          this.next();
          const rhs = this.combinatoric();
          if (rhs === 0) throw new Error("Math ERROR");
          v = ((v % rhs) + rhs) % rhs;
        } else {
          // Implicit multiplication: 2(3+4), 2sin(30), 3π
          v *= this.combinatoric();
        }
      }
      return v;
    }

    // Infix nCr / nPr binds tighter than * / + - (matches Casio fx-991CW)
    combinatoric() {
      let v = this.unary();
      while (this.peek() && this.peek().t === "INFIX_OP" && (this.peek().v === "nCr" || this.peek().v === "nPr")) {
        const op = this.next().v;
        const rhs = this.unary();
        v = op === "nCr" ? nCr(v, rhs) : nPr(v, rhs);
      }
      return v;
    }

    unary() {
      if (this.peek() && this.peek().t === "-") {
        this.next();
        return -this.unary();
      }
      if (this.peek() && this.peek().t === "+") {
        this.next();
        return this.unary();
      }
      return this.power();
    }

    power() {
      const base = this.postfix();
      if (this.peek() && this.peek().t === "^") {
        this.next();
        const exp = this.unary(); // right-associative; allows negative exponents
        return Math.pow(base, exp);
      }
      if (this.peek() && this.peek().t === "ROOT") {
        this.next();
        const radicand = this.unary();
        return nthRoot(base, radicand);
      }
      return base;
    }

    postfix() {
      let v = this.primary();
      while (this.peek()) {
        const t = this.peek().t;
        if (t === "!") {
          this.next();
          v = gammaFactorial(v);
        } else if (t === "%") {
          this.next();
          v = v / 100;
        } else if (t === "°") {
          // Sexagesimal DMS entry: d° [m [°|']] [s [°|"]]
          this.next();
          let minutes = 0;
          let seconds = 0;
          let hasSub = false;
          if (this.peek() && this.peek().t === "NUM") {
            minutes = this.next().v;
            hasSub = true;
            if (this.peek() && (this.peek().t === "°" || this.peek().t === "'")) {
              this.next();
            }
            if (this.peek() && this.peek().t === "NUM") {
              seconds = this.next().v;
              if (this.peek() && (this.peek().t === "°" || this.peek().t === "\"")) {
                this.next();
              }
            }
          }
          if (hasSub) {
            const sign = v < 0 ? -1 : 1;
            v = sign * (Math.abs(v) + minutes / 60 + seconds / 3600);
          } else if (this.ctx.angleMode === "RAD") {
            v = (v * Math.PI) / 180;
          } else if (this.ctx.angleMode === "GRAD") {
            v = (v * 200) / 180;
          }
        } else {
          break;
        }
      }
      return v;
    }

    toRad(v) {
      if (this.ctx.angleMode === "DEG") {
        const mod = ((v % 360) + 360) % 360;
        return (mod * Math.PI) / 180;
      }
      if (this.ctx.angleMode === "GRAD") {
        const mod = ((v % 400) + 400) % 400;
        return (mod * Math.PI) / 200;
      }
      return v;
    }

    fromRad(v) {
      if (this.ctx.angleMode === "DEG") return (v * 180) / Math.PI;
      if (this.ctx.angleMode === "GRAD") return (v * 200) / Math.PI;
      return v;
    }

    /**
     * Collect raw tokens of a function argument up to a top-level `,` or `)`
     * without evaluating it eagerly (needed for calculus/summation over `x`).
     */
    collectRawArgTokens() {
      const slice = [];
      let depth = 0;
      while (this.pos < this.tokens.length) {
        const p = this.peek();
        if (depth === 0 && (p.t === "," || p.t === ")")) break;
        if (p.t === "(") depth++;
        else if (p.t === ")") depth--;
        slice.push(this.next());
      }
      if (slice.length === 0) throw new Error("Syntax ERROR");
      return slice;
    }

    evalTokenSliceWithX(tokSlice, xVal) {
      const localVars = { ...(this.ctx.vars || {}), x: xVal };
      const subCtx = { ...this.ctx, vars: localVars };
      return new Parser(tokSlice, subCtx).parse();
    }

    parseArgs(expectedMin, expectedMax = expectedMin) {
      this.expect("(");
      const args = [this.expression()];
      while (this.peek() && this.peek().t === ",") {
        this.next();
        args.push(this.expression());
      }
      this.expect(")");
      if (args.length < expectedMin || args.length > expectedMax) {
        throw new Error("Syntax ERROR");
      }
      return args;
    }

    primary() {
      const tok = this.peek();
      if (!tok) throw new Error("Syntax ERROR");

      if (tok.t === "NUM") {
        this.next();
        return tok.v;
      }

      if (tok.t === "IDENT") {
        this.next();
        switch (tok.v) {
          case "pi": return Math.PI;
          case "e": return Math.E;
          case "Ans": return this.ctx.ans;
          case "PreAns": return this.ctx.preAns ?? 0;
          case "M": return this.ctx.memory;
          case "Ran#": return Math.random();
          case "i": throw new Error("Math ERROR"); // Real mode cannot evaluate `i`
          default:
            if (this.ctx.vars && tok.v in this.ctx.vars) return this.ctx.vars[tok.v];
            return 0;
        }
      }

      if (tok.t === "(") {
        this.next();
        const v = this.expression();
        this.expect(")");
        return v;
      }

      if (tok.t === "FUNC") {
        this.next();

        // Calculus & summation bind variable `x` lazily across a sub-expression
        if (tok.v === "integ" || tok.v === "sum" || tok.v === "deriv") {
          this.expect("(");
          const bodyTokens = this.collectRawArgTokens();
          this.expect(",");
          const a = this.expression();
          if (tok.v === "deriv") {
            this.expect(")");
            const h = 1e-5 * Math.max(1, Math.abs(a));
            const f1 = this.evalTokenSliceWithX(bodyTokens, a - 2 * h);
            const f2 = this.evalTokenSliceWithX(bodyTokens, a - h);
            const f3 = this.evalTokenSliceWithX(bodyTokens, a + h);
            const f4 = this.evalTokenSliceWithX(bodyTokens, a + 2 * h);
            return (f1 - 8 * f2 + 8 * f3 - f4) / (12 * h);
          }
          this.expect(",");
          const b = this.expression();
          this.expect(")");

          if (tok.v === "sum") {
            const start = Math.ceil(a);
            const end = Math.floor(b);
            if (end - start > 100000) throw new Error("Math ERROR");
            let total = 0;
            for (let k = start; k <= end; k++) {
              total += this.evalTokenSliceWithX(bodyTokens, k);
            }
            return total;
          }

          // Composite Simpson integration (n = 128 intervals)
          if (a === b) return 0;
          const n = 128;
          const h = (b - a) / n;
          let acc = this.evalTokenSliceWithX(bodyTokens, a) + this.evalTokenSliceWithX(bodyTokens, b);
          for (let k = 1; k < n; k++) {
            const coef = k % 2 === 0 ? 2 : 4;
            acc += coef * this.evalTokenSliceWithX(bodyTokens, a + k * h);
          }
          return (acc * h) / 3;
        }

        // Multi-argument functions
        if (tok.v === "nCr") { const [n, r] = this.parseArgs(2); return nCr(n, r); }
        if (tok.v === "nPr") { const [n, r] = this.parseArgs(2); return nPr(n, r); }
        if (tok.v === "gcd") { const [a, b] = this.parseArgs(2); return gcd(a, b); }
        if (tok.v === "lcm") { const [a, b] = this.parseArgs(2); return lcm(a, b); }
        if (tok.v === "mod") {
          const [a, b] = this.parseArgs(2);
          if (b === 0) throw new Error("Math ERROR");
          return ((a % b) + b) % b;
        }
        if (tok.v === "RanInt") {
          const [a, b] = this.parseArgs(2);
          if (!Number.isInteger(a) || !Number.isInteger(b) || a > b) throw new Error("Math ERROR");
          return Math.floor(Math.random() * (b - a + 1)) + a;
        }
        if (tok.v === "round") {
          const args = this.parseArgs(1, 2);
          const digits = args.length === 2 ? args[1] : 0;
          if (!Number.isInteger(digits)) throw new Error("Math ERROR");
          const factor = Math.pow(10, digits);
          return Math.round(args[0] * factor) / factor;
        }
        if (tok.v === "Pol") {
          const [x, y] = this.parseArgs(2);
          const r = Math.hypot(x, y);
          const theta = this.fromRad(Math.atan2(y, x));
          if (this.ctx.sideOutput) {
            this.ctx.sideOutput.subText = `r=${formatPlainNumber(r)}, θ=${formatPlainNumber(theta)}`;
            this.ctx.sideOutput.assignVars = { x: r, y: theta };
          }
          return r;
        }
        if (tok.v === "Rec") {
          const [r, theta] = this.parseArgs(2);
          if (r < 0) throw new Error("Math ERROR");
          const rad = this.toRad(theta);
          const x = cleanTrigResidual(r * Math.cos(rad), rad);
          const y = cleanTrigResidual(r * Math.sin(rad), rad);
          if (this.ctx.sideOutput) {
            this.ctx.sideOutput.subText = `x=${formatPlainNumber(x)}, y=${formatPlainNumber(y)}`;
            this.ctx.sideOutput.assignVars = { x, y };
          }
          return x;
        }

        // Single-argument functions (allow optional 2nd base arg for log(base, x))
        if (tok.v === "log") {
          const args = this.parseArgs(1, 2);
          if (args.length === 1) {
            if (args[0] <= 0) throw new Error("Math ERROR");
            return Math.log10(args[0]);
          }
          const [base, val] = args;
          if (base <= 0 || base === 1 || val <= 0) throw new Error("Math ERROR");
          return Math.log(val) / Math.log(base);
        }

        const [arg] = this.parseArgs(1);
        switch (tok.v) {
          case "sin": {
            const r = this.toRad(arg);
            return cleanTrigResidual(Math.sin(r), r);
          }
          case "cos": {
            const r = this.toRad(arg);
            return cleanTrigResidual(Math.cos(r), r);
          }
          case "tan": {
            const r = this.toRad(arg);
            if (Math.abs(Math.cos(r)) < 1e-12) throw new Error("Math ERROR");
            return cleanTrigResidual(Math.tan(r), r);
          }
          case "asin":
            if (arg < -1 || arg > 1) throw new Error("Math ERROR");
            return this.fromRad(Math.asin(arg));
          case "acos":
            if (arg < -1 || arg > 1) throw new Error("Math ERROR");
            return this.fromRad(Math.acos(arg));
          case "atan":
            return this.fromRad(Math.atan(arg));
          case "sinh": return Math.sinh(arg);
          case "cosh": return Math.cosh(arg);
          case "tanh": return Math.tanh(arg);
          case "asinh": return Math.asinh(arg);
          case "acosh":
            if (arg < 1) throw new Error("Math ERROR");
            return Math.acosh(arg);
          case "atanh":
            if (arg <= -1 || arg >= 1) throw new Error("Math ERROR");
            return Math.atanh(arg);
          case "ln":
            if (arg <= 0) throw new Error("Math ERROR");
            return Math.log(arg);
          case "sqrt":
            if (arg < 0) throw new Error("Math ERROR");
            return Math.sqrt(arg);
          case "cbrt": return Math.cbrt(arg);
          case "abs": return Math.abs(arg);
          case "exp": return Math.exp(arg);
          case "floor": return Math.floor(arg);
          case "ceil": return Math.ceil(arg);
          case "Re": return arg;
          case "Im": return 0;
          case "conj": return arg;
          case "arg": return arg >= 0 ? 0 : this.fromRad(Math.PI);
          default:
            throw new Error("Syntax ERROR");
        }
      }

      throw new Error("Syntax ERROR");
    }
  }

  function balanceParens(src) {
    const opens = (src.match(/\(/g) || []).length;
    const closes = (src.match(/\)/g) || []).length;
    return src + ")".repeat(Math.max(0, opens - closes));
  }

  function evaluate(src, ctx) {
    return evaluateRich(src, ctx).value;
  }

  function evaluateRich(src, ctx) {
    if (!src || !src.trim()) return { value: 0, subText: "", assignVars: null };
    const balanced = balanceParens(src);
    const tokens = tokenize(balanced);
    const sideOutput = { subText: "", assignVars: null };
    const parser = new Parser(tokens, { ...ctx, sideOutput });
    const result = parser.parse();
    if (typeof result !== "number" || !Number.isFinite(result)) {
      throw new Error("Math ERROR");
    }
    return {
      value: Object.is(result, -0) ? 0 : result,
      subText: sideOutput.subText,
      assignVars: sideOutput.assignVars,
    };
  }

  /**
   * Continued-fraction approximation for S⇔D (decimal <-> fraction) display.
   */
  function toFraction(x, maxDen = 100000) {
    if (!Number.isFinite(x)) return null;
    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    const whole = Math.floor(x + 1e-12);
    const frac = x - whole;
    if (frac < 1e-10) return { sign, whole, num: 0, den: 1 };
    let h1 = 1, h2 = 0, k1 = 0, k2 = 1, b = frac, num = 0, den = 1;
    for (let i = 0; i < 40; i++) {
      const a = Math.floor(b);
      const h = a * h1 + h2;
      const k = a * k1 + k2;
      if (k > maxDen) break;
      num = h;
      den = k;
      h2 = h1; h1 = h;
      k2 = k1; k1 = k;
      const rem = b - a;
      if (rem < 1e-11) break;
      b = 1 / rem;
    }
    if (den === 0 || Math.abs(x - (whole + num / den)) > 1e-9) return null;
    return { sign, whole, num, den };
  }

  /**
   * Detect exact π multiples or simple √k/d surds (like √2/2, √3/2, π/4)
   * when toggling Exact/Fraction format.
   */
  function toExactSymbolic(x) {
    if (!Number.isFinite(x) || Math.abs(x) < 1e-12) return null;
    const signStr = x < 0 ? "-" : "";
    const ax = Math.abs(x);

    // 1) Check rational multiples of π (p * π / q)
    const piRatio = toFraction(ax / Math.PI, 48);
    if (piRatio && (piRatio.whole > 0 || piRatio.num > 0)) {
      const totalNum = piRatio.whole * piRatio.den + piRatio.num;
      if (totalNum > 0 && totalNum <= 48 && Math.abs(ax - (totalNum * Math.PI) / piRatio.den) < 1e-10) {
        const numText = totalNum === 1 ? "π" : `${totalNum}π`;
        if (piRatio.den === 1) return signStr + numText;
        return `${signStr}<span class="frac"><span class="fnum">${numText}</span><span class="fden">${piRatio.den}</span></span>`;
      }
    }

    // 2) Check simple surds (p * √k / q)
    for (const k of [2, 3, 5, 6, 7, 10]) {
      const sr = Math.sqrt(k);
      const rat = toFraction(ax / sr, 12);
      if (rat && (rat.whole > 0 || rat.num > 0)) {
        const p = rat.whole * rat.den + rat.num;
        if (p > 0 && p <= 12 && Math.abs(ax - (p * sr) / rat.den) < 1e-10) {
          const numText = p === 1 ? `√${k}` : `${p}√${k}`;
          if (rat.den === 1) return signStr + numText;
          return `${signStr}<span class="frac"><span class="fnum">${numText}</span><span class="fden">${rat.den}</span></span>`;
        }
      }
    }
    return null;
  }

  return {
    tokenize,
    evaluate,
    evaluateRich,
    toFraction,
    toExactSymbolic,
    gammaFactorial,
    PHYS_CONSTS,
  };
})();

/* -------------------------------------------------------------------------
   2. COMPLEX ARITHMETIC ENGINE
   ------------------------------------------------------------------------- */

const ComplexEngine = (() => {
  const C = (re, im = 0) => ({
    re: Math.abs(re) < 1e-13 ? 0 : re,
    im: Math.abs(im) < 1e-13 ? 0 : im,
  });

  const add = (a, b) => C(a.re + b.re, a.im + b.im);
  const sub = (a, b) => C(a.re - b.re, a.im - b.im);
  const mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
  const div = (a, b) => {
    const d = b.re * b.re + b.im * b.im;
    if (d === 0) throw new Error("Math ERROR");
    return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
  };
  const abs = (z) => Math.hypot(z.re, z.im);
  const argRad = (z) => Math.atan2(z.im, z.re);
  const conj = (z) => C(z.re, -z.im);
  const cExp = (z) => {
    const r = Math.exp(z.re);
    return C(r * Math.cos(z.im), r * Math.sin(z.im));
  };
  const cLn = (z) => {
    const r = abs(z);
    if (r === 0) throw new Error("Math ERROR");
    return C(Math.log(r), argRad(z));
  };
  const cPow = (a, b) => {
    if (a.re === 0 && a.im === 0) {
      if (b.re === 0 && b.im === 0) return C(1, 0);
      if (b.re > 0 && b.im === 0) return C(0, 0);
      throw new Error("Math ERROR");
    }
    return cExp(mul(b, cLn(a)));
  };
  const cSqrt = (z) => {
    const r = abs(z);
    if (r === 0) return C(0, 0);
    const re = Math.sqrt((r + z.re) / 2);
    const im = (z.im < 0 ? -1 : 1) * Math.sqrt((r - z.re) / 2);
    return C(re, im);
  };
  const cSin = (z) => C(Math.sin(z.re) * Math.cosh(z.im), Math.cos(z.re) * Math.sinh(z.im));
  const cCos = (z) => C(Math.cos(z.re) * Math.cosh(z.im), -Math.sin(z.re) * Math.sinh(z.im));
  const cTan = (z) => div(cSin(z), cCos(z));
  const cSinh = (z) => div(sub(cExp(z), cExp(C(-z.re, -z.im))), C(2, 0));
  const cCosh = (z) => div(add(cExp(z), cExp(C(-z.re, -z.im))), C(2, 0));
  const cTanh = (z) => div(cSinh(z), cCosh(z));
  const cAsin = (z) => mul(C(0, -1), cLn(add(mul(C(0, 1), z), cSqrt(sub(C(1, 0), mul(z, z))))));
  const cAcos = (z) => mul(C(0, -1), cLn(add(z, mul(C(0, 1), cSqrt(sub(C(1, 0), mul(z, z)))))));
  const cAtan = (z) => mul(C(0, 0.5), cLn(div(add(C(1, 0), mul(C(0, 1), z)), sub(C(1, 0), mul(C(0, 1), z)))));

  function evaluate(src, ctx) {
    if (!src || !src.trim()) return C(0, 0);
    const opens = (src.match(/\(/g) || []).length;
    const closes = (src.match(/\)/g) || []).length;
    const tokens = CalcEngine.tokenize(src + ")".repeat(Math.max(0, opens - closes)));
    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];
    const expect = (t) => {
      const tok = next();
      if (!tok || tok.t !== t) throw new Error("Syntax ERROR");
      return tok;
    };
    const toRad = (v) => {
      if (ctx.angleMode === "DEG") return (v * Math.PI) / 180;
      if (ctx.angleMode === "GRAD") return (v * Math.PI) / 200;
      return v;
    };
    const fromRad = (v) => {
      if (ctx.angleMode === "DEG") return (v * 180) / Math.PI;
      if (ctx.angleMode === "GRAD") return (v * 200) / Math.PI;
      return v;
    };

    function expr() {
      let v = term();
      while (peek() && (peek().t === "+" || peek().t === "-")) {
        const op = next().t;
        const r = term();
        v = op === "+" ? add(v, r) : sub(v, r);
      }
      return v;
    }

    function canStart() {
      const p = peek();
      return !!p && (p.t === "NUM" || p.t === "(" || p.t === "FUNC" || p.t === "IDENT");
    }

    function term() {
      let v = unary();
      while (peek() && (peek().t === "*" || peek().t === "/" || canStart())) {
        if (peek().t === "*") { next(); v = mul(v, unary()); }
        else if (peek().t === "/") { next(); v = div(v, unary()); }
        else v = mul(v, unary());
      }
      return v;
    }

    function unary() {
      if (peek() && peek().t === "-") { next(); const z = unary(); return C(-z.re, -z.im); }
      if (peek() && peek().t === "+") { next(); return unary(); }
      return polarOp();
    }

    function polarOp() {
      let v = power();
      if (peek() && peek().t === "∠") {
        next();
        const th = power();
        if (v.im !== 0 || th.im !== 0) throw new Error("Math ERROR");
        const rad = toRad(th.re);
        v = C(v.re * Math.cos(rad), v.re * Math.sin(rad));
      }
      return v;
    }

    function power() {
      const base = primary();
      if (peek() && peek().t === "^") {
        next();
        return cPow(base, unary());
      }
      return base;
    }

    function primary() {
      const tok = peek();
      if (!tok) throw new Error("Syntax ERROR");
      if (tok.t === "NUM") { next(); return C(tok.v, 0); }
      if (tok.t === "IDENT") {
        next();
        if (tok.v === "i") return C(0, 1);
        if (tok.v === "pi") return C(Math.PI, 0);
        if (tok.v === "e") return C(Math.E, 0);
        if (tok.v === "Ans") return typeof ctx.complexAns === "object" ? ctx.complexAns : C(ctx.ans, 0);
        if (tok.v === "M") return C(ctx.memory, 0);
        if (ctx.vars && tok.v in ctx.vars) return C(ctx.vars[tok.v], 0);
        return C(0, 0);
      }
      if (tok.t === "(") {
        next();
        const v = expr();
        expect(")");
        return v;
      }
      if (tok.t === "FUNC") {
        next();
        expect("(");
        const z = expr();
        expect(")");
        switch (tok.v) {
          case "sqrt": return cSqrt(z);
          case "cbrt": return cPow(z, C(1 / 3, 0));
          case "exp": return cExp(z);
          case "ln": return cLn(z);
          case "log": return div(cLn(z), C(Math.LN10, 0));
          case "abs": return C(abs(z), 0);
          case "arg": return C(fromRad(argRad(z)), 0);
          case "conj": return conj(z);
          case "Re": return C(z.re, 0);
          case "Im": return C(z.im, 0);
          case "sin": return z.im === 0 ? C(Math.sin(toRad(z.re)), 0) : cSin(z);
          case "cos": return z.im === 0 ? C(Math.cos(toRad(z.re)), 0) : cCos(z);
          case "tan": return z.im === 0 ? C(Math.tan(toRad(z.re)), 0) : cTan(z);
          case "asin": return C(fromRad(cAsin(z).re), cAsin(z).im);
          case "acos": return C(fromRad(cAcos(z).re), cAcos(z).im);
          case "atan": return C(fromRad(cAtan(z).re), cAtan(z).im);
          case "sinh": return cSinh(z);
          case "cosh": return cCosh(z);
          case "tanh": return cTanh(z);
          default: throw new Error("Syntax ERROR");
        }
      }
      throw new Error("Syntax ERROR");
    }

    const res = expr();
    if (pos < tokens.length) throw new Error("Syntax ERROR");
    if (!Number.isFinite(res.re) || !Number.isFinite(res.im)) throw new Error("Math ERROR");
    return C(res.re, res.im);
  }

  function format(z, polar = false, angleMode = "DEG") {
    if (polar) {
      const r = abs(z);
      let theta = argRad(z);
      if (angleMode === "DEG") theta = (theta * 180) / Math.PI;
      else if (angleMode === "GRAD") theta = (theta * 200) / Math.PI;
      return `${formatPlainNumber(r)}∠${formatPlainNumber(theta)}`;
    }
    const re = Math.abs(z.re) < 1e-12 ? 0 : z.re;
    const im = Math.abs(z.im) < 1e-12 ? 0 : z.im;
    if (im === 0) return formatPlainNumber(re);
    const imAbs = Math.abs(im);
    const imPart = imAbs === 1 ? "i" : `${formatPlainNumber(imAbs)}i`;
    if (re === 0) return im < 0 ? `-${imPart}` : imPart;
    return `${formatPlainNumber(re)}${im < 0 ? "−" : "+"}${imPart}`;
  }

  return { evaluate, format, abs, argRad };
})();

/* -------------------------------------------------------------------------
   3. SOLVER ENGINES (Equation, Statistics)
   ------------------------------------------------------------------------- */

const Solvers = (() => {
  function solveQuadratic(a, b, c) {
    if (a === 0) {
      if (b === 0) return c === 0 ? ["Infinite solutions"] : ["No solution"];
      return [`x = ${formatPlainNumber(-c / b)}`];
    }
    const d = b * b - 4 * a * c;
    const vx = -b / (2 * a);
    const vy = a * vx * vx + b * vx + c;
    const vertexNote = `${a > 0 ? "Min" : "Max"}(${formatPlainNumber(vx)}, ${formatPlainNumber(vy)})`;
    if (Math.abs(d) < 1e-12) {
      return [`x = ${formatPlainNumber(vx)}`, vertexNote];
    }
    if (d > 0) {
      const sd = Math.sqrt(d);
      const x1 = (-b + sd) / (2 * a);
      const x2 = (-b - sd) / (2 * a);
      return [`x₁ = ${formatPlainNumber(x1)}`, `x₂ = ${formatPlainNumber(x2)}`, vertexNote];
    }
    const im = Math.sqrt(-d) / (2 * a);
    const reStr = Math.abs(vx) < 1e-12 ? "0" : formatPlainNumber(vx);
    const imStr = `${formatPlainNumber(Math.abs(im))}i`;
    return [`x₁ = ${reStr}+${imStr}`, `x₂ = ${reStr}−${imStr}`, vertexNote];
  }

  function solveCubic(a, b, c, d) {
    if (a === 0) return solveQuadratic(b, c, d);
    const p = b / a;
    const q = c / a;
    const r = d / a;
    const A = q - (p * p) / 3;
    const B = (2 * p * p * p) / 27 - (p * q) / 3 + r;
    const disc = (B * B) / 4 + (A * A * A) / 27;
    const shift = -p / 3;

    if (disc > 1e-12) {
      const sd = Math.sqrt(disc);
      const u = Math.cbrt(-B / 2 + sd);
      const v = Math.cbrt(-B / 2 - sd);
      const x1 = u + v + shift;
      const re = -(u + v) / 2 + shift;
      const im = (Math.sqrt(3) / 2) * Math.abs(u - v);
      return [
        `x₁ = ${formatPlainNumber(x1)}`,
        `x₂ = ${formatPlainNumber(re)}+${formatPlainNumber(im)}i`,
        `x₃ = ${formatPlainNumber(re)}−${formatPlainNumber(im)}i`,
      ];
    }
    if (Math.abs(disc) <= 1e-12) {
      if (Math.abs(B) < 1e-12) {
        return [`x = ${formatPlainNumber(shift)} (triple)`];
      }
      const u = Math.cbrt(-B / 2);
      return [
        `x₁ = ${formatPlainNumber(2 * u + shift)}`,
        `x₂ = ${formatPlainNumber(-u + shift)}`,
      ];
    }
    const rho = Math.sqrt((-A * A * A) / 27);
    const phi = Math.acos(Math.max(-1, Math.min(1, -B / (2 * rho))));
    const mag = 2 * Math.cbrt(rho);
    const x1 = mag * Math.cos(phi / 3) + shift;
    const x2 = mag * Math.cos((phi + 2 * Math.PI) / 3) + shift;
    const x3 = mag * Math.cos((phi + 4 * Math.PI) / 3) + shift;
    return [
      `x₁ = ${formatPlainNumber(x1)}`,
      `x₂ = ${formatPlainNumber(x2)}`,
      `x₃ = ${formatPlainNumber(x3)}`,
    ];
  }

  function solveLinear(matrix) {
    const n = matrix.length;
    const m = matrix.map((row) => row.slice());
    for (let col = 0; col < n; col++) {
      let pivot = col;
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
      }
      if (Math.abs(m[pivot][col]) < 1e-12) {
        const inconsistent = m.some((row) => {
          const allZero = row.slice(0, n).every((v) => Math.abs(v) < 1e-12);
          return allZero && Math.abs(row[n]) >= 1e-12;
        });
        return [inconsistent ? "No solution" : "Infinite solutions"];
      }
      [m[col], m[pivot]] = [m[pivot], m[col]];
      const div = m[col][col];
      for (let j = col; j <= n; j++) m[col][j] /= div;
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const f = m[r][col];
        for (let j = col; j <= n; j++) m[r][j] -= f * m[col][j];
      }
    }
    const labels = ["x", "y", "z"];
    return m.map((row, idx) => `${labels[idx]} = ${formatPlainNumber(row[n])}`);
  }

  function stats1Var(data) {
    if (!data.length) return null;
    const n = data.length;
    const sum = data.reduce((a, b) => a + b, 0);
    const sumSq = data.reduce((a, b) => a + b * b, 0);
    const mean = sum / n;
    const varPop = data.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
    const varSamp = n > 1 ? data.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
    const sorted = [...data].sort((a, b) => a - b);
    const median = (arr) => {
      const mid = Math.floor(arr.length / 2);
      return arr.length % 2 === 0 ? (arr[mid - 1] + arr[mid]) / 2 : arr[mid];
    };
    const med = median(sorted);
    const q1 = sorted.length >= 2 ? median(sorted.slice(0, Math.floor(n / 2))) : sorted[0];
    const q3 = sorted.length >= 2 ? median(sorted.slice(Math.ceil(n / 2))) : sorted[0];
    return {
      n,
      mean,
      sum,
      sumSq,
      sigma: Math.sqrt(varPop),
      s: Math.sqrt(varSamp),
      min: sorted[0],
      q1,
      med,
      q3,
      max: sorted[n - 1],
    };
  }

  return { solveQuadratic, solveCubic, solveLinear, stats1Var };
})();

/* -------------------------------------------------------------------------
   4. NUMBER & RESULT FORMATTING
   ------------------------------------------------------------------------- */

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function formatPlainNumber(x) {
  if (x === null || x === undefined || Number.isNaN(x) || !Number.isFinite(x)) return "Math ERROR";
  if (Object.is(x, -0) || Math.abs(x) === 0) return "0";
  const abs = Math.abs(x);
  if (abs >= 1e10 || abs < 1e-9) {
    const exp = x.toExponential(9);
    const [mant, e] = exp.split("e");
    return `${parseFloat(mant)}×10^${parseInt(e, 10)}`;
  }
  let s = x.toPrecision(10);
  if (s.includes("e")) return formatPlainNumber(parseFloat(s));
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s;
}

function formatNumber(x) {
  if (x === null || x === undefined || Number.isNaN(x) || !Number.isFinite(x)) return "Math ERROR";
  if (Object.is(x, -0)) x = 0;
  if (x === 0) return "0";
  const abs = Math.abs(x);
  if (abs >= 1e10 || abs < 1e-9) {
    const exp = x.toExponential(9);
    const [mantRaw, e] = exp.split("e");
    const mant = parseFloat(mantRaw).toString();
    const expNum = parseInt(e, 10);
    return `${mant}×10<sup>${expNum}</sup>`;
  }
  let s = x.toPrecision(10);
  if (s.includes("e")) return formatNumber(parseFloat(s));
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s;
}

function formatEngineeringHTML(x) {
  if (!Number.isFinite(x)) return "Math ERROR";
  if (x === 0) return "0×10<sup>0</sup>";
  const sign = x < 0 ? "-" : "";
  const ax = Math.abs(x);
  const exp3 = Math.floor(Math.log10(ax) / 3) * 3;
  const mant = ax / Math.pow(10, exp3);
  let mantStr = mant.toPrecision(10);
  if (mantStr.includes(".")) mantStr = mantStr.replace(/0+$/, "").replace(/\.$/, "");
  return `${sign}${mantStr}×10<sup>${exp3}</sup>`;
}

function formatDMS(x) {
  if (!Number.isFinite(x)) return "Math ERROR";
  const sign = x < 0 ? "-" : "";
  const ax = Math.abs(x);
  const d = Math.floor(ax + 1e-12);
  const mFloat = (ax - d) * 60;
  let m = Math.floor(mFloat + 1e-10);
  let s = (mFloat - m) * 60;
  s = Math.round(s * 100) / 100;
  if (s >= 60) { s -= 60; m += 1; }
  if (m >= 60) { m -= 60; return `${sign}${d + 1}°${m}'${s}"`; }
  return `${sign}${d}°${m}'${s}"`;
}

function formatFractionHTML(x, improper = false) {
  if (!improper) {
    const exact = CalcEngine.toExactSymbolic(x);
    if (exact) return exact;
  }
  const f = CalcEngine.toFraction(x);
  if (!f || f.den === 1) return null;
  const signStr = f.sign < 0 ? "-" : "";
  if (improper) {
    const num = f.whole * f.den + f.num;
    return `${signStr}<span class="frac"><span class="fnum">${num}</span><span class="fden">${f.den}</span></span>`;
  }
  if (f.whole === 0) {
    return `${signStr}<span class="frac"><span class="fnum">${f.num}</span><span class="fden">${f.den}</span></span>`;
  }
  return `${signStr}${f.whole}<span class="frac"><span class="fnum">${f.num}</span><span class="fden">${f.den}</span></span>`;
}

/* -------------------------------------------------------------------------
   5. APPLICATION STATE & SAFE PERSISTENCE
   ------------------------------------------------------------------------- */

const STORAGE_KEY = "fw991cw_state_v2";
const APPS = ["CALC", "CMPLX", "BASE-N", "EQN", "TABLE", "STAT"];
const FORMAT_MODES = ["DEC", "FRAC", "IMPR", "ENG", "DMS"];
const VAR_NAMES = ["A", "B", "C", "D", "E", "F", "x", "y"];

const state = {
  app: "CALC",          // CALC | CMPLX | BASE-N | EQN | TABLE | STAT
  overlay: null,        // null | "HOME" | "CATALOG"
  overlayIndex: 0,

  expr: "",
  cursor: 0,
  subText: "",
  shiftActive: false,
  alphaActive: false,
  hypActive: false,
  stoPending: false,
  angleMode: "DEG",     // DEG | RAD | GRAD
  formatMode: "DEC",    // DEC | FRAC | IMPR | ENG | DMS
  showFraction: false,

  memory: 0,
  ans: 0,
  preAns: 0,
  complexAns: { re: 0, im: 0 },
  complexPolar: false,
  lastComplexValue: { re: 0, im: 0 },
  vars: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, x: 0, y: 0 },

  justEvaluated: false,
  hasError: false,
  errorMessage: "Math ERROR",
  lastResultValue: 0,

  history: [],
  historyCursor: -1,

  baseN: { base: 10, expr: "0", value: 0 },

  eqn: {
    type: "quad",
    fields: ["1", "-3", "2"],
    activeField: 0,
    solutions: [],
  },

  table: {
    fExpr: "x^2",
    gExpr: "",
    start: "-2",
    end: "2",
    step: "1",
    activeField: 0,
    scroll: 0,
    rows: [],
  },

  stat: {
    data: [],
    input: "",
  },
};

function savePersistentState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        angleMode: state.angleMode,
        memory: state.memory,
        vars: state.vars,
        history: state.history.slice(0, 50),
      })
    );
  } catch (_) {
    // Ignore storage errors in sandboxed/private environments
  }
}

function loadPersistentState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (["DEG", "RAD", "GRAD"].includes(saved.angleMode)) state.angleMode = saved.angleMode;
    if (typeof saved.memory === "number" && Number.isFinite(saved.memory)) state.memory = saved.memory;
    if (saved.vars && typeof saved.vars === "object") {
      for (const k of VAR_NAMES) {
        if (typeof saved.vars[k] === "number" && Number.isFinite(saved.vars[k])) state.vars[k] = saved.vars[k];
      }
    }
    if (Array.isArray(saved.history)) {
      state.history = saved.history.filter((h) => h && typeof h.expr === "string" && typeof h.value === "number");
    }
  } catch (_) {
    // Ignore malformed saved state
  }
}

/* -------------------------------------------------------------------------
   6. DOM REFERENCES & HELPERS
   ------------------------------------------------------------------------- */

const el = {
  calculator: document.getElementById("calculator"),
  screenMain: document.getElementById("screenMain"),
  lcdOverlay: document.getElementById("lcdOverlay"),
  lcdToast: document.getElementById("lcdToast"),
  exprDisplay: document.getElementById("exprDisplay"),
  subDisplay: document.getElementById("subDisplay"),
  resultDisplay: document.getElementById("resultDisplay"),

  indShift: document.getElementById("ind-shift"),
  indAlpha: document.getElementById("ind-alpha"),
  indHyp: document.getElementById("ind-hyp"),
  indSto: document.getElementById("ind-sto"),
  indM: document.getElementById("ind-m"),
  indApp: document.getElementById("ind-app"),
  indMode: document.getElementById("ind-mode"),
  indSd: document.getElementById("ind-sd"),

  historyPanel: document.getElementById("historyPanel"),
  historyList: document.getElementById("historyList"),
  historyToggle: document.getElementById("historyToggle"),
  clearHistory: document.getElementById("clearHistory"),

  varsPanel: document.getElementById("varsPanel"),
  varsList: document.getElementById("varsList"),
  varsToggle: document.getElementById("varsToggle"),
  clearVars: document.getElementById("clearVars"),

  helpPanel: document.getElementById("helpPanel"),
  helpToggle: document.getElementById("helpToggle"),
};

let toastTimer = null;
function showToast(msg) {
  if (!el.lcdToast) return;
  el.lcdToast.textContent = msg;
  el.lcdToast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.lcdToast.classList.remove("show"), 1300);
}

function ctx() {
  return {
    angleMode: state.angleMode,
    ans: state.ans,
    preAns: state.preAns,
    memory: state.memory,
    complexAns: state.complexAns,
    vars: state.vars,
  };
}

// Ordered longest-first so DEL removes function tokens atomically.
const ATOMIC_TOKENS = [
  "asinh(", "acosh(", "atanh(", "asin(", "acos(", "atan(",
  "sinh(", "cosh(", "tanh(", "sin(", "cos(", "tan(",
  "RanInt(", "integ(", "deriv(", "floor(", "round(", "ceil(",
  "sqrt(", "cbrt(", "conj(", "PreAns", "nPr(", "nCr(",
  "gcd(", "lcm(", "mod(", "Pol(", "Rec(", "sum(",
  "arg(", "abs(", "exp(", "log(", "ln(", "Re(", "Im(",
  "×10^", "ˣ√(", " mod ", "Ran#", "Ans",
];

function insertAtCursor(str) {
  state.expr = state.expr.slice(0, state.cursor) + str + state.expr.slice(state.cursor);
  state.cursor += str.length;
}

function deleteTokenBeforeCursor() {
  if (state.cursor <= 0) return;
  const before = state.expr.slice(0, state.cursor);
  for (const tok of ATOMIC_TOKENS) {
    if (before.endsWith(tok)) {
      state.expr = before.slice(0, before.length - tok.length) + state.expr.slice(state.cursor);
      state.cursor -= tok.length;
      return;
    }
  }
  state.expr = before.slice(0, -1) + state.expr.slice(state.cursor);
  state.cursor -= 1;
}

function startFreshIfNeeded(isOperator) {
  if (!state.justEvaluated) return;
  if (isOperator && !state.hasError) {
    state.expr = "Ans";
    state.cursor = state.expr.length;
  } else {
    state.expr = "";
    state.cursor = 0;
  }
  state.subText = "";
  state.justEvaluated = false;
  state.hasError = false;
}

function livePreview() {
  if (!state.expr.trim()) return null;
  if (state.expr.includes("Ran#") || state.expr.includes("RanInt(")) return null;
  try {
    if (state.app === "CMPLX") return ComplexEngine.evaluate(state.expr, ctx());
    return CalcEngine.evaluate(state.expr, ctx());
  } catch (_) {
    return null;
  }
}

/* -------------------------------------------------------------------------
   7. CATALOG & HOME MENU DATA
   ------------------------------------------------------------------------- */

const CATALOG_ITEMS = [
  { label: "∫(expr, a, b)", insert: "integ(", hint: "Definite integral (in x)" },
  { label: "d/dx(expr, a)", insert: "deriv(", hint: "Derivative at x=a" },
  { label: "Σ(expr, a, b)", insert: "sum(", hint: "Summation over x" },
  { label: "nCr(n, r)", insert: "nCr(", hint: "Combinations" },
  { label: "nPr(n, r)", insert: "nPr(", hint: "Permutations" },
  { label: "gcd(a, b)", insert: "gcd(", hint: "Greatest common divisor" },
  { label: "lcm(a, b)", insert: "lcm(", hint: "Least common multiple" },
  { label: "mod(a, b)", insert: "mod(", hint: "Euclidean remainder" },
  { label: "Pol(x, y)", insert: "Pol(", hint: "Rectangular → Polar" },
  { label: "Rec(r, θ)", insert: "Rec(", hint: "Polar → Rectangular" },
  { label: "Ran#", insert: "Ran#", hint: "Random [0, 1)" },
  { label: "RanInt(a, b)", insert: "RanInt(", hint: "Random integer [a, b]" },
  { label: "round(x, d)", insert: "round(", hint: "Round to d decimals" },
  { label: "floor(x)", insert: "floor(", hint: "Floor integer" },
  { label: "ceil(x)", insert: "ceil(", hint: "Ceiling integer" },
  { label: "abs(x)", insert: "abs(", hint: "Absolute value / |z|" },
  { label: "arg(z)", insert: "arg(", hint: "Complex argument" },
  { label: "conj(z)", insert: "conj(", hint: "Complex conjugate" },
  ...CalcEngine.PHYS_CONSTS.map((c) => ({
    label: `${c.symbol} (${c.name})`,
    insert: formatPlainNumber(c.value),
    hint: c.unit,
  })),
];

const HOME_APPS = [
  { id: "CALC", num: "1", title: "Calculate" },
  { id: "CMPLX", num: "2", title: "Complex" },
  { id: "BASE-N", num: "3", title: "Base-N" },
  { id: "EQN", num: "4", title: "Equation" },
  { id: "TABLE", num: "5", title: "Table" },
  { id: "STAT", num: "6", title: "Statistics" },
];

/* -------------------------------------------------------------------------
   8. RENDERING (Main Screen, LCD Overlays, Companion Drawers)
   ------------------------------------------------------------------------- */

function formatFormattedResult(val) {
  switch (state.formatMode) {
    case "FRAC":
      return formatFractionHTML(val, false) || formatNumber(val);
    case "IMPR":
      return formatFractionHTML(val, true) || formatNumber(val);
    case "ENG":
      return formatEngineeringHTML(val);
    case "DMS":
      return escapeHtml(formatDMS(val));
    default:
      return formatNumber(val);
  }
}

function renderOverlay() {
  if (state.overlay === "HOME") {
    el.lcdOverlay.hidden = false;
    el.screenMain.style.display = "none";
    el.lcdOverlay.innerHTML = `
      <div class="lcd-title"><span>HOME — Select App</span><span class="lcd-hint">1–6 / Arrows / EXE</span></div>
      <div class="home-grid">
        ${HOME_APPS.map((a, idx) => `
          <button type="button" class="home-item ${idx === state.overlayIndex ? "selected" : ""}" data-home-app="${a.id}">
            <span class="home-num">${a.num}</span>
            <span>${a.title}</span>
          </button>
        `).join("")}
      </div>`;
    el.lcdOverlay.querySelectorAll("[data-home-app]").forEach((btn) => {
      btn.addEventListener("click", () => switchApp(btn.dataset.homeApp));
    });
    return true;
  }

  if (state.overlay === "CATALOG") {
    el.lcdOverlay.hidden = false;
    el.screenMain.style.display = "none";
    const start = Math.max(0, Math.min(state.overlayIndex - 2, CATALOG_ITEMS.length - 5));
    const slice = CATALOG_ITEMS.slice(start, start + 5);
    el.lcdOverlay.innerHTML = `
      <div class="lcd-title"><span>CATALOG (${state.overlayIndex + 1}/${CATALOG_ITEMS.length})</span><span class="lcd-hint">▲▼ / EXE / AC</span></div>
      <div class="lcd-list">
        ${slice.map((item, i) => {
          const realIdx = start + i;
          return `<div class="lcd-row ${realIdx === state.overlayIndex ? "selected" : ""}" data-cat-idx="${realIdx}">
            <span>${escapeHtml(item.label)}</span>
            <span class="lcd-meta">${escapeHtml(item.hint)}</span>
          </div>`;
        }).join("")}
      </div>`;
    el.lcdOverlay.querySelectorAll("[data-cat-idx]").forEach((row) => {
      row.addEventListener("click", () => selectCatalogItem(Number(row.dataset.catIdx)));
    });
    return true;
  }

  if (state.app === "BASE-N") {
    el.lcdOverlay.hidden = false;
    el.screenMain.style.display = "none";
    const v = state.baseN.value | 0;
    const unsigned = v >>> 0;
    const bases = [
      { b: 10, label: "DEC", text: String(v) },
      { b: 16, label: "HEX", text: unsigned.toString(16).toUpperCase() },
      { b: 2, label: "BIN", text: unsigned.toString(2) },
      { b: 8, label: "OCT", text: unsigned.toString(8) },
    ];
    el.lcdOverlay.innerHTML = `
      <div class="lcd-title"><span>BASE-N (${baseLabel(state.baseN.base)} input)</span><span class="lcd-hint">${escapeHtml(state.baseN.expr)}</span></div>
      <div class="basen-grid">
        ${bases.map((item) => `
          <span class="basen-tag ${state.baseN.base === item.b ? "active" : ""}" data-set-base="${item.b}">${item.label}</span>
          <span class="basen-val">${escapeHtml(item.text)}</span>
        `).join("")}
      </div>`;
    el.lcdOverlay.querySelectorAll("[data-set-base]").forEach((tag) => {
      tag.addEventListener("click", () => {
        state.baseN.base = Number(tag.dataset.setBase);
        state.baseN.expr = (state.baseN.value | 0) === 0 ? "0" : (state.baseN.base === 10 ? String(state.baseN.value | 0) : (state.baseN.value >>> 0).toString(state.baseN.base).toUpperCase());
        render();
      });
    });
    return true;
  }

  if (state.app === "EQN") {
    el.lcdOverlay.hidden = false;
    el.screenMain.style.display = "none";
    const names = eqnFieldNames(state.eqn.type);
    el.lcdOverlay.innerHTML = `
      <div class="lcd-title"><span>EQUATION SOLVER</span><span class="lcd-hint">◀▶ field • EXE solve</span></div>
      <div class="eqn-tabs">
        ${[
          ["quad", "ax²+bx+c"],
          ["cubic", "ax³+..+d"],
          ["lin2", "2×2"],
          ["lin3", "3×3"],
        ].map(([t, lbl]) => `<button type="button" class="eqn-tab ${state.eqn.type === t ? "active" : ""}" data-eqn-type="${t}">${lbl}</button>`).join("")}
      </div>
      <div class="eqn-fields">
        ${names.map((nm, idx) => `
          <span class="eqn-field ${idx === state.eqn.activeField ? "active" : ""}" data-eqn-idx="${idx}">
            <strong>${nm}=</strong>${escapeHtml(state.eqn.fields[idx] || "0")}
          </span>
        `).join("")}
      </div>
      <div class="eqn-solutions">
        ${state.eqn.solutions.length ? state.eqn.solutions.map((s) => `<div>${escapeHtml(s)}</div>`).join("") : `<div class="lcd-hint">Enter coefficients &amp; press EXE</div>`}
      </div>`;
    el.lcdOverlay.querySelectorAll("[data-eqn-type]").forEach((b) => {
      b.addEventListener("click", () => setEqnType(b.dataset.eqnType));
    });
    el.lcdOverlay.querySelectorAll("[data-eqn-idx]").forEach((f) => {
      f.addEventListener("click", () => { state.eqn.activeField = Number(f.dataset.eqnIdx); render(); });
    });
    return true;
  }

  if (state.app === "TABLE") {
    el.lcdOverlay.hidden = false;
    el.screenMain.style.display = "none";
    const t = state.table;
    const fields = [
      { label: "f(x)", val: t.fExpr },
      { label: "g(x)", val: t.gExpr || "—" },
      { label: "Start", val: t.start },
      { label: "End", val: t.end },
      { label: "Step", val: t.step },
    ];
    const slice = t.rows.slice(t.scroll, t.scroll + 4);
    el.lcdOverlay.innerHTML = `
      <div class="lcd-title"><span>TABLE</span><span class="lcd-hint">▲▼ scroll • EXE build</span></div>
      <div class="eqn-fields">
        ${fields.map((f, idx) => `
          <span class="eqn-field ${t.activeField === idx ? "active" : ""}" data-tbl-idx="${idx}">
            <strong>${f.label}:</strong>${escapeHtml(f.val)}
          </span>
        `).join("")}
      </div>
      <table class="lcd-table">
        <thead><tr><th>x</th><th>f(x)</th>${t.gExpr ? "<th>g(x)</th>" : ""}</tr></thead>
        <tbody>
          ${slice.map((r) => `<tr><td>${escapeHtml(r.x)}</td><td>${escapeHtml(r.fx)}</td>${t.gExpr ? `<td>${escapeHtml(r.gx)}</td>` : ""}</tr>`).join("")}
        </tbody>
      </table>`;
    el.lcdOverlay.querySelectorAll("[data-tbl-idx]").forEach((f) => {
      f.addEventListener("click", () => { state.table.activeField = Number(f.dataset.tblIdx); render(); });
    });
    return true;
  }

  if (state.app === "STAT") {
    el.lcdOverlay.hidden = false;
    el.screenMain.style.display = "none";
    const st = Solvers.stats1Var(state.stat.data);
    el.lcdOverlay.innerHTML = `
      <div class="lcd-title"><span>1-VAR STAT (n=${state.stat.data.length})</span><span class="lcd-hint">Add: [${escapeHtml(state.stat.input || "_")}] + EXE</span></div>
      ${st ? `
        <div class="stat-summary">
          <span>x̄=${escapeHtml(formatPlainNumber(st.mean))}</span>
          <span>Σx=${escapeHtml(formatPlainNumber(st.sum))}</span>
          <span>σx=${escapeHtml(formatPlainNumber(st.sigma))}</span>
          <span>sx=${escapeHtml(formatPlainNumber(st.s))}</span>
          <span>Med=${escapeHtml(formatPlainNumber(st.med))}</span>
          <span>min/max=${escapeHtml(formatPlainNumber(st.min))}/${escapeHtml(formatPlainNumber(st.max))}</span>
        </div>
      ` : `<div class="lcd-hint">Type a number &amp; press EXE to add data. DEL removes last.</div>`}
    `;
    return true;
  }

  el.lcdOverlay.hidden = true;
  el.screenMain.style.display = "flex";
  return false;
}

function baseLabel(b) {
  return b === 16 ? "HEX" : b === 2 ? "BIN" : b === 8 ? "OCT" : "DEC";
}

function render() {
  el.indShift.classList.toggle("active", state.shiftActive);
  el.indAlpha.classList.toggle("active", state.alphaActive);
  el.indHyp.classList.toggle("active", state.hypActive);
  el.indSto.classList.toggle("active", state.stoPending);
  el.indM.classList.toggle("active", state.memory !== 0);
  el.indApp.textContent = state.app;
  el.indMode.textContent = state.angleMode;

  if (state.app === "CMPLX") {
    el.indSd.textContent = state.complexPolar ? "r∠θ" : "a+bi";
    el.indSd.classList.toggle("active", state.complexPolar);
  } else if (state.app === "BASE-N") {
    el.indSd.textContent = baseLabel(state.baseN.base);
    el.indSd.classList.toggle("active", state.baseN.base !== 10);
  } else {
    const labelMap = { DEC: "DEC", FRAC: "a b/c", IMPR: "d/c", ENG: "ENG", DMS: "° ' \"" };
    el.indSd.textContent = labelMap[state.formatMode] || "DEC";
    el.indSd.classList.toggle("active", state.formatMode !== "DEC");
  }

  el.calculator.classList.toggle("shift-on", state.shiftActive);
  el.calculator.classList.toggle("alpha-on", state.alphaActive);

  if (!renderOverlay()) {
    const before = escapeHtml(state.expr.slice(0, state.cursor));
    const after = escapeHtml(state.expr.slice(state.cursor));
    el.exprDisplay.innerHTML = `${before}<span class="caret"></span>${after}`;
    el.exprDisplay.scrollLeft = el.exprDisplay.scrollWidth;
    el.subDisplay.textContent = state.justEvaluated ? state.subText : "";

    el.resultDisplay.classList.remove("error");
    if (state.justEvaluated) {
      el.resultDisplay.classList.remove("preview");
      if (state.hasError) {
        el.resultDisplay.classList.add("error");
        el.resultDisplay.textContent = state.errorMessage || "Math ERROR";
      } else if (state.app === "CMPLX") {
        el.resultDisplay.textContent = ComplexEngine.format(state.lastComplexValue, state.complexPolar, state.angleMode);
      } else {
        el.resultDisplay.innerHTML = formatFormattedResult(state.lastResultValue);
      }
    } else {
      const preview = livePreview();
      el.resultDisplay.classList.add("preview");
      if (state.expr.trim() === "") {
        el.resultDisplay.classList.remove("preview");
        el.resultDisplay.textContent = "0";
      } else if (preview === null) {
        el.resultDisplay.innerHTML = "&nbsp;";
      } else if (state.app === "CMPLX") {
        el.resultDisplay.textContent = "= " + ComplexEngine.format(preview, state.complexPolar, state.angleMode);
      } else {
        el.resultDisplay.innerHTML = "= " + formatNumber(preview);
      }
    }
  }

  renderVarsPanel();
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
    const valHtml = item.complex
      ? escapeHtml(ComplexEngine.format(item.complex, false, state.angleMode))
      : formatNumber(item.value);
    li.innerHTML = `<span class="h-expr">${escapeHtml(item.expr)}</span><span class="h-eq">=</span><span class="h-val">${valHtml}</span>`;
    li.addEventListener("click", () => {
      if (state.justEvaluated) {
        state.expr = "";
        state.cursor = 0;
        state.justEvaluated = false;
        state.hasError = false;
      }
      const plain = item.complex
        ? ComplexEngine.format(item.complex, false, state.angleMode)
        : formatPlainNumber(item.value);
      insertAtCursor(plain);
      render();
    });
    el.historyList.appendChild(li);
  }
}

function renderVarsPanel() {
  if (!el.varsList) return;
  const rows = [
    { name: "Ans", val: state.ans, readonly: true },
    { name: "PreAns", val: state.preAns, readonly: true },
    { name: "M", val: state.memory, readonly: false },
    ...VAR_NAMES.map((k) => ({ name: k, val: state.vars[k], readonly: false })),
  ];
  el.varsList.innerHTML = rows.map((r) => `
    <div class="var-row">
      <span class="var-name">${r.name}</span>
      <span class="var-val">${escapeHtml(formatPlainNumber(r.val))}</span>
      <button type="button" class="var-act" data-var-insert="${r.name}">Insert</button>
      ${r.readonly ? "" : `<button type="button" class="var-act" data-var-sto="${r.name}">STO</button>`}
    </div>
  `).join("");

  el.varsList.querySelectorAll("[data-var-insert]").forEach((b) => {
    b.addEventListener("click", () => {
      if (state.overlay) state.overlay = null;
      startFreshIfNeeded(false);
      insertAtCursor(b.dataset.varInsert);
      render();
    });
  });
  el.varsList.querySelectorAll("[data-var-sto]").forEach((b) => {
    b.addEventListener("click", () => storeToVariable(b.dataset.varSto));
  });
}

/* -------------------------------------------------------------------------
   9. APP WORKFLOWS & EVALUATION
   ------------------------------------------------------------------------- */

function pushHistory(expr, value, complex = null) {
  if (!expr || !expr.trim()) return;
  state.history.unshift({ expr, value, complex });
  if (state.history.length > 50) state.history.pop();
  state.historyCursor = -1;
  renderHistory();
  savePersistentState();
}

function doEquals() {
  if (state.overlay === "HOME") {
    switchApp(HOME_APPS[state.overlayIndex].id);
    return;
  }
  if (state.overlay === "CATALOG") {
    selectCatalogItem(state.overlayIndex);
    return;
  }
  if (state.app === "BASE-N") {
    evaluateBaseN();
    return;
  }
  if (state.app === "EQN") {
    advanceOrSolveEqn();
    return;
  }
  if (state.app === "TABLE") {
    buildTable();
    return;
  }
  if (state.app === "STAT") {
    commitStatInput();
    return;
  }

  try {
    if (state.app === "CMPLX") {
      const z = ComplexEngine.evaluate(state.expr, ctx());
      state.complexAns = z;
      state.lastComplexValue = z;
      state.preAns = state.ans;
      if (z.im === 0) state.ans = z.re;
      state.subText = "";
      state.hasError = false;
      pushHistory(state.expr, z.im === 0 ? z.re : ComplexEngine.abs(z), z);
    } else {
      const res = CalcEngine.evaluateRich(state.expr, ctx());
      state.preAns = state.ans;
      state.ans = res.value;
      state.lastResultValue = res.value;
      state.subText = res.subText || "";
      if (res.assignVars) {
        Object.assign(state.vars, res.assignVars);
        savePersistentState();
      }
      state.hasError = false;
      pushHistory(state.expr, res.value);
    }
  } catch (e) {
    state.hasError = true;
    state.subText = "";
    state.errorMessage = e && e.message ? e.message : "Math ERROR";
  }
  state.justEvaluated = true;
  render();
}

function getCurrentValue() {
  if (state.justEvaluated) {
    if (state.hasError) throw new Error(state.errorMessage || "Math ERROR");
    return state.lastResultValue;
  }
  if (!state.expr.trim()) return state.ans;
  return CalcEngine.evaluate(state.expr, ctx());
}

function storeToVariable(name) {
  try {
    const val = getCurrentValue();
    if (name === "M") state.memory = val;
    else state.vars[name] = val;
    state.stoPending = false;
    state.shiftActive = false;
    state.alphaActive = false;
    savePersistentState();
    showToast(`STO → ${name}`);
    render();
  } catch (e) {
    state.hasError = true;
    state.errorMessage = e.message || "Math ERROR";
    state.justEvaluated = true;
    state.stoPending = false;
    render();
  }
}

function switchApp(appId) {
  state.app = appId;
  state.overlay = null;
  state.justEvaluated = false;
  state.hasError = false;
  state.shiftActive = false;
  state.alphaActive = false;
  state.hypActive = false;
  state.stoPending = false;
  if (appId === "EQN" && state.eqn.solutions.length === 0) solveEqn();
  if (appId === "TABLE" && state.table.rows.length === 0) buildTable();
  render();
}

function selectCatalogItem(idx) {
  const item = CATALOG_ITEMS[idx];
  if (!item) return;
  state.overlay = null;
  if (state.app === "TABLE") {
    insertIntoTableField(item.insert);
  } else {
    startFreshIfNeeded(false);
    insertAtCursor(item.insert);
  }
  render();
}

/* ---- BASE-N helpers ---- */
function evaluateBaseN() {
  const raw = state.baseN.expr.trim() || "0";
  const parsed = parseInt(raw, state.baseN.base);
  if (Number.isNaN(parsed)) {
    state.baseN.value = 0;
    state.baseN.expr = "0";
  } else {
    state.baseN.value = parsed | 0;
  }
  render();
}

function inputBaseNChar(ch) {
  const validByBase = {
    2: /^[01]$/,
    8: /^[0-7]$/,
    10: /^[0-9-]$/,
    16: /^[0-9A-Fa-f]$/,
  };
  if (!validByBase[state.baseN.base].test(ch)) return;
  const upper = ch.toUpperCase();
  if (state.baseN.expr === "0" && upper !== "-") state.baseN.expr = upper;
  else state.baseN.expr += upper;
  evaluateBaseN();
}

/* ---- EQN helpers ---- */
function eqnFieldNames(type) {
  if (type === "quad") return ["a", "b", "c"];
  if (type === "cubic") return ["a", "b", "c", "d"];
  if (type === "lin2") return ["a₁", "b₁", "c₁", "a₂", "b₂", "c₂"];
  return ["a₁", "b₁", "c₁", "d₁", "a₂", "b₂", "c₂", "d₂", "a₃", "b₃", "c₃", "d₃"];
}

function setEqnType(type) {
  state.eqn.type = type;
  const defaults = {
    quad: ["1", "-3", "2"],
    cubic: ["1", "-6", "11", "-6"],
    lin2: ["1", "1", "5", "2", "-1", "1"],
    lin3: ["1", "1", "1", "6", "0", "2", "5", "-4", "2", "5", "-1", "27"],
  };
  state.eqn.fields = defaults[type].slice();
  state.eqn.activeField = 0;
  solveEqn();
  render();
}

function solveEqn() {
  const vals = state.eqn.fields.map((s) => {
    try { return CalcEngine.evaluate(s || "0", ctx()); }
    catch (_) { return NaN; }
  });
  if (vals.some((v) => !Number.isFinite(v))) {
    state.eqn.solutions = ["Syntax ERROR"];
    return;
  }
  if (state.eqn.type === "quad") state.eqn.solutions = Solvers.solveQuadratic(vals[0], vals[1], vals[2]);
  else if (state.eqn.type === "cubic") state.eqn.solutions = Solvers.solveCubic(vals[0], vals[1], vals[2], vals[3]);
  else if (state.eqn.type === "lin2") {
    state.eqn.solutions = Solvers.solveLinear([vals.slice(0, 3), vals.slice(3, 6)]);
  } else {
    state.eqn.solutions = Solvers.solveLinear([vals.slice(0, 4), vals.slice(4, 8), vals.slice(8, 12)]);
  }
}

function advanceOrSolveEqn() {
  solveEqn();
  const len = eqnFieldNames(state.eqn.type).length;
  state.eqn.activeField = (state.eqn.activeField + 1) % len;
  render();
}

/* ---- TABLE helpers ---- */
function buildTable() {
  const t = state.table;
  let start, end, step;
  try {
    start = CalcEngine.evaluate(t.start || "0", ctx());
    end = CalcEngine.evaluate(t.end || "0", ctx());
    step = CalcEngine.evaluate(t.step || "1", ctx());
  } catch (_) {
    t.rows = [{ x: "ERR", fx: "Invalid range", gx: "" }];
    render();
    return;
  }
  if (step === 0 || (end - start) / step < 0) {
    t.rows = [{ x: "ERR", fx: "Bad step", gx: "" }];
    render();
    return;
  }
  const rows = [];
  for (let i = 0; i < 200; i++) {
    const xv = start + i * step;
    if ((step > 0 && xv > end + 1e-10) || (step < 0 && xv < end - 1e-10)) break;
    const localCtx = { ...ctx(), vars: { ...state.vars, x: xv } };
    let fx = "ERR", gx = "";
    try { fx = formatPlainNumber(CalcEngine.evaluate(t.fExpr || "0", localCtx)); } catch (_) {}
    if (t.gExpr.trim()) {
      try { gx = formatPlainNumber(CalcEngine.evaluate(t.gExpr, localCtx)); } catch (_) { gx = "ERR"; }
    }
    rows.push({ x: formatPlainNumber(xv), fx, gx });
  }
  t.rows = rows;
  t.scroll = 0;
  render();
}

function insertIntoTableField(str) {
  const keys = ["fExpr", "gExpr", "start", "end", "step"];
  const key = keys[state.table.activeField] || "fExpr";
  state.table[key] += str;
}

/* ---- STAT helpers ---- */
function commitStatInput() {
  const raw = state.stat.input.trim();
  if (!raw) return;
  try {
    const v = CalcEngine.evaluate(raw, ctx());
    state.stat.data.push(v);
    state.stat.input = "";
  } catch (_) {
    showToast("Invalid number");
  }
  render();
}

/* -------------------------------------------------------------------------
   10. UNIFIED ACTION DISPATCH
   ------------------------------------------------------------------------- */

const MODES = ["DEG", "RAD", "GRAD"];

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

function isOperatorClass(action) {
  return ["add", "sub", "mul", "div", "pow", "pow2", "recip", "percent", "fact"].includes(action);
}

function toggleDrawer(panelEl, toggleBtn) {
  const willOpen = !panelEl.classList.contains("open");
  [el.historyPanel, el.varsPanel, el.helpPanel].forEach((p) => p && p.classList.remove("open"));
  [el.historyToggle, el.varsToggle, el.helpToggle].forEach((b) => b && b.classList.remove("active"));
  if (willOpen) {
    panelEl.classList.add("open");
    if (toggleBtn) toggleBtn.classList.add("active");
  }
}

function handleAction(action, payload) {
  if (state.stoPending && action !== "shift" && action !== "alpha" && action !== "ac") {
    if (action === "mplus") { storeToVariable("M"); return; }
  }

  // Handle overlay navigation first
  if (state.overlay === "HOME") {
    if (action === "digit" && /^[1-6]$/.test(payload)) {
      switchApp(HOME_APPS[Number(payload) - 1].id);
      return;
    }
    if (action === "left" || action === "up") {
      state.overlayIndex = (state.overlayIndex + HOME_APPS.length - 1) % HOME_APPS.length;
      render();
      return;
    }
    if (action === "right" || action === "down") {
      state.overlayIndex = (state.overlayIndex + 1) % HOME_APPS.length;
      render();
      return;
    }
    if (action === "equals") {
      switchApp(HOME_APPS[state.overlayIndex].id);
      return;
    }
    if (action === "ac" || action === "home") {
      state.overlay = null;
      render();
      return;
    }
  }

  if (state.overlay === "CATALOG") {
    if (action === "up") {
      state.overlayIndex = (state.overlayIndex + CATALOG_ITEMS.length - 1) % CATALOG_ITEMS.length;
      render();
      return;
    }
    if (action === "down") {
      state.overlayIndex = (state.overlayIndex + 1) % CATALOG_ITEMS.length;
      render();
      return;
    }
    if (action === "equals") {
      selectCatalogItem(state.overlayIndex);
      return;
    }
    if (action === "ac" || action === "catalog") {
      state.overlay = null;
      render();
      return;
    }
  }

  // App-specific routing for BASE-N / EQN / TABLE / STAT
  if (state.app === "BASE-N" && !["shift", "alpha", "home", "ac", "del", "sd", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
    if (action === "digit") { inputBaseNChar(payload); return; }
    if (state.baseN.base === 16 && ["recip", "pow2", "sqrt", "pow", "log", "hyp"].includes(action)) {
      const hexMap = { recip: "A", pow2: "B", sqrt: "C", pow: "D", log: "E", hyp: "F" };
      inputBaseNChar(hexMap[action]);
      return;
    }
    if (action === "sub") { inputBaseNChar("-"); return; }
    if (action === "equals") { evaluateBaseN(); return; }
  }

  if (state.app === "EQN" && !["shift", "alpha", "home", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
    const names = eqnFieldNames(state.eqn.type);
    if (action === "left") { state.eqn.activeField = (state.eqn.activeField + names.length - 1) % names.length; render(); return; }
    if (action === "right") { state.eqn.activeField = (state.eqn.activeField + 1) % names.length; render(); return; }
    if (action === "del") {
      const idx = state.eqn.activeField;
      state.eqn.fields[idx] = (state.eqn.fields[idx] || "").slice(0, -1);
      render();
      return;
    }
    if (action === "digit" || action === "dot" || action === "sub") {
      const ch = action === "digit" ? payload : action === "dot" ? "." : "-";
      const idx = state.eqn.activeField;
      state.eqn.fields[idx] = (state.eqn.fields[idx] || "") + ch;
      render();
      return;
    }
    if (action === "equals") { advanceOrSolveEqn(); return; }
  }

  if (state.app === "TABLE" && !["shift", "alpha", "home", "catalog", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
    const keys = ["fExpr", "gExpr", "start", "end", "step"];
    if (action === "up") { state.table.scroll = Math.max(0, state.table.scroll - 1); render(); return; }
    if (action === "down") { state.table.scroll = Math.min(Math.max(0, state.table.rows.length - 4), state.table.scroll + 1); render(); return; }
    if (action === "left") { state.table.activeField = (state.table.activeField + 4) % 5; render(); return; }
    if (action === "right") { state.table.activeField = (state.table.activeField + 1) % 5; render(); return; }
    if (action === "del") {
      const k = keys[state.table.activeField];
      state.table[k] = state.table[k].slice(0, -1);
      render();
      return;
    }
    if (action === "equals") { buildTable(); return; }
  }

  if (state.app === "STAT" && !["shift", "alpha", "home", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
    if (action === "digit" || action === "dot" || action === "sub") {
      state.stat.input += action === "digit" ? payload : action === "dot" ? "." : "-";
      render();
      return;
    }
    if (action === "del") {
      if (state.stat.input.length > 0) state.stat.input = state.stat.input.slice(0, -1);
      else state.stat.data.pop();
      render();
      return;
    }
    if (action === "equals") { commitStatInput(); return; }
  }

  // Standard global & CALC/CMPLX actions
  switch (action) {
    case "shift":
      state.shiftActive = !state.shiftActive;
      if (state.shiftActive) state.alphaActive = false;
      render();
      return;
    case "alpha":
      state.alphaActive = !state.alphaActive;
      if (state.alphaActive) state.shiftActive = false;
      render();
      return;
    case "home":
      state.overlay = state.overlay === "HOME" ? null : "HOME";
      state.overlayIndex = Math.max(0, APPS.indexOf(state.app));
      state.shiftActive = false;
      state.alphaActive = false;
      render();
      return;
    case "catalog":
      state.overlay = state.overlay === "CATALOG" ? null : "CATALOG";
      state.overlayIndex = 0;
      state.shiftActive = false;
      state.alphaActive = false;
      render();
      return;
    case "hyp":
      state.hypActive = !state.hypActive;
      state.shiftActive = false;
      render();
      return;
    case "mode":
      if (state.shiftActive) {
        state.formatMode = "ENG";
        state.showFraction = false;
        state.shiftActive = false;
      } else {
        const idx = MODES.indexOf(state.angleMode);
        state.angleMode = MODES[(idx + 1) % MODES.length];
        savePersistentState();
      }
      render();
      return;
    case "eng":
      state.formatMode = "ENG";
      state.showFraction = false;
      state.shiftActive = false;
      render();
      return;
    case "mplus":
      try {
        const v = getCurrentValue();
        if (state.shiftActive) {
          state.memory = v;
          showToast("STO → M");
        } else {
          state.memory += v;
          showToast("M+");
        }
        state.shiftActive = false;
        savePersistentState();
      } catch (e) {
        state.hasError = true;
        state.errorMessage = e.message || "Math ERROR";
        state.justEvaluated = true;
      }
      render();
      return;
    case "mminus":
      if (state.shiftActive) {
        state.shiftActive = false;
        toggleDrawer(el.varsPanel, el.varsToggle);
        render();
        return;
      }
      try {
        state.memory -= getCurrentValue();
        savePersistentState();
        showToast("M−");
      } catch (e) {
        state.hasError = true;
        state.errorMessage = e.message || "Math ERROR";
        state.justEvaluated = true;
      }
      render();
      return;
    case "mclear":
      state.memory = 0;
      state.shiftActive = false;
      savePersistentState();
      showToast("M Cleared");
      render();
      return;
    case "left":
      if (state.justEvaluated) {
        state.justEvaluated = false;
        state.hasError = false;
        state.cursor = state.shiftActive ? 0 : state.expr.length;
      } else {
        state.cursor = state.shiftActive ? 0 : Math.max(0, state.cursor - 1);
      }
      state.shiftActive = false;
      render();
      return;
    case "right":
      if (state.justEvaluated) {
        state.justEvaluated = false;
        state.hasError = false;
        state.cursor = state.shiftActive ? state.expr.length : 0;
      } else {
        state.cursor = state.shiftActive ? state.expr.length : Math.min(state.expr.length, state.cursor + 1);
      }
      state.shiftActive = false;
      render();
      return;
    case "up":
      if (state.history.length > 0) {
        state.historyCursor = Math.min(state.history.length - 1, state.historyCursor + 1);
        state.expr = state.history[state.historyCursor].expr;
        state.cursor = state.expr.length;
        state.justEvaluated = false;
        state.hasError = false;
        render();
      }
      return;
    case "down":
      if (state.historyCursor > 0) {
        state.historyCursor -= 1;
        state.expr = state.history[state.historyCursor].expr;
        state.cursor = state.expr.length;
        state.justEvaluated = false;
        state.hasError = false;
        render();
      } else if (state.historyCursor === 0) {
        state.historyCursor = -1;
        state.expr = "";
        state.cursor = 0;
        render();
      }
      return;
    case "del":
      if (state.app === "BASE-N") {
        state.baseN.expr = state.baseN.expr.length > 1 ? state.baseN.expr.slice(0, -1) : "0";
        evaluateBaseN();
        return;
      }
      if (state.justEvaluated) {
        state.expr = "";
        state.cursor = 0;
        state.subText = "";
        state.justEvaluated = false;
        state.hasError = false;
      } else {
        deleteTokenBeforeCursor();
      }
      state.shiftActive = false;
      render();
      return;
    case "ac":
      state.overlay = null;
      state.expr = "";
      state.cursor = 0;
      state.subText = "";
      state.justEvaluated = false;
      state.hasError = false;
      state.shiftActive = false;
      state.alphaActive = false;
      state.hypActive = false;
      state.stoPending = false;
      state.historyCursor = -1;
      if (state.app === "BASE-N") { state.baseN.expr = "0"; state.baseN.value = 0; }
      if (state.app === "STAT") {
        if (state.stat.input) state.stat.input = "";
        else state.stat.data = [];
      }
      if (state.app === "TABLE") {
        const keys = ["fExpr", "gExpr", "start", "end", "step"];
        state.table[keys[state.table.activeField]] = "";
      }
      render();
      return;
    case "sd":
      if (state.app === "CMPLX") {
        state.complexPolar = !state.complexPolar;
      } else if (state.app === "BASE-N") {
        const order = [10, 16, 2, 8];
        state.baseN.base = order[(order.indexOf(state.baseN.base) + 1) % order.length];
        state.baseN.expr = (state.baseN.value | 0) === 0 ? "0" : (state.baseN.base === 10 ? String(state.baseN.value | 0) : (state.baseN.value >>> 0).toString(state.baseN.base).toUpperCase());
      } else if (state.shiftActive) {
        state.formatMode = "DMS";
        state.showFraction = false;
      } else {
        const idx = FORMAT_MODES.indexOf(state.formatMode);
        state.formatMode = FORMAT_MODES[(idx + 1) % FORMAT_MODES.length];
        state.showFraction = state.formatMode === "FRAC" || state.formatMode === "IMPR";
      }
      state.shiftActive = false;
      render();
      return;
    case "historytoggle":
      toggleDrawer(el.historyPanel, el.historyToggle);
      return;
    case "varstoggle":
      toggleDrawer(el.varsPanel, el.varsToggle);
      return;
    case "helptoggle":
      toggleDrawer(el.helpPanel, el.helpToggle);
      return;
    case "equals":
      doEquals();
      state.shiftActive = false;
      state.alphaActive = false;
      state.hypActive = false;
      return;
  }

  // Insertion actions
  const insertPayload = payload;
  if (state.app === "TABLE") {
    if (action === "digit") insertIntoTableField(insertPayload);
    else if (action === "ans") insertIntoTableField("x");
    else if (action === "sin" || action === "cos" || action === "tan") {
      const fn = (state.shiftActive ? "a" : "") + action + (state.hypActive ? "h" : "") + "(";
      insertIntoTableField(fn);
    } else if (insertPayload) {
      insertIntoTableField(insertPayload);
    }
    state.shiftActive = false;
    state.alphaActive = false;
    render();
    return;
  }

  startFreshIfNeeded(isOperatorClass(action));

  switch (action) {
    case "digit":
      insertAtCursor(insertPayload);
      break;
    case "sin":
      trigAction("sin");
      break;
    case "cos":
      trigAction("cos");
      break;
    case "tan":
      trigAction("tan");
      break;
    case "mrecall":
      insertAtCursor("M");
      break;
    case "ans":
      insertAtCursor(state.shiftActive ? "PreAns" : "Ans");
      break;
    case "tenpow": {
      const before = state.expr.slice(0, state.cursor);
      const needsOne = before === "" || /[+\-×÷*/^(,]$/.test(before);
      insertAtCursor(state.shiftActive ? "π" : (needsOne ? "1×10^" : "×10^"));
      break;
    }
    default:
      if (insertPayload) insertAtCursor(insertPayload);
  }

  state.shiftActive = false;
  state.alphaActive = false;
  if (["sin", "cos", "tan"].includes(action)) state.hypActive = false;
  render();
}

/* -------------------------------------------------------------------------
   11. DOM WIRING & TACTILE KEYBOARD INTEGRATION
   ------------------------------------------------------------------------- */

function flashKeyButton(btn) {
  if (!btn) return;
  btn.classList.add("key-pressed");
  clearTimeout(btn._pressTimer);
  btn._pressTimer = setTimeout(() => btn.classList.remove("key-pressed"), 130);
}

function flashAction(action, digit) {
  const btn = [...document.querySelectorAll(".key")].find(
    (b) => b.dataset.action === action && (digit === undefined || b.dataset.digit === digit)
  );
  flashKeyButton(btn);
}

document.querySelectorAll(".key").forEach((btn) => {
  const action = btn.dataset.action;
  const insertText = btn.dataset.insert;
  const shiftInsert = btn.dataset.shiftInsert;
  const alphaInsert = btn.dataset.alphaInsert;
  const shiftAction = btn.dataset.shiftAction;

  btn.addEventListener("click", () => {
    btn.blur();

    // ALPHA layer takes priority when active (except modifier/system keys)
    if (state.alphaActive && alphaInsert !== undefined && !["shift", "alpha", "ac", "del", "home", "catalog"].includes(action)) {
      if (state.app === "TABLE") {
        insertIntoTableField(alphaInsert);
        state.alphaActive = false;
        render();
        return;
      }
      startFreshIfNeeded(false);
      insertAtCursor(alphaInsert);
      state.alphaActive = false;
      render();
      return;
    }

    if (action === "digit") {
      handleAction("digit", btn.dataset.digit);
      return;
    }

    if (action === "tenpow" && !state.shiftActive) {
      handleAction("tenpow");
      return;
    }

    if (insertText !== undefined) {
      if (state.app === "BASE-N" && state.baseN.base === 16 && ["recip", "pow2", "sqrt", "pow", "log"].includes(action)) {
        handleAction(action);
        return;
      }
      const text = state.shiftActive && shiftInsert !== undefined ? shiftInsert : insertText;
      if (state.app === "TABLE") {
        insertIntoTableField(text);
        state.shiftActive = false;
        render();
        return;
      }
      const treatAsOp =
        (!state.shiftActive && isOperatorClass(action)) ||
        (state.shiftActive && ["^3", "ˣ√(", " mod "].includes(shiftInsert));
      startFreshIfNeeded(treatAsOp);
      insertAtCursor(text);
      state.shiftActive = false;
      render();
      return;
    }

    handleAction(action, state.shiftActive && shiftAction ? shiftAction : undefined);
  });
});

// Interactive LCD badges
el.indApp.addEventListener("click", () => handleAction("home"));
el.indMode.addEventListener("click", () => handleAction("mode"));
el.indSd.addEventListener("click", () => handleAction("sd"));

// Click result to copy
el.resultDisplay.addEventListener("click", () => copyCurrentResult());

// Side drawer toggles
el.historyToggle.addEventListener("click", () => handleAction("historytoggle"));
if (el.varsToggle) el.varsToggle.addEventListener("click", () => handleAction("varstoggle"));
if (el.helpToggle) el.helpToggle.addEventListener("click", () => handleAction("helptoggle"));

el.clearHistory.addEventListener("click", (e) => {
  e.stopPropagation();
  state.history = [];
  state.historyCursor = -1;
  savePersistentState();
  renderHistory();
});

if (el.clearVars) {
  el.clearVars.addEventListener("click", (e) => {
    e.stopPropagation();
    state.memory = 0;
    for (const k of VAR_NAMES) state.vars[k] = 0;
    savePersistentState();
    render();
    showToast("Vars Reset");
  });
}

document.querySelectorAll("[data-close-drawer]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = document.getElementById(btn.dataset.closeDrawer);
    if (target) target.classList.remove("open");
    [el.historyToggle, el.varsToggle, el.helpToggle].forEach((b) => b && b.classList.remove("active"));
  });
});

function copyCurrentResult() {
  const txt = el.resultDisplay.textContent.replace(/^=\s*/, "").trim();
  if (!txt || txt === "Math ERROR" || txt === "Syntax ERROR") return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => showToast("COPIED")).catch(() => {});
  } else {
    showToast("COPIED");
  }
}

function pasteText(raw) {
  if (!raw) return;
  const clean = raw
    .trim()
    .replace(/\*/g, "×")
    .replace(/\//g, "÷")
    .replace(/\bpi\b/gi, "π")
    .replace(/\s+/g, "");
  if (!clean) return;
  startFreshIfNeeded(false);
  insertAtCursor(clean);
  render();
}

// Physical keyboard integration
document.addEventListener("keydown", (e) => {
  const tag = (e.target && e.target.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA") return;

  // Clipboard shortcuts (Ctrl/Cmd + C / V) — leave all other browser combos untouched
  if (e.ctrlKey || e.metaKey) {
    const lk = e.key.toLowerCase();
    if (lk === "c") {
      copyCurrentResult();
    } else if (lk === "v" && navigator.clipboard && navigator.clipboard.readText) {
      e.preventDefault();
      navigator.clipboard.readText().then(pasteText).catch(() => {});
    }
    return;
  }
  if (e.altKey) return;

  const k = e.key;

  // Function & System keys
  if (k === "F1" || k === "?") { e.preventDefault(); handleAction("helptoggle"); return; }
  if (k === "F2") { e.preventDefault(); flashAction("shift"); handleAction("shift"); return; }
  if (k === "F3") { e.preventDefault(); flashAction("catalog"); handleAction("catalog"); return; }
  if (k === "F4") { e.preventDefault(); flashAction("home"); handleAction("home"); return; }
  if (k === "\\") { e.preventDefault(); flashAction("alpha"); handleAction("alpha"); return; }

  // Digits (0-9)
  if (/^[0-9]$/.test(k)) {
    flashAction("digit", k);
    handleAction("digit", k);
    return;
  }

  // ALPHA mode letter typing (A-F, x, y, i) or BASE-N HEX digits (a-f)
  if ((state.alphaActive || (state.app === "BASE-N" && state.baseN.base === 16)) && /^[a-fA-Fxyi]$/.test(k)) {
    if (state.app === "BASE-N" && state.baseN.base === 16 && /^[a-fA-F]$/.test(k)) {
      const hexBtns = { A: "recip", B: "pow2", C: "sqrt", D: "pow", E: "log", F: "hyp" };
      flashAction(hexBtns[k.toUpperCase()]);
      inputBaseNChar(k.toUpperCase());
      return;
    }
    if (state.alphaActive) {
      const ch = /^[a-fA-F]$/.test(k) ? k.toUpperCase() : k.toLowerCase();
      startFreshIfNeeded(false);
      insertAtCursor(ch);
      state.alphaActive = false;
      render();
      return;
    }
  }

  // Navigation & Action keys (work across overlays & all apps)
  if (k === "Enter" || k === "=") { e.preventDefault(); flashAction("equals"); handleAction("equals"); return; }
  if (k === "Backspace") { e.preventDefault(); flashAction("del"); handleAction("del"); return; }
  if (k === "Escape") {
    if (el.helpPanel.classList.contains("open") || el.historyPanel.classList.contains("open") || el.varsPanel.classList.contains("open")) {
      [el.historyPanel, el.varsPanel, el.helpPanel].forEach((p) => p && p.classList.remove("open"));
      [el.historyToggle, el.varsToggle, el.helpToggle].forEach((b) => b && b.classList.remove("active"));
      return;
    }
    flashAction("ac");
    handleAction("ac");
    return;
  }
  if (k === "Delete") { flashAction("ac"); handleAction("ac"); return; }

  if (k === "ArrowLeft") {
    e.preventDefault();
    flashAction("left");
    if (e.shiftKey) state.shiftActive = true;
    handleAction("left");
    return;
  }
  if (k === "ArrowRight") {
    e.preventDefault();
    flashAction("right");
    if (e.shiftKey) state.shiftActive = true;
    handleAction("right");
    return;
  }
  if (k === "Home") { e.preventDefault(); flashAction("left"); state.shiftActive = true; handleAction("left"); return; }
  if (k === "End") { e.preventDefault(); flashAction("right"); state.shiftActive = true; handleAction("right"); return; }
  if (k === "ArrowUp") { e.preventDefault(); flashAction("up"); handleAction("up"); return; }
  if (k === "ArrowDown") { e.preventDefault(); flashAction("down"); handleAction("down"); return; }

  // Ignore expression/hotkey input while HOME/CATALOG overlay is open
  if (state.overlay) return;

  // Dot & Minus work in EQN / STAT / BASE-N as well as CALC
  if (k === ".") { flashAction("dot"); if (state.app === "EQN" || state.app === "STAT") { handleAction("dot"); } else if (state.app === "TABLE") { insertIntoTableField("."); render(); } else if (state.app !== "BASE-N") { startFreshIfNeeded(false); insertAtCursor("."); state.shiftActive = false; render(); } return; }
  if (k === "-") { flashAction("sub"); if (state.app === "EQN" || state.app === "STAT" || state.app === "BASE-N") { handleAction("sub"); } else if (state.app === "TABLE") { insertIntoTableField("-"); render(); } else { startFreshIfNeeded(true); insertAtCursor("-"); state.shiftActive = false; render(); } return; }

  if (k === "f" || k === "`") { flashAction("sd"); handleAction("sd"); return; }
  if (k === "m") { flashAction("mode"); handleAction("mode"); return; }

  // Remaining expression keys & scientific hotkeys apply to CALC / CMPLX / TABLE
  if (!["CALC", "CMPLX", "TABLE"].includes(state.app)) return;

  if (k === "+") { flashAction("add"); if (state.app === "TABLE") { insertIntoTableField("+"); render(); } else { startFreshIfNeeded(true); insertAtCursor("+"); state.shiftActive = false; render(); } return; }
  if (k === "*") { flashAction("mul"); if (state.app === "TABLE") { insertIntoTableField("×"); render(); } else { startFreshIfNeeded(true); insertAtCursor("×"); state.shiftActive = false; render(); } return; }
  if (k === "/") { e.preventDefault(); flashAction("div"); if (state.app === "TABLE") { insertIntoTableField("÷"); render(); } else { startFreshIfNeeded(true); insertAtCursor("÷"); state.shiftActive = false; render(); } return; }
  if (k === "^") { flashAction("pow"); if (state.app === "TABLE") { insertIntoTableField("^"); render(); } else { startFreshIfNeeded(true); insertAtCursor("^"); state.shiftActive = false; render(); } return; }
  if (k === "(") { flashAction("lparen"); if (state.app === "TABLE") { insertIntoTableField("("); render(); } else { startFreshIfNeeded(false); insertAtCursor("("); state.shiftActive = false; render(); } return; }
  if (k === ")") { flashAction("rparen"); if (state.app === "TABLE") { insertIntoTableField(")"); render(); } else { startFreshIfNeeded(false); insertAtCursor(")"); state.shiftActive = false; render(); } return; }
  if (k === ",") { startFreshIfNeeded(false); insertAtCursor(","); state.shiftActive = false; render(); return; }
  if (k === "%") { flashAction("percent"); startFreshIfNeeded(true); insertAtCursor("%"); state.shiftActive = false; render(); return; }
  if (k === "!") { flashAction("fact"); startFreshIfNeeded(true); insertAtCursor("!"); state.shiftActive = false; render(); return; }

  const insertShortcut = (action, str, isOp = false) => {
    flashAction(action);
    if (state.app === "TABLE") { insertIntoTableField(str); render(); return; }
    startFreshIfNeeded(isOp);
    insertAtCursor(str);
    state.shiftActive = false;
    render();
  };

  switch (k) {
    case "s": flashAction("sin"); handleAction("sin"); return;
    case "S": flashAction("sin"); state.shiftActive = true; handleAction("sin"); return;
    case "c": flashAction("cos"); handleAction("cos"); return;
    case "C": flashAction("cos"); state.shiftActive = true; handleAction("cos"); return;
    case "t": flashAction("tan"); handleAction("tan"); return;
    case "T": flashAction("tan"); state.shiftActive = true; handleAction("tan"); return;
    case "h": flashAction("hyp"); handleAction("hyp"); return;
    case "l": insertShortcut("log", "log("); return;
    case "L": insertShortcut("log", "10^("); return;
    case "n": insertShortcut("ln", "ln("); return;
    case "N": insertShortcut("ln", "exp("); return;
    case "r": insertShortcut("sqrt", "sqrt("); return;
    case "R": insertShortcut("sqrt", "cbrt("); return;
    case "q": insertShortcut("pow2", "^2", true); return;
    case "Q": insertShortcut("pow2", "^3", true); return;
    case "i":
      if (state.app === "CMPLX") insertShortcut("tan", "i");
      else insertShortcut("recip", "^(-1)", true);
      return;
    case "I": insertShortcut("recip", "^(-1)", true); return;
    case "p": insertShortcut("const-pi", "π"); return;
    case "P": insertShortcut("rparen", "nPr("); return;
    case "e": insertShortcut("const-e", "e"); return;
    case "E": flashAction("tenpow"); handleAction("tenpow"); return;
    case "a": flashAction("ans"); handleAction("ans"); return;
    case "A": insertShortcut("recip", "abs("); return;
    case "x": insertShortcut("sin", "x"); return;
    case "y": insertShortcut("cos", "y"); return;
    case "M": flashAction("mplus"); handleAction("mplus"); return;
  }
});

// Paste event support directly on page
document.addEventListener("paste", (e) => {
  const tag = (e.target && e.target.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  const text = e.clipboardData && e.clipboardData.getData("text");
  if (text) {
    e.preventDefault();
    pasteText(text);
  }
});

/* Initial boot */
loadPersistentState();
renderHistory();
render();

// Export engines & state to global/window for testing & embedding
if (typeof globalThis !== "undefined") {
  globalThis.CalcEngine = CalcEngine;
  globalThis.ComplexEngine = ComplexEngine;
  globalThis.Solvers = Solvers;
  globalThis.state = state;
  globalThis.ctx = ctx;
  globalThis.formatNumber = formatNumber;
  globalThis.formatFractionHTML = formatFractionHTML;
  globalThis.handleAction = handleAction;
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = { CalcEngine, ComplexEngine, Solvers, state, ctx };
}
