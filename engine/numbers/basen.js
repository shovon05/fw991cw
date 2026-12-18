(function (global) {
  "use strict";

  const { CalcError, ERROR_TYPES } =
    typeof module !== "undefined" && module.exports
      ? require("../errors.js")
      : global.EngineErrors;

  const VALID_BASES = [2, 8, 10, 16];

  function toInt32(n) {
    if (typeof n !== "number" || !Number.isFinite(n)) {
      throw new CalcError(ERROR_TYPES.MATH);
    }
    return n | 0;
  }

  function parseLiteral(str, base) {
    if (!VALID_BASES.includes(base)) throw new CalcError(ERROR_TYPES.ARGUMENT);
    const s = String(str).trim().toUpperCase();
    if (!s) throw new CalcError(ERROR_TYPES.SYNTAX);

    const patterns = {
      2: /^[01]+$/,
      8: /^[0-7]+$/,
      10: /^-?[0-9]+$/,
      16: /^[0-9A-F]+$/,
    };

    if (!patterns[base].test(s)) {
      throw new CalcError(ERROR_TYPES.SYNTAX);
    }

    if (base === 10) {
      const n = Number(s);
      if (!Number.isInteger(n) || n < -2147483648 || n > 2147483647) {
        throw new CalcError(ERROR_TYPES.MATH);
      }
      return n | 0;
    }

    const u = parseInt(s, base);
    const maxUnsigned = 0xffffffff;
    if (!Number.isInteger(u) || u < 0 || u > maxUnsigned) {
      throw new CalcError(ERROR_TYPES.MATH);
    }
    // 32-bit two's complement interpretation
    return u | 0;
  }

  function formatInt32(val, base) {
    const v = val | 0;
    if (base === 10) return String(v);
    const u = v >>> 0;
    return u.toString(base).toUpperCase();
  }

  function formatAllBases(val) {
    const v = val | 0;
    return {
      DEC: formatInt32(v, 10),
      HEX: formatInt32(v, 16),
      BIN: formatInt32(v, 2),
      OCT: formatInt32(v, 8),
    };
  }

  const ops = {
    add: (a, b) => (toInt32(a) + toInt32(b)) | 0,
    sub: (a, b) => (toInt32(a) - toInt32(b)) | 0,
    mul: (a, b) => Math.imul(toInt32(a), toInt32(b)),
    div: (a, b) => {
      const bi = toInt32(b);
      if (bi === 0) throw new CalcError(ERROR_TYPES.MATH);
      return Math.trunc(toInt32(a) / bi) | 0;
    },
    neg: (a) => (-toInt32(a)) | 0,
    not: (a) => (~toInt32(a)) | 0,
    and: (a, b) => (toInt32(a) & toInt32(b)) | 0,
    or: (a, b) => (toInt32(a) | toInt32(b)) | 0,
    xor: (a, b) => (toInt32(a) ^ toInt32(b)) | 0,
    xnor: (a, b) => (~(toInt32(a) ^ toInt32(b))) | 0,
  };

  /**
   * Evaluate a Base-N expression string in `defaultBase` (2, 8, 10, 16).
   * Supports +, -, *, /, parentheses, unary - (NEG), NOT, AND, OR, XOR, XNOR,
   * and base prefixes d# / h# / b# / o# (or 0x / 0b / 0o).
   */
  function evaluateBaseN(src, defaultBase = 10, vars = {}) {
    if (!VALID_BASES.includes(defaultBase)) throw new CalcError(ERROR_TYPES.ARGUMENT);
    const input = String(src || "").trim();
    if (!input) return 0;

    // Tokenize with position tracking
    const normalized = input.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
    const tokens = [];
    let i = 0;

    while (i < normalized.length) {
      const c = normalized[i];
      if (/\s/.test(c)) { i++; continue; }

      // Base prefixes: 0x, 0b, 0o or Casio d#, h#, b#, o#
      if (normalized.slice(i, i + 2).match(/^[dDhHbBoO]#$/)) {
        const prefix = normalized[i].toLowerCase();
        const b = prefix === "d" ? 10 : prefix === "h" ? 16 : prefix === "b" ? 2 : 8;
        i += 2;
        const start = i;
        while (i < normalized.length && /[0-9A-Fa-f]/.test(normalized[i])) i++;
        if (i === start) throw new CalcError(ERROR_TYPES.SYNTAX, start);
        tokens.push({ t: "NUM", v: parseLiteral(normalized.slice(start, i), b), pos: start });
        continue;
      }

      if (normalized.startsWith("0x", i) || normalized.startsWith("0X", i)) {
        i += 2;
        const start = i;
        while (i < normalized.length && /[0-9A-Fa-f]/.test(normalized[i])) i++;
        if (i === start) throw new CalcError(ERROR_TYPES.SYNTAX, start);
        tokens.push({ t: "NUM", v: parseLiteral(normalized.slice(start, i), 16), pos: start });
        continue;
      }

      // Word tokens: keywords (XNOR, XOR, AND, OR, NOT, NEG) or hex digits when in base 16
      if (/[0-9A-Fa-f]/.test(c)) {
        // Check keyword match first if starts with letter
        if (/[A-Za-z]/.test(c)) {
          const rest = normalized.slice(i).toUpperCase();
          const kw = ["XNOR", "XOR", "AND", "NOT", "NEG", "OR"].find(
            (k) => rest.startsWith(k) && (i + k.length >= normalized.length || !/[0-9A-Za-z]/.test(normalized[i + k.length]))
          );
          if (kw) {
            tokens.push({ t: "KW", v: kw, pos: i });
            i += kw.length;
            continue;
          }
          // Check Ans / M / A-F (when not in HEX)
          if (defaultBase !== 16 && /^[A-F]$/.test(c.toUpperCase()) && (i + 1 >= normalized.length || !/[A-Za-z0-9]/.test(normalized[i + 1]))) {
            const val = c.toUpperCase() in vars ? (vars[c.toUpperCase()] | 0) : 0;
            tokens.push({ t: "NUM", v: val, pos: i });
            i++;
            continue;
          }
        }
        const start = i;
        const digitRe = defaultBase === 16 ? /[0-9A-Fa-f]/ : /[0-9]/;
        while (i < normalized.length && digitRe.test(normalized[i])) i++;
        if (i === start) throw new CalcError(ERROR_TYPES.SYNTAX, start);
        const raw = normalized.slice(start, i);
        tokens.push({ t: "NUM", v: parseLiteral(raw, defaultBase), pos: start });
        continue;
      }

      if (/[A-Za-z]/.test(c)) {
        const rest = normalized.slice(i).toUpperCase();
        const kw = ["XNOR", "XOR", "AND", "NOT", "NEG", "OR"].find(
          (k) => rest.startsWith(k) && (i + k.length >= normalized.length || !/[0-9A-Za-z]/.test(normalized[i + k.length]))
        );
        if (kw) {
          tokens.push({ t: "KW", v: kw, pos: i });
          i += kw.length;
          continue;
        }
        if (rest.startsWith("ANS")) {
          tokens.push({ t: "NUM", v: (vars.Ans || 0) | 0, pos: i });
          i += 3;
          continue;
        }
        if (c.toUpperCase() === "M" || c.toLowerCase() === "x" || c.toLowerCase() === "y") {
          const key = c.toUpperCase() === "M" ? "M" : c.toLowerCase();
          tokens.push({ t: "NUM", v: (vars[key] || 0) | 0, pos: i });
          i++;
          continue;
        }
        throw new CalcError(ERROR_TYPES.SYNTAX, i);
      }

      if ("+-*/()~".includes(c)) {
        tokens.push({ t: c, v: c, pos: i });
        i++;
        continue;
      }

      throw new CalcError(ERROR_TYPES.SYNTAX, i);
    }

    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];

    // Precedence (lowest to highest, matching Casio Base-N):
    // OR / XOR / XNOR -> AND -> + - -> * / -> unary (-, NEG, NOT, ~) -> primary
    function parseOr() {
      let v = parseAnd();
      while (peek() && peek().t === "KW" && (peek().v === "OR" || peek().v === "XOR" || peek().v === "XNOR")) {
        const op = next().v;
        const r = parseAnd();
        if (op === "OR") v = ops.or(v, r);
        else if (op === "XOR") v = ops.xor(v, r);
        else v = ops.xnor(v, r);
      }
      return v;
    }

    function parseAnd() {
      let v = parseAdd();
      while (peek() && peek().t === "KW" && peek().v === "AND") {
        next();
        v = ops.and(v, parseAdd());
      }
      return v;
    }

    function parseAdd() {
      let v = parseMul();
      while (peek() && (peek().t === "+" || peek().t === "-")) {
        const op = next().t;
        const r = parseMul();
        v = op === "+" ? ops.add(v, r) : ops.sub(v, r);
      }
      return v;
    }

    function parseMul() {
      let v = parseUnary();
      while (peek() && (peek().t === "*" || peek().t === "/")) {
        const op = next().t;
        const r = parseUnary();
        v = op === "*" ? ops.mul(v, r) : ops.div(v, r);
      }
      return v;
    }

    function parseUnary() {
      const p = peek();
      if (p && (p.t === "-" || (p.t === "KW" && p.v === "NEG"))) {
        next();
        return ops.neg(parseUnary());
      }
      if (p && p.t === "+") {
        next();
        return parseUnary();
      }
      if (p && (p.t === "~" || (p.t === "KW" && p.v === "NOT"))) {
        next();
        return ops.not(parseUnary());
      }
      return parsePrimary();
    }

    function parsePrimary() {
      const p = peek();
      if (!p) throw new CalcError(ERROR_TYPES.SYNTAX, input.length);
      if (p.t === "NUM") { next(); return p.v; }
      if (p.t === "(") {
        next();
        const v = parseOr();
        const close = next();
        if (!close || close.t !== ")") {
          throw new CalcError(ERROR_TYPES.SYNTAX, p.pos);
        }
        return v;
      }
      throw new CalcError(ERROR_TYPES.SYNTAX, p.pos);
    }

    const res = parseOr();
    if (pos < tokens.length) {
      throw new CalcError(ERROR_TYPES.SYNTAX, tokens[pos].pos);
    }
    return res | 0;
  }

  const api = {
    VALID_BASES,
    parseLiteral,
    formatInt32,
    formatAllBases,
    evaluateBaseN,
    ops,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.EngineBaseN = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
