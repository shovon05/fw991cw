(function (global) {
  "use strict";

  const Core = typeof module !== "undefined" && module.exports
    ? require("../engine/index.js")
    : global.CalcCore;

  const { CalcError, ERROR_TYPES } = Core;

  function makeMatrix(rows, cols, fill = 0) {
    if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1 || rows > 4 || cols > 4) {
      throw new CalcError(ERROR_TYPES.DIMENSION);
    }
    return {
      rows,
      cols,
      data: Array.from({ length: rows }, () => Array.from({ length: cols }, () => fill)),
    };
  }

  function cloneMatrix(m) {
    return { rows: m.rows, cols: m.cols, data: m.data.map((r) => r.slice()) };
  }

  function identity(n) {
    const m = makeMatrix(n, n, 0);
    for (let i = 0; i < n; i++) m.data[i][i] = 1;
    return m;
  }

  function add(a, b) {
    if (a.rows !== b.rows || a.cols !== b.cols) throw new CalcError(ERROR_TYPES.DIMENSION);
    const out = makeMatrix(a.rows, a.cols);
    for (let r = 0; r < a.rows; r++) {
      for (let c = 0; c < a.cols; c++) out.data[r][c] = a.data[r][c] + b.data[r][c];
    }
    return out;
  }

  function sub(a, b) {
    if (a.rows !== b.rows || a.cols !== b.cols) throw new CalcError(ERROR_TYPES.DIMENSION);
    const out = makeMatrix(a.rows, a.cols);
    for (let r = 0; r < a.rows; r++) {
      for (let c = 0; c < a.cols; c++) out.data[r][c] = a.data[r][c] - b.data[r][c];
    }
    return out;
  }

  function scale(k, a) {
    const out = makeMatrix(a.rows, a.cols);
    for (let r = 0; r < a.rows; r++) {
      for (let c = 0; c < a.cols; c++) out.data[r][c] = k * a.data[r][c];
    }
    return out;
  }

  function mul(a, b) {
    if (a.cols !== b.rows) throw new CalcError(ERROR_TYPES.DIMENSION);
    const out = makeMatrix(a.rows, b.cols);
    for (let r = 0; r < a.rows; r++) {
      for (let c = 0; c < b.cols; c++) {
        let s = 0;
        for (let k = 0; k < a.cols; k++) s += a.data[r][k] * b.data[k][c];
        out.data[r][c] = Math.abs(s) < 1e-13 ? 0 : s;
      }
    }
    return out;
  }

  function transpose(a) {
    const out = makeMatrix(a.cols, a.rows);
    for (let r = 0; r < a.rows; r++) {
      for (let c = 0; c < a.cols; c++) out.data[c][r] = a.data[r][c];
    }
    return out;
  }

  function determinant(a) {
    if (a.rows !== a.cols) throw new CalcError(ERROR_TYPES.DIMENSION);
    const n = a.rows;
    try {
      const { Rational } = Core;
      const m = a.data.map((r) => r.map((v) => Rational.fromNumber(v)));
      let det = Rational.one();
      for (let col = 0; col < n; col++) {
        let pivot = col;
        for (let r = col + 1; r < n; r++) {
          if (m[r][col].abs().cmp(m[pivot][col].abs()) > 0) pivot = r;
        }
        if (m[pivot][col].isZero()) return 0;
        if (pivot !== col) {
          [m[col], m[pivot]] = [m[pivot], m[col]];
          det = det.neg();
        }
        det = det.mul(m[col][col]);
        for (let r = col + 1; r < n; r++) {
          const factor = m[r][col].div(m[col][col]);
          for (let j = col; j < n; j++) m[r][j] = m[r][j].sub(factor.mul(m[col][j]));
        }
      }
      return det.toNumber();
    } catch (_) {
      const m = a.data.map((r) => r.slice());
      let det = 1;
      for (let col = 0; col < n; col++) {
        let pivot = col;
        for (let r = col + 1; r < n; r++) {
          if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
        }
        if (Math.abs(m[pivot][col]) < 1e-12) return 0;
        if (pivot !== col) {
          [m[col], m[pivot]] = [m[pivot], m[col]];
          det = -det;
        }
        det *= m[col][col];
        for (let r = col + 1; r < n; r++) {
          const factor = m[r][col] / m[col][col];
          for (let j = col; j < n; j++) m[r][j] -= factor * m[col][j];
        }
      }
      return Math.abs(det) < 1e-12 ? 0 : det;
    }
  }

  function inverse(a) {
    if (a.rows !== a.cols) throw new CalcError(ERROR_TYPES.DIMENSION);
    const n = a.rows;
    try {
      const { Rational } = Core;
      const aug = a.data.map((row, i) => [
        ...row.map((v) => Rational.fromNumber(v)),
        ...Array.from({ length: n }, (_, j) => (i === j ? Rational.one() : Rational.zero())),
      ]);
      for (let col = 0; col < n; col++) {
        let pivot = col;
        for (let r = col + 1; r < n; r++) {
          if (aug[r][col].abs().cmp(aug[pivot][col].abs()) > 0) pivot = r;
        }
        if (aug[pivot][col].isZero()) throw new CalcError(ERROR_TYPES.MATH);
        [aug[col], aug[pivot]] = [aug[pivot], aug[col]];
        const div = aug[col][col];
        for (let j = 0; j < 2 * n; j++) aug[col][j] = aug[col][j].div(div);
        for (let r = 0; r < n; r++) {
          if (r === col) continue;
          const f = aug[r][col];
          for (let j = 0; j < 2 * n; j++) aug[r][j] = aug[r][j].sub(f.mul(aug[col][j]));
        }
      }
      const out = makeMatrix(n, n);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) out.data[r][c] = aug[r][n + c].toNumber();
      }
      return out;
    } catch (err) {
      if (Core.isCalcError(err)) throw err;
      const aug = a.data.map((row, i) => [
        ...row,
        ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
      ]);
      for (let col = 0; col < n; col++) {
        let pivot = col;
        for (let r = col + 1; r < n; r++) {
          if (Math.abs(aug[r][col]) > Math.abs(aug[pivot][col])) pivot = r;
        }
        if (Math.abs(aug[pivot][col]) < 1e-12) throw new CalcError(ERROR_TYPES.MATH);
        [aug[col], aug[pivot]] = [aug[pivot], aug[col]];
        const div = aug[col][col];
        for (let j = 0; j < 2 * n; j++) aug[col][j] /= div;
        for (let r = 0; r < n; r++) {
          if (r === col) continue;
          const f = aug[r][col];
          for (let j = 0; j < 2 * n; j++) aug[r][j] -= f * aug[col][j];
        }
      }
      const out = makeMatrix(n, n);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const v = aug[r][n + c];
          out.data[r][c] = Math.abs(v) < 1e-12 ? 0 : v;
        }
      }
      return out;
    }
  }

  function powInt(a, exp) {
    if (a.rows !== a.cols || !Number.isInteger(exp)) throw new CalcError(ERROR_TYPES.MATH);
    if (exp === 0) return identity(a.rows);
    if (exp === -1) return inverse(a);
    if (exp < 0) return powInt(inverse(a), -exp);
    if (exp > 20) throw new CalcError(ERROR_TYPES.MATH);
    let res = identity(a.rows);
    let base = cloneMatrix(a);
    let e = exp;
    while (e > 0) {
      if (e & 1) res = mul(res, base);
      e >>= 1;
      if (e > 0) base = mul(base, base);
    }
    return res;
  }

  function isMatrix(v) {
    return v && typeof v === "object" && Array.isArray(v.data) && Number.isInteger(v.rows);
  }

  /**
   * Evaluate a matrix expression involving MatA..MatD, MatAns, scalars,
   * +, -, *, /, ^(-1), ^n, Det(...), Trn(...), Identity(...).
   */
  function evaluateMatrixExpr(src, mats, realCtx = {}) {
    const input = String(src || "").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").trim();
    if (!input) throw new CalcError(ERROR_TYPES.SYNTAX);

    const tokens = [];
    let i = 0;
    while (i < input.length) {
      const c = input[i];
      if (/\s/.test(c)) { i++; continue; }
      if ((c >= "0" && c <= "9") || c === ".") {
        const start = i;
        while (i < input.length && /[0-9.]/.test(input[i])) i++;
        const v = parseFloat(input.slice(start, i));
        if (!Number.isFinite(v)) throw new CalcError(ERROR_TYPES.SYNTAX, start);
        tokens.push({ t: "NUM", v, pos: start });
        continue;
      }
      if (/[a-zA-Z]/.test(c)) {
        const start = i;
        while (i < input.length && /[a-zA-Z]/.test(input[i])) i++;
        const word = input.slice(start, i);
        if (["MatA", "MatB", "MatC", "MatD", "MatAns"].includes(word)) {
          tokens.push({ t: "MAT", v: word, pos: start });
        } else if (["Det", "Trn", "Identity", "Abs"].includes(word)) {
          tokens.push({ t: "FUNC", v: word, pos: start });
        } else {
          // Scalar variable fallback
          const val = realCtx.vars && word in realCtx.vars ? realCtx.vars[word] : 0;
          tokens.push({ t: "NUM", v: val, pos: start });
        }
        continue;
      }
      if ("+-*/^(),".includes(c)) {
        tokens.push({ t: c, v: c, pos: i });
        i++;
        continue;
      }
      throw new CalcError(ERROR_TYPES.SYNTAX, i);
    }

    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];

    function expr() {
      let v = term();
      while (peek() && (peek().t === "+" || peek().t === "-")) {
        const op = next().t;
        const r = term();
        if (isMatrix(v) && isMatrix(r)) v = op === "+" ? add(v, r) : sub(v, r);
        else if (!isMatrix(v) && !isMatrix(r)) v = op === "+" ? v + r : v - r;
        else throw new CalcError(ERROR_TYPES.DIMENSION);
      }
      return v;
    }

    function canStart() {
      const p = peek();
      return !!p && (p.t === "NUM" || p.t === "MAT" || p.t === "FUNC" || p.t === "(");
    }

    function term() {
      let v = unary();
      while (peek() && (peek().t === "*" || peek().t === "/" || canStart())) {
        if (peek().t === "*") {
          next();
          const r = unary();
          if (isMatrix(v) && isMatrix(r)) v = mul(v, r);
          else if (isMatrix(v) && !isMatrix(r)) v = scale(r, v);
          else if (!isMatrix(v) && isMatrix(r)) v = scale(v, r);
          else v = v * r;
        } else if (peek().t === "/") {
          next();
          const r = unary();
          if (isMatrix(r)) throw new CalcError(ERROR_TYPES.SYNTAX);
          if (r === 0) throw new CalcError(ERROR_TYPES.MATH);
          v = isMatrix(v) ? scale(1 / r, v) : v / r;
        } else {
          const r = unary();
          if (isMatrix(v) && isMatrix(r)) v = mul(v, r);
          else if (isMatrix(v) && !isMatrix(r)) v = scale(r, v);
          else if (!isMatrix(v) && isMatrix(r)) v = scale(v, r);
          else v = v * r;
        }
      }
      return v;
    }

    function unary() {
      if (peek() && peek().t === "-") {
        next();
        const v = unary();
        return isMatrix(v) ? scale(-1, v) : -v;
      }
      if (peek() && peek().t === "+") {
        next();
        return unary();
      }
      return power();
    }

    function power() {
      const base = primary();
      if (peek() && peek().t === "^") {
        next();
        const exp = unary();
        if (isMatrix(exp)) throw new CalcError(ERROR_TYPES.SYNTAX);
        if (isMatrix(base)) return powInt(base, exp);
        return Math.pow(base, exp);
      }
      return base;
    }

    function primary() {
      const p = peek();
      if (!p) throw new CalcError(ERROR_TYPES.SYNTAX);
      if (p.t === "NUM") { next(); return p.v; }
      if (p.t === "MAT") {
        next();
        const m = mats[p.v];
        if (!m) throw new CalcError(ERROR_TYPES.DIMENSION, p.pos);
        return cloneMatrix(m);
      }
      if (p.t === "(") {
        next();
        const v = expr();
        if (!peek() || peek().t !== ")") throw new CalcError(ERROR_TYPES.SYNTAX, p.pos);
        next();
        return v;
      }
      if (p.t === "FUNC") {
        next();
        if (!peek() || peek().t !== "(") throw new CalcError(ERROR_TYPES.SYNTAX, p.pos);
        next();
        const arg = expr();
        if (!peek() || peek().t !== ")") throw new CalcError(ERROR_TYPES.SYNTAX, p.pos);
        next();
        if (p.v === "Det") {
          if (!isMatrix(arg)) throw new CalcError(ERROR_TYPES.ARGUMENT);
          return determinant(arg);
        }
        if (p.v === "Trn") {
          if (!isMatrix(arg)) throw new CalcError(ERROR_TYPES.ARGUMENT);
          return transpose(arg);
        }
        if (p.v === "Identity") {
          if (isMatrix(arg) || !Number.isInteger(arg) || arg < 1 || arg > 4) {
            throw new CalcError(ERROR_TYPES.DIMENSION);
          }
          return identity(arg);
        }
        if (p.v === "Abs") {
          return isMatrix(arg) ? determinant(arg) : Math.abs(arg);
        }
      }
      throw new CalcError(ERROR_TYPES.SYNTAX, p.pos);
    }

    const res = expr();
    if (pos < tokens.length) throw new CalcError(ERROR_TYPES.SYNTAX, tokens[pos].pos);
    return res;
  }

  function createMatrixState() {
    return {
      mats: {
        MatA: { rows: 2, cols: 2, data: [[1, 2], [3, 4]] },
        MatB: { rows: 2, cols: 2, data: [[5, 6], [7, 8]] },
        MatC: { rows: 2, cols: 2, data: [[1, 0], [0, 1]] },
        MatD: { rows: 3, cols: 3, data: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] },
        MatAns: { rows: 2, cols: 2, data: [[0, 0], [0, 0]] },
      },
      view: "CALC", // "CALC" | "EDIT"
      editName: "MatA",
      editRow: 0,
      editCol: 0,
      editInput: "",
      expr: "MatA×MatB",
      result: null,
      error: "",
    };
  }

  const api = {
    makeMatrix,
    cloneMatrix,
    identity,
    add,
    sub,
    scale,
    mul,
    transpose,
    determinant,
    inverse,
    powInt,
    isMatrix,
    evaluateMatrixExpr,
    createMatrixState,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.AppMatrix = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
