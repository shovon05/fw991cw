(function (global) {
  "use strict";

  const { CalcError, ERROR_TYPES } =
    typeof module !== "undefined" && module.exports
      ? require("../errors.js")
      : global.EngineErrors;

  const { bigPow, bigAbs } =
    typeof module !== "undefined" && module.exports
      ? require("./rational.js")
      : global.EngineRational;

  const INTERNAL_PREC = 28;

  function roundHalfUpDiv(absNum, den) {
    // Both absNum >= 0n and den > 0n
    const q = absNum / den;
    const r = absNum % den;
    return r * 2n >= den ? q + 1n : q;
  }

  function normalizeParts(sign, coeff, exp10, maxSig = INTERNAL_PREC) {
    if (coeff === 0n || sign === 0) return { sign: 0, coeff: 0n, exp10: 0 };
    let c = coeff;
    let e = exp10;
    const s = c.toString();
    if (s.length > maxSig) {
      const drop = s.length - maxSig;
      const factor = bigPow(10n, BigInt(drop));
      c = roundHalfUpDiv(c, factor);
      e += drop;
    }
    // Strip trailing zeros
    const cs = c.toString();
    let tz = 0;
    while (tz < cs.length && cs[cs.length - 1 - tz] === "0") tz++;
    if (tz > 0) {
      c = c / bigPow(10n, BigInt(tz));
      e += tz;
    }
    return { sign, coeff: c, exp10: e };
  }

  /**
   * Arbitrary-precision base-10 floating-point number: sign * coeff * 10^exp10.
   * Default internal precision is 28 significant digits (well above the 15-digit
   * requirement) so 10+2 display rounding has zero binary-float artifacts.
   */
  class BigDecimal {
    constructor(sign, coeff, exp10, maxSig = INTERNAL_PREC) {
      const n = normalizeParts(sign, coeff < 0n ? -coeff : coeff, exp10, maxSig);
      this.sign = n.sign;
      this.coeff = n.coeff;
      this.exp10 = n.exp10;
    }

    static zero() {
      return ZERO;
    }

    static one() {
      return ONE;
    }

    static from(val) {
      if (val instanceof BigDecimal) return val;
      if (typeof val === "number") {
        if (!Number.isFinite(val)) throw new CalcError(ERROR_TYPES.MATH);
        if (val === 0) return ZERO;
        return BigDecimal.fromString(val.toPrecision(17));
      }
      if (typeof val === "bigint") {
        if (val === 0n) return ZERO;
        return new BigDecimal(val < 0n ? -1 : 1, bigAbs(val), 0);
      }
      return BigDecimal.fromString(String(val));
    }

    static fromString(str) {
      const s = String(str).trim();
      const m = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(s);
      if (!m) throw new CalcError(ERROR_TYPES.SYNTAX);
      const sign = m[1] === "-" ? -1 : 1;
      const intPart = m[2] || "0";
      const fracPart = m[3] || m[4] || "";
      const exp = m[5] ? parseInt(m[5], 10) : 0;
      const digits = intPart + fracPart;
      const mag = BigInt(digits);
      if (mag === 0n) return ZERO;
      return new BigDecimal(sign, mag, exp - fracPart.length);
    }

    static fromRational(rat, prec = INTERNAL_PREC) {
      if (rat.num === 0n) return ZERO;
      const sign = rat.num < 0n ? -1 : 1;
      const a = bigAbs(rat.num);
      const b = rat.den;
      // Scale numerator so quotient has at least prec + 2 digits
      const aLen = a.toString().length;
      const bLen = b.toString().length;
      const shift = Math.max(0, prec + 2 - (aLen - bLen));
      const scaledA = a * bigPow(10n, BigInt(shift));
      const q = roundHalfUpDiv(scaledA, b);
      return new BigDecimal(sign, q, -shift, prec);
    }

    isZero() {
      return this.sign === 0;
    }

    neg() {
      return this.sign === 0 ? ZERO : new BigDecimal(-this.sign, this.coeff, this.exp10);
    }

    abs() {
      return this.sign < 0 ? this.neg() : this;
    }

    /** Base-10 scientific exponent floor(log10(|x|)), or 0 if zero. */
    orderOfMagnitude() {
      if (this.sign === 0) return 0;
      return this.exp10 + this.coeff.toString().length - 1;
    }

    add(other) {
      const b = BigDecimal.from(other);
      if (this.sign === 0) return b;
      if (b.sign === 0) return this;
      // Align exponents; if exponent gap > INTERNAL_PREC + 4, larger dominates
      const diff = this.exp10 - b.exp10;
      if (Math.abs(diff) > INTERNAL_PREC + 6) {
        const magA = this.orderOfMagnitude();
        const magB = b.orderOfMagnitude();
        if (Math.abs(magA - magB) > INTERNAL_PREC + 2) {
          return magA > magB ? this : b;
        }
      }
      const minExp = Math.min(this.exp10, b.exp10);
      const c1 = this.coeff * bigPow(10n, BigInt(this.exp10 - minExp)) * BigInt(this.sign);
      const c2 = b.coeff * bigPow(10n, BigInt(b.exp10 - minExp)) * BigInt(b.sign);
      const sum = c1 + c2;
      if (sum === 0n) return ZERO;
      return new BigDecimal(sum < 0n ? -1 : 1, bigAbs(sum), minExp);
    }

    sub(other) {
      return this.add(BigDecimal.from(other).neg());
    }

    mul(other) {
      const b = BigDecimal.from(other);
      if (this.sign === 0 || b.sign === 0) return ZERO;
      return new BigDecimal(this.sign * b.sign, this.coeff * b.coeff, this.exp10 + b.exp10);
    }

    div(other) {
      const b = BigDecimal.from(other);
      if (b.sign === 0) throw new CalcError(ERROR_TYPES.MATH);
      if (this.sign === 0) return ZERO;
      const extra = INTERNAL_PREC + 4 + b.coeff.toString().length;
      const scaled = this.coeff * bigPow(10n, BigInt(extra));
      const q = roundHalfUpDiv(scaled, b.coeff);
      return new BigDecimal(this.sign * b.sign, q, this.exp10 - b.exp10 - extra);
    }

    cmp(other) {
      const b = BigDecimal.from(other);
      if (this.sign !== b.sign) return this.sign < b.sign ? -1 : 1;
      if (this.sign === 0) return 0;
      const magA = this.orderOfMagnitude();
      const magB = b.orderOfMagnitude();
      if (magA !== magB) return (magA < magB ? -1 : 1) * this.sign;
      const minExp = Math.min(this.exp10, b.exp10);
      const c1 = this.coeff * bigPow(10n, BigInt(this.exp10 - minExp));
      const c2 = b.coeff * bigPow(10n, BigInt(b.exp10 - minExp));
      if (c1 === c2) return 0;
      return (c1 < c2 ? -1 : 1) * this.sign;
    }

    roundSig(digits) {
      if (this.sign === 0) return ZERO;
      if (digits < 1) throw new CalcError(ERROR_TYPES.ARGUMENT);
      return new BigDecimal(this.sign, this.coeff, this.exp10, digits);
    }

    roundFixed(places) {
      if (this.sign === 0) return ZERO;
      const targetExp = -places;
      if (this.exp10 >= targetExp) return this;
      const drop = targetExp - this.exp10;
      const factor = bigPow(10n, BigInt(drop));
      const rounded = roundHalfUpDiv(this.coeff, factor);
      if (rounded === 0n) return ZERO;
      return new BigDecimal(this.sign, rounded, targetExp);
    }

    toNumber() {
      if (this.sign === 0) return 0;
      return parseFloat(this.toString());
    }

    toString() {
      if (this.sign === 0) return "0";
      const s = this.coeff.toString();
      const mag = this.exp10 + s.length - 1;
      const prefix = this.sign < 0 ? "-" : "";
      if (mag >= -6 && mag < 15) {
        if (this.exp10 >= 0) {
          return prefix + s + "0".repeat(this.exp10);
        }
        const dotPos = s.length + this.exp10;
        if (dotPos > 0) {
          return prefix + s.slice(0, dotPos) + "." + s.slice(dotPos);
        }
        return prefix + "0." + "0".repeat(-dotPos) + s;
      }
      const mant = s.length === 1 ? s : `${s[0]}.${s.slice(1)}`;
      return `${prefix}${mant}e${mag >= 0 ? "+" : ""}${mag}`;
    }
  }

  const ZERO = new BigDecimal(0, 0n, 0);
  const ONE = new BigDecimal(1, 1n, 0);

  const api = { BigDecimal, roundHalfUpDiv };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.EngineBigDecimal = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
