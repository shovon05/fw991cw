(function (global) {
  "use strict";

  const { CalcError, ERROR_TYPES } =
    typeof module !== "undefined" && module.exports
      ? require("../errors.js")
      : global.EngineErrors;

  const { Rational, bigGcd, bigLcm } =
    typeof module !== "undefined" && module.exports
      ? require("../numbers/rational.js")
      : global.EngineRational;

  const { ExactValue, exactTrig15, matchMultipleOf15Deg, exactInverseTrig } =
    typeof module !== "undefined" && module.exports
      ? require("../numbers/symbolic.js")
      : global.EngineSymbolic;

  const { ComplexValue } =
    typeof module !== "undefined" && module.exports
      ? require("../numbers/complex.js")
      : global.EngineComplex;

  const { parseExpression } =
    typeof module !== "undefined" && module.exports
      ? require("../parser/parser.js")
      : global.EngineParser;

  const { integrateGK, differentiate } =
    typeof module !== "undefined" && module.exports
      ? require("./numerical.js")
      : global.EngineNumerical;

  // Complete CODATA SI scientific constants (fx-991CW set)
  const PHYS_CONSTS = Object.freeze([
    // Universal
    { symbol: "c0", name: "Speed of light", value: 299792458, unit: "m/s", cat: "Universal" },
    { symbol: "h", name: "Planck constant", value: 6.62607015e-34, unit: "J·s", cat: "Universal" },
    { symbol: "ħ", name: "Reduced Planck", value: 1.054571817e-34, unit: "J·s", cat: "Universal" },
    { symbol: "G", name: "Gravitation const", value: 6.6743e-11, unit: "m³/kg·s²", cat: "Universal" },
    { symbol: "ε0", name: "Electric const", value: 8.8541878128e-12, unit: "F/m", cat: "Electromagnetic" },
    { symbol: "μ0", name: "Magnetic const", value: 1.25663706212e-6, unit: "N/A²", cat: "Electromagnetic" },
    { symbol: "Z0", name: "Vacuum impedance", value: 376.730313668, unit: "Ω", cat: "Electromagnetic" },
    // Electromagnetic & Atomic
    { symbol: "e", name: "Elementary charge", value: 1.602176634e-19, unit: "C", cat: "Electromagnetic" },
    { symbol: "Φ0", name: "Mag flux quantum", value: 2.067833848e-15, unit: "Wb", cat: "Electromagnetic" },
    { symbol: "μB", name: "Bohr magneton", value: 9.2740100783e-24, unit: "J/T", cat: "Atomic" },
    { symbol: "μN", name: "Nuclear magneton", value: 5.0507837461e-27, unit: "J/T", cat: "Atomic" },
    { symbol: "me", name: "Electron mass", value: 9.1093837015e-31, unit: "kg", cat: "Atomic" },
    { symbol: "mp", name: "Proton mass", value: 1.67262192369e-27, unit: "kg", cat: "Atomic" },
    { symbol: "mn", name: "Neutron mass", value: 1.67492749804e-27, unit: "kg", cat: "Atomic" },
    { symbol: "mu", name: "Atomic mass const", value: 1.6605390666e-27, unit: "kg", cat: "Atomic" },
    { symbol: "a0", name: "Bohr radius", value: 5.29177210903e-11, unit: "m", cat: "Atomic" },
    { symbol: "α", name: "Fine-structure", value: 7.2973525693e-3, unit: "1", cat: "Atomic" },
    { symbol: "R∞", name: "Rydberg const", value: 10973731.56816, unit: "m⁻¹", cat: "Atomic" },
    { symbol: "re", name: "Class electron rad", value: 2.8179403262e-15, unit: "m", cat: "Atomic" },
    // Physico-chemical
    { symbol: "NA", name: "Avogadro const", value: 6.02214076e23, unit: "mol⁻¹", cat: "Chemical" },
    { symbol: "kB", name: "Boltzmann const", value: 1.380649e-23, unit: "J/K", cat: "Chemical" },
    { symbol: "R", name: "Molar gas const", value: 8.314462618, unit: "J/mol·K", cat: "Chemical" },
    { symbol: "F", name: "Faraday const", value: 96485.33212, unit: "C/mol", cat: "Chemical" },
    { symbol: "Vm", name: "Molar vol (273K)", value: 0.02241396954, unit: "m³/mol", cat: "Chemical" },
    { symbol: "σ", name: "Stefan-Boltzmann", value: 5.670374419e-8, unit: "W/m²·K⁴", cat: "Chemical" },
    { symbol: "c1", name: "First radiation", value: 3.741771852e-16, unit: "W·m²", cat: "Chemical" },
    { symbol: "c2", name: "Second radiation", value: 0.01438776877, unit: "m·K", cat: "Chemical" },
    // Adopted / Mechanical
    { symbol: "g", name: "Std gravity", value: 9.80665, unit: "m/s²", cat: "Adopted" },
    { symbol: "atm", name: "Std atmosphere", value: 101325, unit: "Pa", cat: "Adopted" },
    { symbol: "t0", name: "Ice point", value: 273.15, unit: "K", cat: "Adopted" },
  ]);

  // Unit conversion categories and exact conversion functions
  const UNIT_CONVERSIONS = Object.freeze([
    // Length
    { id: "in->cm", from: "in", to: "cm", cat: "Length", factor: 2.54 },
    { id: "cm->in", from: "cm", to: "in", cat: "Length", factor: 1 / 2.54 },
    { id: "ft->m", from: "ft", to: "m", cat: "Length", factor: 0.3048 },
    { id: "m->ft", from: "m", to: "ft", cat: "Length", factor: 1 / 0.3048 },
    { id: "yd->m", from: "yd", to: "m", cat: "Length", factor: 0.9144 },
    { id: "m->yd", from: "m", to: "yd", cat: "Length", factor: 1 / 0.9144 },
    { id: "mile->km", from: "mile", to: "km", cat: "Length", factor: 1.609344 },
    { id: "km->mile", from: "km", to: "mile", cat: "Length", factor: 1 / 1.609344 },
    { id: "nmi->m", from: "nmi", to: "m", cat: "Length", factor: 1852 },
    { id: "m->nmi", from: "m", to: "nmi", cat: "Length", factor: 1 / 1852 },
    { id: "pc->km", from: "pc", to: "km", cat: "Length", factor: 3.0856775814913673e13 },
    { id: "km->pc", from: "km", to: "pc", cat: "Length", factor: 1 / 3.0856775814913673e13 },
    // Area
    { id: "acre->m2", from: "acre", to: "m²", cat: "Area", factor: 4046.8564224 },
    { id: "m2->acre", from: "m²", to: "acre", cat: "Area", factor: 1 / 4046.8564224 },
    // Volume
    { id: "galUS->L", from: "gal(US)", to: "L", cat: "Volume", factor: 3.785411784 },
    { id: "L->galUS", from: "L", to: "gal(US)", cat: "Volume", factor: 1 / 3.785411784 },
    { id: "galUK->L", from: "gal(UK)", to: "L", cat: "Volume", factor: 4.54609 },
    { id: "L->galUK", from: "L", to: "gal(UK)", cat: "Volume", factor: 1 / 4.54609 },
    // Mass
    { id: "oz->g", from: "oz", to: "g", cat: "Mass", factor: 28.349523125 },
    { id: "g->oz", from: "g", to: "oz", cat: "Mass", factor: 1 / 28.349523125 },
    { id: "lb->kg", from: "lb", to: "kg", cat: "Mass", factor: 0.45359237 },
    { id: "kg->lb", from: "kg", to: "lb", cat: "Mass", factor: 1 / 0.45359237 },
    // Velocity
    { id: "km/h->m/s", from: "km/h", to: "m/s", cat: "Velocity", factor: 1 / 3.6 },
    { id: "m/s->km/h", from: "m/s", to: "km/h", cat: "Velocity", factor: 3.6 },
    // Pressure
    { id: "atm->Pa", from: "atm", to: "Pa", cat: "Pressure", factor: 101325 },
    { id: "Pa->atm", from: "Pa", to: "atm", cat: "Pressure", factor: 1 / 101325 },
    { id: "mmHg->Pa", from: "mmHg", to: "Pa", cat: "Pressure", factor: 133.322387415 },
    { id: "Pa->mmHg", from: "Pa", to: "mmHg", cat: "Pressure", factor: 1 / 133.322387415 },
    { id: "psi->kPa", from: "lbf/in²", to: "kPa", cat: "Pressure", factor: 6.894757293168361 },
    { id: "kPa->psi", from: "kPa", to: "lbf/in²", cat: "Pressure", factor: 1 / 6.894757293168361 },
    // Energy & Power
    { id: "cal->J", from: "cal", to: "J", cat: "Energy", factor: 4.184 },
    { id: "J->cal", from: "J", to: "cal", cat: "Energy", factor: 1 / 4.184 },
    { id: "kgf*m->J", from: "kgf·m", to: "J", cat: "Energy", factor: 9.80665 },
    { id: "J->kgf*m", from: "J", to: "kgf·m", cat: "Energy", factor: 1 / 9.80665 },
    { id: "hp->kW", from: "hp", to: "kW", cat: "Power", factor: 0.7456998715822702 },
    { id: "kW->hp", from: "kW", to: "hp", cat: "Power", factor: 1 / 0.7456998715822702 },
    // Temperature (affine)
    { id: "F->C", from: "°F", to: "°C", cat: "Temperature", convert: (x) => ((x - 32) * 5) / 9 },
    { id: "C->F", from: "°C", to: "°F", cat: "Temperature", convert: (x) => (x * 9) / 5 + 32 },
  ]);

  function convertUnit(value, conversionId) {
    if (!Number.isFinite(value)) throw new CalcError(ERROR_TYPES.MATH);
    const entry = UNIT_CONVERSIONS.find((c) => c.id === conversionId);
    if (!entry) throw new CalcError(ERROR_TYPES.ARGUMENT);
    return entry.convert ? entry.convert(value) : value * entry.factor;
  }

  /* ---- Numerical helpers ---- */

  function gammaFactorial(x) {
    if (x < 0 || !Number.isFinite(x)) throw new CalcError(ERROR_TYPES.MATH);
    if (Number.isInteger(x)) {
      if (x > 170) throw new CalcError(ERROR_TYPES.MATH);
      let r = 1;
      for (let k = 2; k <= x; k++) r *= k;
      return r;
    }
    if (x > 170) throw new CalcError(ERROR_TYPES.MATH);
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
      throw new CalcError(ERROR_TYPES.MATH);
    }
    if (r > n - r) r = n - r;
    let res = 1;
    for (let i = 1; i <= r; i++) {
      res = (res * (n - r + i)) / i;
      if (!Number.isFinite(res)) throw new CalcError(ERROR_TYPES.MATH);
    }
    return Math.round(res);
  }

  function nPr(n, r) {
    if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
      throw new CalcError(ERROR_TYPES.MATH);
    }
    let res = 1;
    for (let i = 0; i < r; i++) {
      res *= n - i;
      if (!Number.isFinite(res)) throw new CalcError(ERROR_TYPES.MATH);
    }
    return res;
  }

  function gcdNum(a, b) {
    if (!Number.isInteger(a) || !Number.isInteger(b)) throw new CalcError(ERROR_TYPES.ARGUMENT);
    return Number(bigGcd(BigInt(a), BigInt(b)));
  }

  function lcmNum(a, b) {
    if (!Number.isInteger(a) || !Number.isInteger(b)) throw new CalcError(ERROR_TYPES.ARGUMENT);
    return Number(bigLcm(BigInt(a), BigInt(b)));
  }

  function nthRoot(n, x) {
    if (n === 0 || !Number.isFinite(n) || !Number.isFinite(x)) throw new CalcError(ERROR_TYPES.MATH);
    if (x < 0) {
      if (Number.isInteger(n) && Math.abs(n) % 2 === 1) {
        return -Math.pow(-x, 1 / n);
      }
      throw new CalcError(ERROR_TYPES.MATH);
    }
    return Math.pow(x, 1 / n);
  }

  function cleanTrigResidual(val, angleRad) {
    if (Math.abs(val) < 1e-13 && Math.abs(angleRad) > 1e-10) return 0;
    return val;
  }

  function toRad(v, angleMode) {
    if (angleMode === "DEG") {
      const mod = ((v % 360) + 360) % 360;
      return (mod * Math.PI) / 180;
    }
    if (angleMode === "GRAD") {
      const mod = ((v % 400) + 400) % 400;
      return (mod * Math.PI) / 200;
    }
    return v;
  }

  function fromRad(v, angleMode) {
    if (angleMode === "DEG") return (v * 180) / Math.PI;
    if (angleMode === "GRAD") return (v * 200) / Math.PI;
    return v;
  }

  function wrapReal(exact, numericFallback) {
    if (exact instanceof ExactValue) {
      return { exact, value: exact.toNumber() };
    }
    if (!Number.isFinite(numericFallback)) throw new CalcError(ERROR_TYPES.MATH);
    return { exact: null, value: Object.is(numericFallback, -0) ? 0 : numericFallback };
  }

  function exactFromVar(v) {
    if (v instanceof ExactValue) return v;
    if (typeof v === "number") {
      if (!Number.isFinite(v)) throw new CalcError(ERROR_TYPES.MATH);
      if (Number.isInteger(v) && Number.isSafeInteger(v)) {
        return ExactValue.fromInt(v);
      }
    }
    return null;
  }

  /**
   * Round a numeric value according to the active display format settings (Rnd function).
   */
  function roundBySettings(x, settings = {}) {
    if (!Number.isFinite(x)) throw new CalcError(ERROR_TYPES.MATH);
    if (x === 0) return 0;
    const mode = settings.numberFormat || "NORM1";
    if (mode === "FIX") {
      const d = settings.fixDigits ?? 2;
      const f = Math.pow(10, d);
      return Math.round(x * f) / f;
    }
    if (mode === "SCI") {
      const sig = settings.sciDigits ?? 3;
      return parseFloat(x.toExponential(Math.max(0, sig - 1)));
    }
    return parseFloat(x.toPrecision(10));
  }

  const MAX_CALL_DEPTH = 48;

  /**
   * Evaluate a parsed AST in REAL mode, propagating ExactValue where possible.
   */
  function evalRealNode(node, ctx, sideOutput, callDepth = 0) {
    if (callDepth > MAX_CALL_DEPTH) throw new CalcError(ERROR_TYPES.STACK, node.pos);
    const angleMode = ctx.angleMode || "DEG";

    switch (node.type) {
      case "Empty":
        return wrapReal(ExactValue.zero(), 0);

      case "Num": {
        let exact = null;
        try {
          exact = ExactValue.fromRational(Rational.fromDecimalString(node.raw));
        } catch (_) {
          exact = null;
        }
        return wrapReal(exact, node.value);
      }

      case "Group":
        return evalRealNode(node.body, ctx, sideOutput, callDepth);

      case "Ident": {
        switch (node.name) {
          case "pi":
            return wrapReal(ExactValue.fromPi(Rational.one()), Math.PI);
          case "e":
            return wrapReal(null, Math.E);
          case "Ans": {
            const ex = ctx.ansExact instanceof ExactValue ? ctx.ansExact : exactFromVar(ctx.ans ?? 0);
            return wrapReal(ex, ctx.ans ?? 0);
          }
          case "PreAns": {
            const ex = ctx.preAnsExact instanceof ExactValue ? ctx.preAnsExact : exactFromVar(ctx.preAns ?? 0);
            return wrapReal(ex, ctx.preAns ?? 0);
          }
          case "M":
            return wrapReal(exactFromVar(ctx.memory ?? 0), ctx.memory ?? 0);
          case "Ran#":
            return wrapReal(null, Math.random());
          case "i":
            throw new CalcError(ERROR_TYPES.MATH, node.pos);
          default: {
            const val = ctx.vars && node.name in ctx.vars ? ctx.vars[node.name] : 0;
            return wrapReal(exactFromVar(val), typeof val === "number" ? val : (val?.toNumber?.() ?? 0));
          }
        }
      }

      case "Unary": {
        const inner = evalRealNode(node.arg, ctx, sideOutput, callDepth);
        if (node.op === "+") return inner;
        return wrapReal(inner.exact ? inner.exact.neg() : null, -inner.value);
      }

      case "Postfix": {
        const inner = evalRealNode(node.arg, ctx, sideOutput, callDepth);
        if (node.op === "!") {
          if (inner.exact && inner.exact.isRational()) {
            const q = inner.exact.asRational();
            if (q.isInteger() && q.sign() >= 0 && q.num <= 20n) {
              let f = 1n;
              for (let k = 2n; k <= q.num; k++) f *= k;
              return wrapReal(ExactValue.fromRational(Rational.of(f, 1n)), Number(f));
            }
          }
          return wrapReal(null, gammaFactorial(inner.value));
        }
        if (node.op === "%") {
          const ex = inner.exact ? inner.exact.mul(ExactValue.fromRational(Rational.of(1n, 100n))) : null;
          return wrapReal(ex, inner.value / 100);
        }
        throw new CalcError(ERROR_TYPES.SYNTAX, node.pos);
      }

      case "Dms": {
        const deg = evalRealNode(node.degrees, ctx, sideOutput, callDepth);
        if (node.hasSub) {
          const sign = deg.value < 0 ? -1 : 1;
          const num = sign * (Math.abs(deg.value) + node.minutes / 60 + node.seconds / 3600);
          let ex = null;
          if (deg.exact && deg.exact.isRational()) {
            const mRat = Rational.fromNumber(node.minutes).div(Rational.of(60n, 1n));
            const sRat = Rational.fromNumber(node.seconds).div(Rational.of(3600n, 1n));
            const absDeg = deg.exact.asRational().abs();
            const sum = absDeg.add(mRat).add(sRat);
            ex = ExactValue.fromRational(deg.exact.asRational().sign() < 0 ? sum.neg() : sum);
          }
          return wrapReal(ex, num);
        }
        if (angleMode === "RAD") {
          const ex = deg.exact && deg.exact.isRational()
            ? ExactValue.fromPi(deg.exact.asRational().div(Rational.of(180n, 1n)))
            : null;
          return wrapReal(ex, (deg.value * Math.PI) / 180);
        }
        if (angleMode === "GRAD") {
          const ex = deg.exact && deg.exact.isRational()
            ? ExactValue.fromRational(deg.exact.asRational().mul(Rational.of(200n, 180n)))
            : null;
          return wrapReal(ex, (deg.value * 200) / 180);
        }
        return deg;
      }

      case "Polar":
        throw new CalcError(ERROR_TYPES.MATH, node.pos);

      case "NthRoot": {
        const idx = evalRealNode(node.index, ctx, sideOutput, callDepth);
        const rad = evalRealNode(node.radicand, ctx, sideOutput, callDepth);
        if (idx.exact && idx.exact.isRational() && idx.exact.asRational().equals(Rational.of(2n, 1n)) && rad.exact) {
          const sq = rad.exact.sqrt();
          if (sq) return wrapReal(sq, sq.toNumber());
        }
        return wrapReal(null, nthRoot(idx.value, rad.value));
      }

      case "Binary": {
        const l = evalRealNode(node.left, ctx, sideOutput, callDepth);
        const r = evalRealNode(node.right, ctx, sideOutput, callDepth);
        switch (node.op) {
          case "+":
            return wrapReal(l.exact && r.exact ? l.exact.add(r.exact) : null, l.value + r.value);
          case "-":
            return wrapReal(l.exact && r.exact ? l.exact.sub(r.exact) : null, l.value - r.value);
          case "*":
            return wrapReal(l.exact && r.exact ? l.exact.mul(r.exact) : null, l.value * r.value);
          case "/":
            if (r.value === 0) throw new CalcError(ERROR_TYPES.MATH, node.pos);
            return wrapReal(l.exact && r.exact ? l.exact.div(r.exact) : null, l.value / r.value);
          case "^": {
            if (l.exact && r.exact && r.exact.isRational()) {
              const expRat = r.exact.asRational();
              if (expRat.isInteger()) {
                const expNum = Number(expRat.num);
                if (Number.isSafeInteger(expNum)) {
                  if (l.value === 0 && expNum < 0) throw new CalcError(ERROR_TYPES.MATH, node.pos);
                  const ex = l.exact.powInt(expRat.num);
                  if (ex) return wrapReal(ex, ex.toNumber());
                }
              }
              // Rational fractional power 1/2 -> sqrt
              if (expRat.equals(Rational.of(1n, 2n))) {
                const sq = l.exact.sqrt();
                if (sq) return wrapReal(sq, sq.toNumber());
              }
            }
            if (l.value === 0 && r.value < 0) throw new CalcError(ERROR_TYPES.MATH, node.pos);
            if (l.value < 0 && !Number.isInteger(r.value)) {
              // Check odd denominator rational exponent like (-8)^(1/3) if exact
              if (r.exact && r.exact.isRational()) {
                const q = r.exact.asRational();
                if (q.den % 2n === 1n) {
                  const mag = Math.pow(-l.value, r.value);
                  const sign = q.num % 2n === 0n ? 1 : -1;
                  return wrapReal(null, sign * mag);
                }
              }
              throw new CalcError(ERROR_TYPES.MATH, node.pos);
            }
            const pw = Math.pow(l.value, r.value);
            if (!Number.isFinite(pw)) throw new CalcError(ERROR_TYPES.MATH, node.pos);
            return wrapReal(null, pw);
          }
          case "nCr": {
            const val = nCr(l.value, r.value);
            return wrapReal(ExactValue.fromInt(val), val);
          }
          case "nPr": {
            const val = nPr(l.value, r.value);
            return wrapReal(ExactValue.fromInt(val), val);
          }
          case "mod": {
            if (r.value === 0) throw new CalcError(ERROR_TYPES.MATH, node.pos);
            const val = ((l.value % r.value) + r.value) % r.value;
            return wrapReal(null, val);
          }
          default:
            throw new CalcError(ERROR_TYPES.SYNTAX, node.pos);
        }
      }

      case "Call": {
        const name = node.name;
        const args = node.args;

        // Lazy calculus & summation over `x`
        if (name === "integ" || name === "sum" || name === "deriv") {
          const evalBodyAtX = (xVal) => {
            const localCtx = {
              ...ctx,
              vars: { ...(ctx.vars || {}), x: xVal },
            };
            return evalRealNode(args[0], localCtx, null, callDepth + 1).value;
          };

          if (name === "deriv") {
            if (args.length !== 2) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
            const a = evalRealNode(args[1], ctx, sideOutput, callDepth).value;
            return wrapReal(null, differentiate(evalBodyAtX, a));
          }

          if (args.length !== 3) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          const a = evalRealNode(args[1], ctx, sideOutput, callDepth).value;
          const b = evalRealNode(args[2], ctx, sideOutput, callDepth).value;

          if (name === "sum") {
            const start = Math.ceil(a);
            const end = Math.floor(b);
            if (end - start > 100000) throw new CalcError(ERROR_TYPES.MATH, node.pos);
            let total = 0;
            for (let k = start; k <= end; k++) {
              total += evalBodyAtX(k);
            }
            return wrapReal(null, total);
          }

          // Adaptive Gauss-Kronrod integration
          const res = integrateGK(evalBodyAtX, a, b);
          return wrapReal(null, res.value);
        }

        // Stored function memory f(x) / g(x)
        if (name === "f" || name === "g") {
          if (args.length !== 1) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          const xVal = evalRealNode(args[0], ctx, sideOutput, callDepth).value;
          const fnExpr = ctx.functions && ctx.functions[name];
          if (!fnExpr || !String(fnExpr).trim()) {
            throw new CalcError(ERROR_TYPES.SYNTAX, node.pos);
          }
          const fnAst = parseExpression(fnExpr, { autoBalance: true });
          const localCtx = { ...ctx, vars: { ...(ctx.vars || {}), x: xVal } };
          return evalRealNode(fnAst, localCtx, sideOutput, callDepth + 1);
        }

        // Evaluate arguments eagerly for remaining functions
        const evalArgs = args.map((a) => evalRealNode(a, ctx, sideOutput, callDepth));

        if (name === "nCr") {
          if (evalArgs.length !== 2) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          const v = nCr(evalArgs[0].value, evalArgs[1].value);
          return wrapReal(ExactValue.fromInt(v), v);
        }
        if (name === "nPr") {
          if (evalArgs.length !== 2) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          const v = nPr(evalArgs[0].value, evalArgs[1].value);
          return wrapReal(ExactValue.fromInt(v), v);
        }
        if (name === "gcd") {
          if (evalArgs.length !== 2) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          const v = gcdNum(evalArgs[0].value, evalArgs[1].value);
          return wrapReal(ExactValue.fromInt(v), v);
        }
        if (name === "lcm") {
          if (evalArgs.length !== 2) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          const v = lcmNum(evalArgs[0].value, evalArgs[1].value);
          return wrapReal(ExactValue.fromInt(v), v);
        }
        if (name === "mod") {
          if (evalArgs.length !== 2) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          const b = evalArgs[1].value;
          if (b === 0) throw new CalcError(ERROR_TYPES.MATH, node.pos);
          return wrapReal(null, ((evalArgs[0].value % b) + b) % b);
        }
        if (name === "RanInt") {
          if (evalArgs.length !== 2) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          const a = evalArgs[0].value;
          const b = evalArgs[1].value;
          if (!Number.isInteger(a) || !Number.isInteger(b) || a > b) {
            throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          }
          const v = Math.floor(Math.random() * (b - a + 1)) + a;
          return wrapReal(ExactValue.fromInt(v), v);
        }
        if (name === "round") {
          if (evalArgs.length < 1 || evalArgs.length > 2) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          const digits = evalArgs.length === 2 ? evalArgs[1].value : 0;
          if (!Number.isInteger(digits)) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          const factor = Math.pow(10, digits);
          return wrapReal(null, Math.round(evalArgs[0].value * factor) / factor);
        }
        if (name === "Rnd") {
          if (evalArgs.length !== 1) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          return wrapReal(null, roundBySettings(evalArgs[0].value, ctx.settings));
        }
        if (name === "Pol") {
          if (evalArgs.length !== 2) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          const x = evalArgs[0].value;
          const y = evalArgs[1].value;
          const r = Math.hypot(x, y);
          const theta = fromRad(Math.atan2(y, x), angleMode);
          if (sideOutput) {
            sideOutput.polRec = { r, theta };
            sideOutput.assignVars = { x: r, y: theta };
          }
          return wrapReal(null, r);
        }
        if (name === "Rec") {
          if (evalArgs.length !== 2) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          const r = evalArgs[0].value;
          const theta = evalArgs[1].value;
          if (r < 0) throw new CalcError(ERROR_TYPES.MATH, node.pos);
          const rad = toRad(theta, angleMode);
          const x = cleanTrigResidual(r * Math.cos(rad), rad);
          const y = cleanTrigResidual(r * Math.sin(rad), rad);
          if (sideOutput) {
            sideOutput.polRec = { x, y };
            sideOutput.assignVars = { x, y };
          }
          return wrapReal(null, x);
        }
        if (name === "log") {
          if (evalArgs.length < 1 || evalArgs.length > 2) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
          if (evalArgs.length === 1) {
            const v = evalArgs[0].value;
            if (v <= 0) throw new CalcError(ERROR_TYPES.MATH, node.pos);
            return wrapReal(null, Math.log10(v));
          }
          const base = evalArgs[0].value;
          const v = evalArgs[1].value;
          if (base <= 0 || base === 1 || v <= 0) throw new CalcError(ERROR_TYPES.MATH, node.pos);
          return wrapReal(null, Math.log(v) / Math.log(base));
        }

        if (evalArgs.length !== 1) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
        const arg = evalArgs[0];
        const v = arg.value;

        switch (name) {
          case "sin":
          case "cos":
          case "tan": {
            const k = arg.exact ? matchMultipleOf15Deg(arg.exact, angleMode) : null;
            if (k !== null) {
              const entry = exactTrig15(k);
              const ex = entry[name];
              if (ex === null) throw new CalcError(ERROR_TYPES.MATH, node.pos);
              return wrapReal(ex, ex.toNumber());
            }
            const r = toRad(v, angleMode);
            if (name === "sin") return wrapReal(null, cleanTrigResidual(Math.sin(r), r));
            if (name === "cos") return wrapReal(null, cleanTrigResidual(Math.cos(r), r));
            if (Math.abs(Math.cos(r)) < 1e-12) throw new CalcError(ERROR_TYPES.MATH, node.pos);
            return wrapReal(null, cleanTrigResidual(Math.tan(r), r));
          }
          case "asin":
          case "acos":
          case "atan": {
            if ((name === "asin" || name === "acos") && (v < -1 || v > 1)) {
              throw new CalcError(ERROR_TYPES.MATH, node.pos);
            }
            const ex = arg.exact ? exactInverseTrig(name, arg.exact, angleMode) : null;
            if (ex) return wrapReal(ex, ex.toNumber());
            const res = name === "asin" ? Math.asin(v) : name === "acos" ? Math.acos(v) : Math.atan(v);
            return wrapReal(null, fromRad(res, angleMode));
          }
          case "sinh": return wrapReal(v === 0 ? ExactValue.zero() : null, Math.sinh(v));
          case "cosh": return wrapReal(v === 0 ? ExactValue.one() : null, Math.cosh(v));
          case "tanh": return wrapReal(v === 0 ? ExactValue.zero() : null, Math.tanh(v));
          case "asinh": return wrapReal(v === 0 ? ExactValue.zero() : null, Math.asinh(v));
          case "acosh":
            if (v < 1) throw new CalcError(ERROR_TYPES.MATH, node.pos);
            return wrapReal(v === 1 ? ExactValue.zero() : null, Math.acosh(v));
          case "atanh":
            if (v <= -1 || v >= 1) throw new CalcError(ERROR_TYPES.MATH, node.pos);
            return wrapReal(v === 0 ? ExactValue.zero() : null, Math.atanh(v));
          case "ln":
            if (v <= 0) throw new CalcError(ERROR_TYPES.MATH, node.pos);
            return wrapReal(v === 1 ? ExactValue.zero() : null, Math.log(v));
          case "sqrt": {
            if (v < 0) throw new CalcError(ERROR_TYPES.MATH, node.pos);
            const sq = arg.exact ? arg.exact.sqrt() : null;
            return wrapReal(sq, sq ? sq.toNumber() : Math.sqrt(v));
          }
          case "cbrt":
            return wrapReal(null, Math.cbrt(v));
          case "abs":
            if (arg.exact) {
              return wrapReal(v < 0 ? arg.exact.neg() : arg.exact, Math.abs(v));
            }
            return wrapReal(null, Math.abs(v));
          case "exp":
            return wrapReal(v === 0 ? ExactValue.one() : null, Math.exp(v));
          case "floor":
            return wrapReal(ExactValue.fromInt(Math.floor(v)), Math.floor(v));
          case "ceil":
            return wrapReal(ExactValue.fromInt(Math.ceil(v)), Math.ceil(v));
          case "Re":
            return arg;
          case "Im":
            return wrapReal(ExactValue.zero(), 0);
          case "conj":
            return arg;
          case "arg":
            return wrapReal(v >= 0 ? ExactValue.zero() : null, v >= 0 ? 0 : fromRad(Math.PI, angleMode));
          default:
            throw new CalcError(ERROR_TYPES.SYNTAX, node.pos);
        }
      }

      default:
        throw new CalcError(ERROR_TYPES.SYNTAX, node.pos);
    }
  }

  /**
   * Evaluate a parsed AST in CMPLX mode, propagating exact ComplexValues where possible.
   */
  function evalComplexNode(node, ctx, callDepth = 0) {
    if (callDepth > MAX_CALL_DEPTH) throw new CalcError(ERROR_TYPES.STACK, node.pos);
    const angleMode = ctx.angleMode || "DEG";

    switch (node.type) {
      case "Empty":
        return ComplexValue.zero();

      case "Num": {
        let ex = null;
        try { ex = ExactValue.fromRational(Rational.fromDecimalString(node.raw)); } catch (_) {}
        return ex ? ComplexValue.fromExact(ex, ExactValue.zero()) : ComplexValue.fromNumbers(node.value, 0);
      }

      case "Group":
        return evalComplexNode(node.body, ctx, callDepth);

      case "Ident": {
        switch (node.name) {
          case "i": return ComplexValue.i();
          case "pi": return ComplexValue.fromExact(ExactValue.fromPi(Rational.one()), ExactValue.zero());
          case "e": return ComplexValue.fromNumbers(Math.E, 0);
          case "Ans":
            if (ctx.complexAns instanceof ComplexValue) return ctx.complexAns;
            if (ctx.complexAns && typeof ctx.complexAns === "object") {
              return ComplexValue.fromNumbers(ctx.complexAns.re ?? 0, ctx.complexAns.im ?? 0);
            }
            return ComplexValue.fromNumbers(ctx.ans ?? 0, 0);
          case "M":
            return ComplexValue.fromNumbers(ctx.memory ?? 0, 0);
          default: {
            const val = ctx.vars && node.name in ctx.vars ? ctx.vars[node.name] : 0;
            if (val instanceof ComplexValue) return val;
            if (val && typeof val === "object" && "re" in val) {
              return ComplexValue.fromNumbers(val.re, val.im || 0);
            }
            return ComplexValue.fromNumbers(typeof val === "number" ? val : 0, 0);
          }
        }
      }

      case "Unary": {
        const inner = evalComplexNode(node.arg, ctx, callDepth);
        return node.op === "+" ? inner : inner.neg();
      }

      case "Polar": {
        const mag = evalComplexNode(node.mag, ctx, callDepth);
        const ang = evalComplexNode(node.angle, ctx, callDepth);
        if (!mag.isReal() || !ang.isReal()) throw new CalcError(ERROR_TYPES.MATH, node.pos);
        const rad = toRad(ang.re, angleMode);
        return ComplexValue.fromNumbers(mag.re * Math.cos(rad), mag.re * Math.sin(rad));
      }

      case "Binary": {
        const l = evalComplexNode(node.left, ctx, callDepth);
        const r = evalComplexNode(node.right, ctx, callDepth);
        switch (node.op) {
          case "+": return l.add(r);
          case "-": return l.sub(r);
          case "*": return l.mul(r);
          case "/": return l.div(r);
          case "^": return l.pow(r);
          default: throw new CalcError(ERROR_TYPES.SYNTAX, node.pos);
        }
      }

      case "NthRoot": {
        const idx = evalComplexNode(node.index, ctx, callDepth);
        const rad = evalComplexNode(node.radicand, ctx, callDepth);
        if (!idx.isReal() || idx.re === 0) throw new CalcError(ERROR_TYPES.MATH, node.pos);
        return rad.pow(ComplexValue.fromNumbers(1 / idx.re, 0));
      }

      case "Call": {
        if (node.args.length !== 1) throw new CalcError(ERROR_TYPES.ARGUMENT, node.pos);
        const z = evalComplexNode(node.args[0], ctx, callDepth);
        switch (node.name) {
          case "sqrt": return z.sqrt();
          case "cbrt": return z.pow(ComplexValue.fromNumbers(1 / 3, 0));
          case "exp": return z.exp();
          case "ln": return z.ln();
          case "log": return z.ln().div(ComplexValue.fromNumbers(Math.LN10, 0));
          case "abs": {
            const ex = z.absExact();
            return ex ? ComplexValue.fromExact(ex, ExactValue.zero()) : ComplexValue.fromNumbers(z.abs(), 0);
          }
          case "arg": return ComplexValue.fromNumbers(fromRad(z.argRad(), angleMode), 0);
          case "conj": return z.conj();
          case "Re":
            return z.exactRe
              ? ComplexValue.fromExact(z.exactRe, ExactValue.zero())
              : ComplexValue.fromNumbers(z.re, 0);
          case "Im":
            return z.exactIm
              ? ComplexValue.fromExact(z.exactIm, ExactValue.zero())
              : ComplexValue.fromNumbers(z.im, 0);
          case "sin":
            return z.isReal()
              ? ComplexValue.fromNumbers(cleanTrigResidual(Math.sin(toRad(z.re, angleMode)), toRad(z.re, angleMode)), 0)
              : z.sin();
          case "cos":
            return z.isReal()
              ? ComplexValue.fromNumbers(cleanTrigResidual(Math.cos(toRad(z.re, angleMode)), toRad(z.re, angleMode)), 0)
              : z.cos();
          case "tan":
            return z.isReal()
              ? ComplexValue.fromNumbers(cleanTrigResidual(Math.tan(toRad(z.re, angleMode)), toRad(z.re, angleMode)), 0)
              : z.tan();
          case "asin": {
            const w = z.asin();
            return ComplexValue.fromNumbers(fromRad(w.re, angleMode), w.im);
          }
          case "acos": {
            const w = z.acos();
            return ComplexValue.fromNumbers(fromRad(w.re, angleMode), w.im);
          }
          case "atan": {
            const w = z.atan();
            return ComplexValue.fromNumbers(fromRad(w.re, angleMode), w.im);
          }
          case "sinh": return z.sinh();
          case "cosh": return z.cosh();
          case "tanh": return z.tanh();
          case "asinh": return z.asinh();
          case "acosh": return z.acosh();
          case "atanh": return z.atanh();
          default: throw new CalcError(ERROR_TYPES.SYNTAX, node.pos);
        }
      }

      default:
        throw new CalcError(ERROR_TYPES.SYNTAX, node.pos);
    }
  }

  function evaluateReal(src, ctx = {}) {
    const ast = typeof src === "string" ? parseExpression(src, { autoBalance: true }) : src;
    const sideOutput = { polRec: null, assignVars: null };
    const res = evalRealNode(ast, ctx, sideOutput, 0);
    return {
      value: res.value,
      exact: res.exact,
      polRec: sideOutput.polRec,
      assignVars: sideOutput.assignVars,
    };
  }

  function evaluateComplex(src, ctx = {}) {
    const ast = typeof src === "string" ? parseExpression(src, { autoBalance: true }) : src;
    return evalComplexNode(ast, ctx, 0);
  }

  /**
   * Solve ratio equation a : b = c : d where exactly one of the four entries
   * is the unknown variable "x" (or "?").
   */
  function solveRatio(aSrc, bSrc, cSrc, dSrc, ctx = {}) {
    const raw = [aSrc, bSrc, cSrc, dSrc].map((s) => String(s ?? "").trim());
    const unknowns = raw.map((s) => s === "x" || s === "X" || s === "?").reduce((acc, v) => acc + (v ? 1 : 0), 0);
    if (unknowns !== 1) throw new CalcError(ERROR_TYPES.ARGUMENT);

    const evalSlot = (s) => (s === "x" || s === "X" || s === "?" ? null : evaluateReal(s, ctx));
    const vals = raw.map(evalSlot);
    const idx = vals.indexOf(null);

    const mulExact = (p, q) => (p.exact && q.exact ? p.exact.mul(q.exact) : null);
    const divExact = (num, den) => {
      if (den.value === 0) throw new CalcError(ERROR_TYPES.MATH);
      if (num && den.exact) return num.div(den.exact);
      return null;
    };

    // a/b = c/d => a*d = b*c
    if (idx === 0) {
      const ex = divExact(mulExact(vals[1], vals[2]), vals[3]);
      return wrapReal(ex, (vals[1].value * vals[2].value) / vals[3].value);
    }
    if (idx === 1) {
      const ex = divExact(mulExact(vals[0], vals[3]), vals[2]);
      return wrapReal(ex, (vals[0].value * vals[3].value) / vals[2].value);
    }
    if (idx === 2) {
      const ex = divExact(mulExact(vals[0], vals[3]), vals[1]);
      return wrapReal(ex, (vals[0].value * vals[3].value) / vals[1].value);
    }
    const ex = divExact(mulExact(vals[1], vals[2]), vals[0]);
    return wrapReal(ex, (vals[1].value * vals[2].value) / vals[0].value);
  }

  const api = {
    evaluateReal,
    evaluateComplex,
    evalRealNode,
    evalComplexNode,
    solveRatio,
    convertUnit,
    gammaFactorial,
    nCr,
    nPr,
    gcdNum,
    lcmNum,
    nthRoot,
    toRad,
    fromRad,
    PHYS_CONSTS,
    UNIT_CONVERSIONS,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.EngineEvaluator = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
