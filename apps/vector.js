(function (global) {
  "use strict";

  const Core = typeof module !== "undefined" && module.exports
    ? require("../engine/index.js")
    : global.CalcCore;

  const { CalcError, ERROR_TYPES } = Core;

  function makeVector(dim, fill = 0) {
    if (dim !== 2 && dim !== 3) throw new CalcError(ERROR_TYPES.DIMENSION);
    return { dim, data: Array.from({ length: dim }, () => fill) };
  }

  function cloneVector(v) {
    return { dim: v.dim, data: v.data.slice() };
  }

  function isVector(v) {
    return v && typeof v === "object" && Array.isArray(v.data) && (v.dim === 2 || v.dim === 3);
  }

  function add(a, b) {
    if (a.dim !== b.dim) throw new CalcError(ERROR_TYPES.DIMENSION);
    return { dim: a.dim, data: a.data.map((x, i) => x + b.data[i]) };
  }

  function sub(a, b) {
    if (a.dim !== b.dim) throw new CalcError(ERROR_TYPES.DIMENSION);
    return { dim: a.dim, data: a.data.map((x, i) => x - b.data[i]) };
  }

  function scale(k, a) {
    return { dim: a.dim, data: a.data.map((x) => k * x) };
  }

  function dot(a, b) {
    if (a.dim !== b.dim) throw new CalcError(ERROR_TYPES.DIMENSION);
    let sum = 0;
    for (let i = 0; i < a.dim; i++) sum += a.data[i] * b.data[i];
    return Math.abs(sum) < 1e-13 ? 0 : sum;
  }

  function cross(a, b) {
    if (a.dim !== b.dim) throw new CalcError(ERROR_TYPES.DIMENSION);
    if (a.dim === 2) {
      // 2D cross product yields 3D vector along z-axis (fx-991CW convention: [0, 0, ax*by - ay*bx])
      const z = a.data[0] * b.data[1] - a.data[1] * b.data[0];
      return { dim: 3, data: [0, 0, Math.abs(z) < 1e-13 ? 0 : z] };
    }
    const [ax, ay, az] = a.data;
    const [bx, by, bz] = b.data;
    return {
      dim: 3,
      data: [
        ay * bz - az * by,
        az * bx - ax * bz,
        ax * by - ay * bx,
      ].map((v) => (Math.abs(v) < 1e-13 ? 0 : v)),
    };
  }

  function norm(a) {
    return Math.hypot(...a.data);
  }

  function unitVector(a) {
    const n = norm(a);
    if (n === 0) throw new CalcError(ERROR_TYPES.MATH);
    return scale(1 / n, a);
  }

  function angleBetween(a, b, angleMode = "DEG") {
    if (a.dim !== b.dim) throw new CalcError(ERROR_TYPES.DIMENSION);
    const na = norm(a);
    const nb = norm(b);
    if (na === 0 || nb === 0) throw new CalcError(ERROR_TYPES.MATH);
    const cosTheta = Math.max(-1, Math.min(1, dot(a, b) / (na * nb)));
    return Core.fromRad(Math.acos(cosTheta), angleMode);
  }

  /**
   * Evaluate vector expressions: VctA + VctB, 2*VctA, Dot(VctA,VctB),
   * Cross(VctA,VctB), Abs(VctA), Angle(VctA,VctB), UnitV(VctA).
   */
  function evaluateVectorExpr(src, vcts, ctx = {}) {
    const angleMode = ctx.angleMode || "DEG";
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
        if (["VctA", "VctB", "VctC", "VctD", "VctAns"].includes(word)) {
          tokens.push({ t: "VCT", v: word, pos: start });
        } else if (["Dot", "Cross", "Angle", "UnitV", "Abs"].includes(word)) {
          tokens.push({ t: "FUNC", v: word, pos: start });
        } else {
          const val = ctx.vars && word in ctx.vars ? ctx.vars[word] : 0;
          tokens.push({ t: "NUM", v: val, pos: start });
        }
        continue;
      }
      if ("+-*/(),".includes(c)) {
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
        if (isVector(v) && isVector(r)) v = op === "+" ? add(v, r) : sub(v, r);
        else if (!isVector(v) && !isVector(r)) v = op === "+" ? v + r : v - r;
        else throw new CalcError(ERROR_TYPES.DIMENSION);
      }
      return v;
    }

    function canStart() {
      const p = peek();
      return !!p && (p.t === "NUM" || p.t === "VCT" || p.t === "FUNC" || p.t === "(");
    }

    function term() {
      let v = unary();
      while (peek() && (peek().t === "*" || peek().t === "/" || canStart())) {
        if (peek().t === "*") {
          next();
          const r = unary();
          if (isVector(v) && isVector(r)) v = cross(v, r); // fx-991CW: VctA × VctB is cross product
          else if (isVector(v) && !isVector(r)) v = scale(r, v);
          else if (!isVector(v) && isVector(r)) v = scale(v, r);
          else v = v * r;
        } else if (peek().t === "/") {
          next();
          const r = unary();
          if (isVector(r)) throw new CalcError(ERROR_TYPES.SYNTAX);
          if (r === 0) throw new CalcError(ERROR_TYPES.MATH);
          v = isVector(v) ? scale(1 / r, v) : v / r;
        } else {
          const r = unary();
          if (isVector(v) && isVector(r)) throw new CalcError(ERROR_TYPES.SYNTAX);
          if (isVector(v) && !isVector(r)) v = scale(r, v);
          else if (!isVector(v) && isVector(r)) v = scale(v, r);
          else v = v * r;
        }
      }
      return v;
    }

    function unary() {
      if (peek() && peek().t === "-") {
        next();
        const v = unary();
        return isVector(v) ? scale(-1, v) : -v;
      }
      if (peek() && peek().t === "+") {
        next();
        return unary();
      }
      return primary();
    }

    function primary() {
      const p = peek();
      if (!p) throw new CalcError(ERROR_TYPES.SYNTAX);
      if (p.t === "NUM") { next(); return p.v; }
      if (p.t === "VCT") {
        next();
        const v = vcts[p.v];
        if (!v) throw new CalcError(ERROR_TYPES.DIMENSION, p.pos);
        return cloneVector(v);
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
        const args = [expr()];
        while (peek() && peek().t === ",") {
          next();
          args.push(expr());
        }
        if (!peek() || peek().t !== ")") throw new CalcError(ERROR_TYPES.SYNTAX, p.pos);
        next();
        if (p.v === "Dot") {
          if (args.length !== 2 || !isVector(args[0]) || !isVector(args[1])) throw new CalcError(ERROR_TYPES.ARGUMENT);
          return dot(args[0], args[1]);
        }
        if (p.v === "Cross") {
          if (args.length !== 2 || !isVector(args[0]) || !isVector(args[1])) throw new CalcError(ERROR_TYPES.ARGUMENT);
          return cross(args[0], args[1]);
        }
        if (p.v === "Angle") {
          if (args.length !== 2 || !isVector(args[0]) || !isVector(args[1])) throw new CalcError(ERROR_TYPES.ARGUMENT);
          return angleBetween(args[0], args[1], angleMode);
        }
        if (p.v === "UnitV") {
          if (args.length !== 1 || !isVector(args[0])) throw new CalcError(ERROR_TYPES.ARGUMENT);
          return unitVector(args[0]);
        }
        if (p.v === "Abs") {
          if (args.length !== 1) throw new CalcError(ERROR_TYPES.ARGUMENT);
          return isVector(args[0]) ? norm(args[0]) : Math.abs(args[0]);
        }
      }
      throw new CalcError(ERROR_TYPES.SYNTAX, p.pos);
    }

    const res = expr();
    if (pos < tokens.length) throw new CalcError(ERROR_TYPES.SYNTAX, tokens[pos].pos);
    return res;
  }

  function createVectorState() {
    return {
      vcts: {
        VctA: { dim: 3, data: [1, 2, 3] },
        VctB: { dim: 3, data: [4, 5, 6] },
        VctC: { dim: 2, data: [1, 0] },
        VctD: { dim: 3, data: [0, 0, 1] },
        VctAns: { dim: 3, data: [0, 0, 0] },
      },
      view: "CALC", // "CALC" | "EDIT"
      editName: "VctA",
      editIdx: 0,
      editInput: "",
      expr: "Dot(VctA,VctB)",
      result: null,
      error: "",
    };
  }

  const api = {
    makeVector,
    cloneVector,
    isVector,
    add,
    sub,
    scale,
    dot,
    cross,
    norm,
    unitVector,
    angleBetween,
    evaluateVectorExpr,
    createVectorState,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.AppVector = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
