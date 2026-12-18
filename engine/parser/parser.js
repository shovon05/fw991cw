(function (global) {
  "use strict";

  const { CalcError, ERROR_TYPES } =
    typeof module !== "undefined" && module.exports
      ? require("../errors.js")
      : global.EngineErrors;

  const { tokenize } =
    typeof module !== "undefined" && module.exports
      ? require("./tokenizer.js")
      : global.EngineTokenizer;

  const MAX_PARSE_DEPTH = 64;

  const MULTI_ARG_ONLY = new Set([
    "integ", "deriv", "sum", "nCr", "nPr", "gcd", "lcm", "Pol", "Rec", "RanInt", "f", "g",
  ]);

  /**
   * Recursive-descent parser producing an AST with source offsets (`pos`).
   * Supports implicit multiplication, right-associative powers, infix nCr/nPr/mod,
   * polar angle operator (∠), DMS (d°m's"), bare single-arg functions (sin30),
   * and stack depth guards (Stack ERROR).
   */
  class Parser {
    constructor(tokens, options = {}) {
      this.tokens = tokens;
      this.pos = 0;
      this.depth = 0;
      this.allowEquation = Boolean(options.allowEquation);
    }

    peek(offset = 0) {
      return this.tokens[this.pos + offset];
    }

    next() {
      return this.tokens[this.pos++];
    }

    enter() {
      this.depth++;
      if (this.depth > MAX_PARSE_DEPTH) {
        const tok = this.peek();
        throw new CalcError(ERROR_TYPES.STACK, tok ? tok.pos : null);
      }
    }

    exit() {
      this.depth--;
    }

    expect(t) {
      const tok = this.next();
      if (!tok || tok.t !== t) {
        const errPos = tok ? tok.pos : (this.tokens.length ? this.tokens[this.tokens.length - 1].end : 0);
        throw new CalcError(ERROR_TYPES.SYNTAX, errPos);
      }
      return tok;
    }

    parse() {
      if (this.tokens.length === 0) {
        return { type: "Empty", pos: 0 };
      }
      if (this.allowEquation) {
        const eqIdx = this.tokens.findIndex((t) => t.t === "=");
        if (eqIdx !== -1) {
          const secondEq = this.tokens.findIndex((t, idx) => idx > eqIdx && t.t === "=");
          if (secondEq !== -1) {
            throw new CalcError(ERROR_TYPES.SYNTAX, this.tokens[secondEq].pos);
          }
          const lhsTokens = this.tokens.slice(0, eqIdx);
          const rhsTokens = this.tokens.slice(eqIdx + 1);
          if (lhsTokens.length === 0 || rhsTokens.length === 0) {
            throw new CalcError(ERROR_TYPES.SYNTAX, this.tokens[eqIdx].pos);
          }
          const lhs = new Parser(lhsTokens).parse();
          const rhs = new Parser(rhsTokens).parse();
          return { type: "Equation", lhs, rhs, pos: this.tokens[eqIdx].pos };
        }
      }

      const node = this.expression();
      if (this.pos < this.tokens.length) {
        throw new CalcError(ERROR_TYPES.SYNTAX, this.tokens[this.pos].pos);
      }
      return node;
    }

    expression() {
      this.enter();
      try {
        let left = this.term();
        while (this.peek() && (this.peek().t === "+" || this.peek().t === "-")) {
          const opTok = this.next();
          const right = this.term();
          left = { type: "Binary", op: opTok.t, left, right, pos: opTok.pos };
        }
        return left;
      } finally {
        this.exit();
      }
    }

    canStartFactor() {
      const p = this.peek();
      return !!p && (p.t === "NUM" || p.t === "(" || p.t === "FUNC" || p.t === "IDENT");
    }

    term() {
      this.enter();
      try {
        let left = this.combinatoric();
        while (
          this.peek() &&
          (this.peek().t === "*" ||
            this.peek().t === "/" ||
            (this.peek().t === "INFIX_OP" && this.peek().v === "mod") ||
            this.canStartFactor())
        ) {
          const tok = this.peek();
          if (tok.t === "*" || tok.t === "/") {
            this.next();
            const right = this.combinatoric();
            left = { type: "Binary", op: tok.t, left, right, pos: tok.pos };
          } else if (tok.t === "INFIX_OP" && tok.v === "mod") {
            this.next();
            const right = this.combinatoric();
            left = { type: "Binary", op: "mod", left, right, pos: tok.pos };
          } else {
            const right = this.combinatoric();
            left = { type: "Binary", op: "*", left, right, implicit: true, pos: tok.pos };
          }
        }
        return left;
      } finally {
        this.exit();
      }
    }

    combinatoric() {
      this.enter();
      try {
        let left = this.unary();
        while (
          this.peek() &&
          this.peek().t === "INFIX_OP" &&
          (this.peek().v === "nCr" || this.peek().v === "nPr")
        ) {
          const opTok = this.next();
          const right = this.unary();
          left = { type: "Binary", op: opTok.v, left, right, pos: opTok.pos };
        }
        return left;
      } finally {
        this.exit();
      }
    }

    unary() {
      this.enter();
      try {
        const p = this.peek();
        if (p && (p.t === "-" || p.t === "+")) {
          this.next();
          const arg = this.unary();
          return { type: "Unary", op: p.t, arg, pos: p.pos };
        }
        return this.polarOp();
      } finally {
        this.exit();
      }
    }

    polarOp() {
      this.enter();
      try {
        const left = this.power();
        if (this.peek() && this.peek().t === "∠") {
          const opTok = this.next();
          const right = this.unary();
          return { type: "Polar", mag: left, angle: right, pos: opTok.pos };
        }
        return left;
      } finally {
        this.exit();
      }
    }

    power() {
      this.enter();
      try {
        const base = this.postfix();
        const p = this.peek();
        if (p && p.t === "^") {
          this.next();
          const exp = this.unary();
          return { type: "Binary", op: "^", left: base, right: exp, pos: p.pos };
        }
        if (p && p.t === "ROOT") {
          this.next();
          const radicand = this.unary();
          return { type: "NthRoot", index: base, radicand, pos: p.pos };
        }
        return base;
      } finally {
        this.exit();
      }
    }

    postfix() {
      this.enter();
      try {
        let node = this.primary();
        while (this.peek()) {
          const p = this.peek();
          if (p.t === "!" || p.t === "%") {
            this.next();
            node = { type: "Postfix", op: p.t, arg: node, pos: p.pos };
          } else if (p.t === "°") {
            this.next();
            let minutes = null;
            let seconds = null;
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
            node = {
              type: "Dms",
              degrees: node,
              minutes: minutes ?? 0,
              seconds: seconds ?? 0,
              hasSub,
              pos: p.pos,
            };
          } else {
            break;
          }
        }
        return node;
      } finally {
        this.exit();
      }
    }

    primary() {
      this.enter();
      try {
        const tok = this.peek();
        if (!tok) {
          const endPos = this.tokens.length ? this.tokens[this.tokens.length - 1].end : 0;
          throw new CalcError(ERROR_TYPES.SYNTAX, endPos);
        }

        if (tok.t === "NUM") {
          this.next();
          return { type: "Num", value: tok.v, raw: tok.raw, pos: tok.pos };
        }

        if (tok.t === "IDENT") {
          this.next();
          return { type: "Ident", name: tok.v, pos: tok.pos };
        }

        if (tok.t === "(") {
          this.next();
          const inner = this.expression();
          this.expect(")");
          return { type: "Group", body: inner, pos: tok.pos };
        }

        if (tok.t === "FUNC") {
          this.next();
          if (this.peek() && this.peek().t === "(") {
            this.next();
            const args = [];
            if (this.peek() && this.peek().t !== ")") {
              args.push(this.expression());
              while (this.peek() && this.peek().t === ",") {
                this.next();
                args.push(this.expression());
              }
            }
            this.expect(")");
            return { type: "Call", name: tok.v, args, pos: tok.pos };
          }
          // Bare single-argument function call without parentheses (e.g. sin30, 2sin30, √9)
          if (MULTI_ARG_ONLY.has(tok.v)) {
            throw new CalcError(ERROR_TYPES.SYNTAX, tok.end);
          }
          const arg = this.unary();
          return { type: "Call", name: tok.v, args: [arg], bare: true, pos: tok.pos };
        }

        throw new CalcError(ERROR_TYPES.SYNTAX, tok.pos);
      } finally {
        this.exit();
      }
    }
  }

  function balanceParens(src) {
    const s = String(src ?? "");
    const opens = (s.match(/\(/g) || []).length;
    const closes = (s.match(/\)/g) || []).length;
    return s + ")".repeat(Math.max(0, opens - closes));
  }

  function parseExpression(src, options = {}) {
    const source = options.autoBalance ? balanceParens(src) : String(src ?? "");
    const tokens = tokenize(source);
    return new Parser(tokens, options).parse();
  }

  const api = {
    Parser,
    parseExpression,
    balanceParens,
    MAX_PARSE_DEPTH,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.EngineParser = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
