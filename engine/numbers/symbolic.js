(function (global) {
  "use strict";

  const { CalcError, ERROR_TYPES } =
    typeof module !== "undefined" && module.exports
      ? require("../errors.js")
      : global.EngineErrors;

  const { Rational, bigAbs, bigGcd, simplifySqrtInt } =
    typeof module !== "undefined" && module.exports
      ? require("./rational.js")
      : global.EngineRational;

  const { BigDecimal } =
    typeof module !== "undefined" && module.exports
      ? require("./bigdecimal.js")
      : global.EngineBigDecimal;

  const MAX_SURD_TERMS = 4;

  /**
   * ExactValue represents:
   *   sum_{r in surds} coeff(r) * sqrt(r)   +   piCoeff * pi
   * where each `r` is a positive square-free BigInt (keyed as string; "1" is rational),
   * and coefficients are exact BigInt Rationals.
   */
  class ExactValue {
    constructor(surdsMap = null, piCoeff = Rational.zero()) {
      this.surds = new Map();
      if (surdsMap) {
        for (const [k, v] of surdsMap.entries()) {
          if (!v.isZero()) this.surds.set(String(k), v);
        }
      }
      this.piCoeff = piCoeff || Rational.zero();
    }

    static zero() {
      return EXACT_ZERO;
    }

    static one() {
      return EXACT_ONE;
    }

    static fromRational(rat) {
      if (rat.isZero()) return EXACT_ZERO;
      const m = new Map();
      m.set("1", rat);
      return new ExactValue(m, Rational.zero());
    }

    static fromInt(n) {
      return ExactValue.fromRational(Rational.of(BigInt(n), 1n));
    }

    static fromPi(coeff = Rational.one()) {
      if (coeff.isZero()) return EXACT_ZERO;
      return new ExactValue(null, coeff);
    }

    static fromSurd(coeff, radBigInt) {
      if (coeff.isZero()) return EXACT_ZERO;
      const rad = BigInt(radBigInt);
      if (rad < 0n) throw new CalcError(ERROR_TYPES.MATH);
      if (rad === 0n) return EXACT_ZERO;
      const simp = simplifySqrtInt(rad);
      if (!simp) return null;
      const totalCoeff = coeff.mul(Rational.of(simp.out, 1n));
      const m = new Map();
      m.set(simp.rad.toString(), totalCoeff);
      return new ExactValue(m, Rational.zero());
    }

    isZero() {
      return this.surds.size === 0 && this.piCoeff.isZero();
    }

    isRational() {
      if (!this.piCoeff.isZero()) return false;
      if (this.surds.size === 0) return true;
      return this.surds.size === 1 && this.surds.has("1");
    }

    hasPi() {
      return !this.piCoeff.isZero();
    }

    hasSurds() {
      for (const k of this.surds.keys()) {
        if (k !== "1") return true;
      }
      return false;
    }

    asRational() {
      if (!this.isRational()) return null;
      return this.surds.get("1") || Rational.zero();
    }

    neg() {
      const m = new Map();
      for (const [k, v] of this.surds.entries()) m.set(k, v.neg());
      return new ExactValue(m, this.piCoeff.neg());
    }

    add(other) {
      if (!(other instanceof ExactValue)) return null;
      const m = new Map(this.surds);
      for (const [k, v] of other.surds.entries()) {
        const cur = m.get(k);
        const next = cur ? cur.add(v) : v;
        if (next.isZero()) m.delete(k);
        else m.set(k, next);
      }
      const nextPi = this.piCoeff.add(other.piCoeff);
      if (m.size > MAX_SURD_TERMS) return null;
      return new ExactValue(m, nextPi);
    }

    sub(other) {
      if (!(other instanceof ExactValue)) return null;
      return this.add(other.neg());
    }

    mul(other) {
      if (!(other instanceof ExactValue)) return null;
      if (this.isZero() || other.isZero()) return EXACT_ZERO;

      // ExactValue cannot multiply two pi terms (pi^2) or pi * non-rational surd
      if (this.hasPi() && other.hasPi()) return null;
      if (this.hasPi() && !other.isRational()) return null;
      if (other.hasPi() && !this.isRational()) return null;

      if (this.hasPi()) {
        const q = other.asRational();
        const m = new Map();
        for (const [k, v] of this.surds.entries()) {
          m.set(k, v.mul(q));
        }
        return new ExactValue(m, this.piCoeff.mul(q));
      }
      if (other.hasPi()) {
        return other.mul(this);
      }

      // Both are pure surd sums
      const m = new Map();
      for (const [k1, c1] of this.surds.entries()) {
        const r1 = BigInt(k1);
        for (const [k2, c2] of other.surds.entries()) {
          const r2 = BigInt(k2);
          const g = bigGcd(r1, r2);
          const rad = (r1 / g) * (r2 / g);
          const coeff = c1.mul(c2).mul(Rational.of(g, 1n));
          const rk = rad.toString();
          const cur = m.get(rk);
          const next = cur ? cur.add(coeff) : coeff;
          if (next.isZero()) m.delete(rk);
          else m.set(rk, next);
        }
      }
      if (m.size > MAX_SURD_TERMS) return null;
      return new ExactValue(m, Rational.zero());
    }

    inv() {
      if (this.isZero()) throw new CalcError(ERROR_TYPES.MATH);
      if (this.hasPi()) return null;
      const entries = [...this.surds.entries()];
      if (entries.length === 1) {
        const [k, c] = entries[0];
        const r = BigInt(k);
        // 1 / (c * sqrt(r)) = sqrt(r) / (c * r)
        const newCoeff = c.mul(Rational.of(r, 1n)).inv();
        const m = new Map([[k, newCoeff]]);
        return new ExactValue(m, Rational.zero());
      }
      if (entries.length === 2) {
        // 1 / (a*sqrt(r1) + b*sqrt(r2)) = (a*sqrt(r1) - b*sqrt(r2)) / (a^2*r1 - b^2*r2)
        const [k1, a] = entries[0];
        const [k2, b] = entries[1];
        const r1 = BigInt(k1);
        const r2 = BigInt(k2);
        const denom = a.mul(a).mul(Rational.of(r1, 1n)).sub(b.mul(b).mul(Rational.of(r2, 1n)));
        if (denom.isZero()) throw new CalcError(ERROR_TYPES.MATH);
        const num = new ExactValue(new Map([[k1, a], [k2, b.neg()]]), Rational.zero());
        return num.mul(ExactValue.fromRational(denom.inv()));
      }
      return null;
    }

    div(other) {
      if (!(other instanceof ExactValue)) return null;
      if (other.isZero()) throw new CalcError(ERROR_TYPES.MATH);
      if (other.isRational()) {
        return this.mul(ExactValue.fromRational(other.asRational().inv()));
      }
      // Special case: (p*pi) / (q*pi) = p/q
      if (this.hasPi() && other.hasPi() && this.surds.size === 0 && other.surds.size === 0) {
        return ExactValue.fromRational(this.piCoeff.div(other.piCoeff));
      }
      const inv = other.inv();
      if (!inv) return null;
      return this.mul(inv);
    }

    powInt(n) {
      const exp = typeof n === "bigint" ? Number(n) : n;
      if (!Number.isInteger(exp)) return null;
      if (exp === 0) return EXACT_ONE;
      if (exp < 0) {
        const inv = this.inv();
        if (!inv) return null;
        return inv.powInt(-exp);
      }
      if (this.isRational()) {
        return ExactValue.fromRational(this.asRational().powInt(exp));
      }
      if (this.hasPi() || exp > 24) return null;
      let res = EXACT_ONE;
      let base = this;
      let e = exp;
      while (e > 0) {
        if (e & 1) {
          res = res.mul(base);
          if (!res) return null;
        }
        e >>= 1;
        if (e > 0) {
          base = base.mul(base);
          if (!base) return null;
        }
      }
      return res;
    }

    sqrt() {
      if (this.isZero()) return EXACT_ZERO;
      if (this.isRational()) {
        const q = this.asRational();
        if (q.sign() < 0) throw new CalcError(ERROR_TYPES.MATH);
        // sqrt(num / den) = sqrt(num * den) / den
        const prod = q.num * q.den;
        const simp = simplifySqrtInt(prod);
        if (!simp) return null;
        return ExactValue.fromSurd(Rational.of(simp.out, q.den), simp.rad);
      }
      // Nested radical sqrt(a + b*sqrt(k)) when a^2 - b^2*k is a rational square
      if (!this.hasPi() && this.surds.size === 2 && this.surds.has("1")) {
        const a = this.surds.get("1");
        let kStr = null;
        let b = null;
        for (const [k, v] of this.surds.entries()) {
          if (k !== "1") { kStr = k; b = v; }
        }
        const k = BigInt(kStr);
        const disc = a.mul(a).sub(b.mul(b).mul(Rational.of(k, 1n)));
        if (disc.sign() >= 0) {
          const sn = simplifySqrtInt(disc.num * disc.den);
          if (sn && sn.rad === 1n) {
            const d = Rational.of(sn.out, disc.den);
            const x = a.add(d).div(Rational.of(2n, 1n));
            const y = a.sub(d).div(Rational.of(2n, 1n));
            if (x.sign() >= 0 && y.sign() >= 0) {
              const sx = ExactValue.fromRational(x).sqrt();
              const sy = ExactValue.fromRational(y).sqrt();
              if (sx && sy) {
                return b.sign() >= 0 ? sx.add(sy) : sx.sub(sy);
              }
            }
          }
        }
      }
      return null;
    }

    equals(other) {
      if (!(other instanceof ExactValue)) return false;
      if (!this.piCoeff.equals(other.piCoeff)) return false;
      if (this.surds.size !== other.surds.size) return false;
      for (const [k, v] of this.surds.entries()) {
        const o = other.surds.get(k);
        if (!o || !v.equals(o)) return false;
      }
      return true;
    }

    toNumber() {
      let sum = 0;
      for (const [k, c] of this.surds.entries()) {
        const r = Number(BigInt(k));
        sum += c.toNumber() * (r === 1 ? 1 : Math.sqrt(r));
      }
      if (!this.piCoeff.isZero()) {
        sum += this.piCoeff.toNumber() * Math.PI;
      }
      return sum;
    }

    toBigDecimal() {
      // Only exact for pure rationals; otherwise use high-precision float bridge
      if (this.isRational()) {
        return BigDecimal.fromRational(this.asRational());
      }
      return BigDecimal.from(this.toNumber());
    }

    /**
     * Check if exact value is small enough to display nicely in symbolic form
     * (avoid showing 50-digit denominators as symbolic fractions on 10+2 LCD).
     */
    isDisplayableExact() {
      const checkRat = (r) => {
        return bigAbs(r.num).toString().length <= 10 && r.den.toString().length <= 7;
      };
      if (!this.piCoeff.isZero() && !checkRat(this.piCoeff)) return false;
      for (const c of this.surds.values()) {
        if (!checkRat(c)) return false;
      }
      return true;
    }
  }

  const EXACT_ZERO = new ExactValue(null, Rational.zero());
  const EXACT_ONE = ExactValue.fromInt(1);

  // Exact trig values at multiples of 15 degrees (k in 0..23 representing k * 15 deg)
  function exactTrig15(kMod24) {
    const k = ((kMod24 % 24) + 24) % 24;
    const half = Rational.of(1n, 2n);
    const quarter = Rational.of(1n, 4n);
    const r2 = (c) => ExactValue.fromSurd(c, 2n);
    const r3 = (c) => ExactValue.fromSurd(c, 3n);
    const r6 = (c) => ExactValue.fromSurd(c, 6n);
    const rat = (n, d = 1n) => ExactValue.fromRational(Rational.of(n, d));

    // Sin table for 0, 15, 30, 45, 60, 75, 90 (indices 0..6)
    const sinQ1 = [
      EXACT_ZERO,                                      // 0
      r6(quarter).sub(r2(quarter)),                    // 15: (√6 - √2)/4
      ExactValue.fromRational(half),                   // 30: 1/2
      r2(quarter.mul(Rational.of(2n, 1n))),            // 45: √2/2
      r3(half),                                        // 60: √3/2
      r6(quarter).add(r2(quarter)),                    // 75: (√6 + √2)/4
      EXACT_ONE,                                       // 90: 1
    ];

    let sinVal;
    if (k <= 6) sinVal = sinQ1[k];
    else if (k <= 12) sinVal = sinQ1[12 - k];
    else if (k <= 18) sinVal = sinQ1[k - 12].neg();
    else sinVal = sinQ1[24 - k].neg();

    // cos(theta) = sin(90 - theta) -> shift index by +6
    const ck = (k + 6) % 24;
    let cosVal;
    if (ck <= 6) cosVal = sinQ1[ck];
    else if (ck <= 12) cosVal = sinQ1[12 - ck];
    else if (ck <= 18) cosVal = sinQ1[ck - 12].neg();
    else cosVal = sinQ1[24 - ck].neg();

    const tanQ1 = [
      EXACT_ZERO,                                      // 0
      rat(2n).sub(r3(Rational.one())),                 // 15: 2 - √3
      r3(Rational.of(1n, 3n)),                         // 30: √3/3
      EXACT_ONE,                                       // 45: 1
      r3(Rational.one()),                              // 60: √3
      rat(2n).add(r3(Rational.one())),                 // 75: 2 + √3
      null,                                            // 90: undefined
    ];
    let tanVal = null;
    if (k !== 6 && k !== 18) {
      const m12 = k % 12;
      tanVal = m12 <= 6 ? tanQ1[m12] : tanQ1[12 - m12].neg();
    }

    return { sin: sinVal, cos: cosVal, tan: tanVal };
  }

  /**
   * If `exactVal` represents an exact multiple of 15 degrees in the active
   * angleMode (DEG: 15*k, RAD: k*pi/12, GRAD: 50*k/3), returns integer k in 0..23.
   */
  function matchMultipleOf15Deg(exactVal, angleMode) {
    if (!(exactVal instanceof ExactValue)) return null;
    if (angleMode === "RAD") {
      if (exactVal.isZero()) return 0;
      if (exactVal.surds.size > 0 || exactVal.piCoeff.isZero()) return null;
      // Check piCoeff / (1/12) = 12 * piCoeff is integer
      const ratio = exactVal.piCoeff.mul(Rational.of(12n, 1n));
      if (!ratio.isInteger()) return null;
      const k = Number(ratio.num % 24n);
      return ((k % 24) + 24) % 24;
    }
    if (!exactVal.isRational()) return null;
    const q = exactVal.asRational();
    const step = angleMode === "GRAD" ? Rational.of(50n, 3n) : Rational.of(15n, 1n);
    const ratio = q.div(step);
    if (!ratio.isInteger()) return null;
    const k = Number(ratio.num % 24n);
    return ((k % 24) + 24) % 24;
  }

  function angleFromDeg15Multiple(k, angleMode) {
    if (angleMode === "RAD") {
      return ExactValue.fromPi(Rational.of(BigInt(k), 12n));
    }
    if (angleMode === "GRAD") {
      return ExactValue.fromRational(Rational.of(BigInt(k) * 50n, 3n));
    }
    return ExactValue.fromInt(k * 15);
  }

  function exactInverseTrig(fnName, exactVal, angleMode) {
    if (!(exactVal instanceof ExactValue) || exactVal.hasPi()) return null;
    if (fnName === "asin" || fnName === "acos") {
      // Check k in -6..6 for sin(k*15 deg)
      for (let k = -6; k <= 6; k++) {
        const entry = exactTrig15(k);
        if (fnName === "asin" && entry.sin.equals(exactVal)) {
          return angleFromDeg15Multiple(k, angleMode);
        }
        if (fnName === "acos" && exactTrig15(6 - k).cos.equals(exactVal)) {
          return angleFromDeg15Multiple(6 - k, angleMode);
        }
      }
      // Also check cos at 0..180 deg (k in 0..12)
      if (fnName === "acos") {
        for (let k = 0; k <= 12; k++) {
          if (exactTrig15(k).cos.equals(exactVal)) {
            return angleFromDeg15Multiple(k, angleMode);
          }
        }
      }
    }
    if (fnName === "atan") {
      for (let k = -5; k <= 5; k++) {
        const entry = exactTrig15(k);
        if (entry.tan && entry.tan.equals(exactVal)) {
          return angleFromDeg15Multiple(k, angleMode);
        }
      }
    }
    return null;
  }

  const api = {
    ExactValue,
    exactTrig15,
    matchMultipleOf15Deg,
    exactInverseTrig,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.EngineSymbolic = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
