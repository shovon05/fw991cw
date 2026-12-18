(function (global) {
  "use strict";

  const { CalcError, ERROR_TYPES } =
    typeof module !== "undefined" && module.exports
      ? require("../errors.js")
      : global.EngineErrors;

  // Ordered longest-first so prefixes (e.g. asinh before asin before sin) match cleanly.
  const FUNCS = [
    "asinh", "acosh", "atanh", "asin", "acos", "atan",
    "sinh", "cosh", "tanh", "sin", "cos", "tan",
    "RanInt", "integ", "deriv", "floor", "round", "ceil",
    "sqrt", "cbrt", "conj", "nPr", "nCr", "gcd", "lcm",
    "mod", "Pol", "Rec", "sum", "arg", "abs", "exp", "log", "ln", "Re", "Im", "Rnd",
  ];

  const IDENTS = ["PreAns", "Ans", "Ran#", "pi", "e", "M", "A", "B", "C", "D", "E", "F", "x", "y", "i"];

  /**
   * Tokenize an expression string while preserving exact character offsets (`pos`, `end`)
   * in the original source string for error cursor positioning.
   */
  function tokenize(src) {
    const input = String(src ?? "");
    const tokens = [];
    let i = 0;

    while (i < input.length) {
      const c = input[i];

      if (/\s/.test(c)) {
        i++;
        continue;
      }

      // Numeric literals (including leading dot like .5; lone "." or multiple dots -> Syntax ERROR)
      if ((c >= "0" && c <= "9") || c === ".") {
        const start = i;
        let dots = 0;
        while (i < input.length && ((input[i] >= "0" && input[i] <= "9") || input[i] === ".")) {
          if (input[i] === ".") dots++;
          i++;
        }
        const raw = input.slice(start, i);
        if (raw === "." || dots > 1) {
          throw new CalcError(ERROR_TYPES.SYNTAX, start);
        }
        tokens.push({ t: "NUM", v: parseFloat(raw), raw, pos: start, end: i });
        continue;
      }

      // Special infix nth-root operator: ˣ√
      if (input.startsWith("ˣ√", i)) {
        tokens.push({ t: "ROOT", v: "ˣ√", pos: i, end: i + 2 });
        i += 2;
        continue;
      }

      // Unicode operators & constants
      if (c === "×") { tokens.push({ t: "*", v: "*", pos: i, end: i + 1 }); i++; continue; }
      if (c === "÷") { tokens.push({ t: "/", v: "/", pos: i, end: i + 1 }); i++; continue; }
      if (c === "−") { tokens.push({ t: "-", v: "-", pos: i, end: i + 1 }); i++; continue; }
      if (c === "π") { tokens.push({ t: "IDENT", v: "pi", pos: i, end: i + 1 }); i++; continue; }
      if (c === "√") { tokens.push({ t: "FUNC", v: "sqrt", pos: i, end: i + 1 }); i++; continue; }
      if (c === "∛") { tokens.push({ t: "FUNC", v: "cbrt", pos: i, end: i + 1 }); i++; continue; }
      if (c === "²") {
        tokens.push({ t: "^", v: "^", pos: i, end: i + 1 });
        tokens.push({ t: "NUM", v: 2, raw: "2", pos: i, end: i + 1 });
        i++;
        continue;
      }
      if (c === "³") {
        tokens.push({ t: "^", v: "^", pos: i, end: i + 1 });
        tokens.push({ t: "NUM", v: 3, raw: "3", pos: i, end: i + 1 });
        i++;
        continue;
      }

      // Degree / minute / second markers & polar angle operator
      if (c === "°" || c === "'" || c === "\"" || c === "∠") {
        tokens.push({ t: c, v: c, pos: i, end: i + 1 });
        i++;
        continue;
      }

      // Identifiers & functions
      if (/[a-zA-Z]/.test(c)) {
        if (input.startsWith("Ran#", i)) {
          tokens.push({ t: "IDENT", v: "Ran#", pos: i, end: i + 4 });
          i += 4;
          continue;
        }
        if (input.startsWith("RanInt#", i)) {
          tokens.push({ t: "FUNC", v: "RanInt", pos: i, end: i + 7 });
          i += 7;
          continue;
        }

        let j = i;
        while (j < input.length && /[a-zA-Z]/.test(input[j])) j++;
        const word = input.slice(i, j);

        let matched = null;
        let isFunc = false;

        // Function memory calls f(...) or g(...)
        if ((word === "f" || word === "g") && input[i + 1] === "(") {
          matched = word;
          isFunc = true;
        }

        if (!matched) {
          for (const name of FUNCS) {
            if (word.startsWith(name)) {
              matched = name;
              isFunc = true;
              break;
            }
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

        if (!matched) {
          const lower = word.toLowerCase();
          if (lower.startsWith("preans")) matched = "PreAns";
          else if (lower.startsWith("ans")) matched = "Ans";
          else if (lower.startsWith("pi")) matched = "pi";
        }

        if (!matched) {
          throw new CalcError(ERROR_TYPES.SYNTAX, i);
        }

        const end = i + matched.length;
        // Skip whitespace check for infix vs call
        let nextNonSpace = end;
        while (nextNonSpace < input.length && /\s/.test(input[nextNonSpace])) nextNonSpace++;

        if (isFunc && (matched === "nCr" || matched === "nPr" || matched === "mod") && input[nextNonSpace] !== "(") {
          tokens.push({ t: "INFIX_OP", v: matched, pos: i, end });
        } else {
          tokens.push({ t: isFunc ? "FUNC" : "IDENT", v: matched, pos: i, end });
        }
        i = end;
        continue;
      }

      // Operators and delimiters (including = and : for equations and ratios)
      if ("+-*/^()!%,:=".includes(c)) {
        tokens.push({ t: c, v: c, pos: i, end: i + 1 });
        i++;
        continue;
      }

      throw new CalcError(ERROR_TYPES.SYNTAX, i);
    }

    return tokens;
  }

  const api = { tokenize, FUNCS, IDENTS };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.EngineTokenizer = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
