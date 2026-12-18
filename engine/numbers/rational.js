(function (global) {
  "use strict";

  const { CalcError, ERROR_TYPES } =
    typeof module !== "undefined" && module.exports
      ? require("../errors.js")
      : global.EngineErrors;

  function bigAbs(n) {
    return n < 0n ? -n : n;
  }

  function bigGcd(a, b) {
    a = bigAbs(a);
    b = bigAbs(b);
    while (b !== 0n) {
      const t = a % b;
      a = b;
      b = t;
    }
    return a === 0n ? 1n : a;
  }

  function bigLcm(a, b) {
    if (a === 0n || b === 0n) return 0n;
    return bigAbs((a / bigGcd(a, b)) * b);
  }

  function bigPow(base, exp) {
    if (exp < 0n) throw new CalcError(ERROR_TYPES.MATH);
    let result = 1n;
    let b = base;
    let e = exp;
    while (e > 0n) {
      if (e & 1n) result *= b;
      e >>= 1n;
      if (e > 0n) b *= b;
    }
    return result;
  }

  /**
   * Exact arbitrary-precision rational number num/den with BigInt numerator and
   * strictly positive BigInt denominator, always kept in lowest terms.
   */
  class Rational {
    constructor(num, den = 1n) {
      if (den === 0n) throw new CalcError(ERROR_TYPES.MATH);
      if (typeof num !== "bigint") num = BigInt(num);
      if (typeof den !== "bigint") den = BigInt(den);
      if (den < 0n) {
        num = -num;
        den = -den;
      }
      if (num === 0n) {
        this.num = 0n;
        this.den = 1n;
      } else {
        const g = bigGcd(num, den);
        this.num = num / g;
        this.den = den / g;
      }
    }

    static of(num, den = 1n) {
      return new Rational(num, den);
    }

    static zero() {
      return ZERO;
    }

    static one() {
      return ONE;
    }

    static fromNumber(x) {
      if (typeof x !== "number" || !Number.isFinite(x)) {
        throw new CalcError(ERROR_TYPES.MATH);
      }
      if (Number.isInteger(x) && Number.isSafeInteger(x)) {
        return new Rational(BigInt(x), 1n);
      }
      return Rational.fromDecimalString(x.toPrecision(15));
    }

    static fromDecimalString(str) {
      const s = String(str).trim();
      const m = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(s);
      if (!m) throw new CalcError(ERROR_TYPES.SYNTAX);
      const sign = m[1] === "-" ? -1n : 1n;
      const intPart = m[2] || "0";
      const fracPart = m[3] || m[4] || "";
      const exp = m[5] ? parseInt(m[5], 10) : 0;
      if (!Number.isFinite(exp) || Math.abs(exp) > 10000) {
        throw new CalcError(ERROR_TYPES.MATH);
      }
      const digits = intPart + fracPart;
      const mag = BigInt(digits);
      if (mag === 0n) return ZERO;
      const netExp = exp - fracPart.length;
      if (netExp >= 0) {
        return new Rational(sign * mag * bigPow(10n, BigInt(netExp)), 1n);
      }
      return new Rational(sign * mag, bigPow(10n, BigInt(-netExp)));
    }

    isZero() {
      return this.num === 0n;
    }

    isOne() {
      return this.num === 1n && this.den === 1n;
    }

    isInteger() {
      return this.den === 1n;
    }

    sign() {
      return this.num < 0n ? -1 : this.num > 0n ? 1 : 0;
    }

    neg() {
      return this.num === 0n ? ZERO : new Rational(-this.num, this.den);
    }

    abs() {
      return this.num < 0n ? this.neg() : this;
    }

    inv() {
      if (this.num === 0n) throw new CalcError(ERROR_TYPES.MATH);
      return new Rational(this.den, this.num);
    }

    add(other) {
      return new Rational(this.num * other.den + other.num * this.den, this.den * other.den);
    }

    sub(other) {
      return new Rational(this.num * other.den - other.num * this.den, this.den * other.den);
    }

    mul(other) {
      return new Rational(this.num * other.num, this.den * other.den);
    }

    div(other) {
      if (other.num === 0n) throw new CalcError(ERROR_TYPES.MATH);
      return new Rational(this.num * other.den, this.den * other.num);
    }

    powInt(n) {
      const exp = typeof n === "bigint" ? n : BigInt(n);
      if (exp === 0n) {
        if (this.num === 0n) return ONE;
        return ONE;
      }
      if (bigAbs(exp) > 10000n) {
        // Guard against unbounded BigInt blowup if non-trivial base
        if (!this.isZero() && !this.isOne() && !(this.num === -1n && this.den === 1n)) {
          throw new CalcError(ERROR_TYPES.MATH);
        }
      }
      if (exp < 0n) {
        if (this.num === 0n) throw new CalcError(ERROR_TYPES.MATH);
        const e = -exp;
        return new Rational(bigPow(this.den, e), bigPow(this.num, e));
      }
      return new Rational(bigPow(this.num, exp), bigPow(this.den, exp));
    }

    cmp(other) {
      const diff = this.num * other.den - other.num * this.den;
      return diff < 0n ? -1 : diff > 0n ? 1 : 0;
    }

    equals(other) {
      return this.num === other.num && this.den === other.den;
    }

    toMixed() {
      const sign = this.num < 0n ? -1 : 1;
      const absNum = bigAbs(this.num);
      const whole = absNum / this.den;
      const rem = absNum % this.den;
      return { sign, whole, num: rem, den: this.den };
    }

    toNumber() {
      if (this.num === 0n) return 0;
      // Scale to preserve precision even when num/den individually exceed Number.MAX_SAFE_INTEGER
      const neg = this.num < 0n;
      const a = bigAbs(this.num);
      const b = this.den;
      const aStr = a.toString();
      const bStr = b.toString();
      if (aStr.length <= 15 && bStr.length <= 15) {
        const v = Number(a) / Number(b);
        return neg ? -v : v;
      }
      const scale = 20;
      const scaled = (a * bigPow(10n, BigInt(scale))) / b;
      const s = scaled.toString().padStart(scale + 1, "0");
      const intPart = s.slice(0, s.length - scale);
      const fracPart = s.slice(s.length - scale);
      const v = parseFloat(`${intPart}.${fracPart}`);
      return neg ? -v : v;
    }

    toDecimalString(sigDigits = 20) {
      if (this.num === 0n) return "0";
      const neg = this.num < 0n;
      const a = bigAbs(this.num);
      const b = this.den;
      const intPart = a / b;
      let rem = a % b;
      if (rem === 0n) return (neg ? "-" : "") + intPart.toString();

      let out = intPart.toString() + ".";
      let count = intPart === 0n ? 0 : intPart.toString().length;
      let seenNonZero = intPart !== 0n;
      while (rem !== 0n && count < sigDigits + 2) {
        rem *= 10n;
        const digit = rem / b;
        rem = rem % b;
        out += digit.toString();
        if (digit !== 0n) seenNonZero = true;
        if (seenNonZero) count++;
      }
      return (neg ? "-" : "") + out;
    }

    toString() {
      return this.den === 1n ? this.num.toString() : `${this.num}/${this.den}`;
    }
  }

  const ZERO = new Rational(0n, 1n);
  const ONE = new Rational(1n, 1n);

  /**
   * Factorize a positive integer (up to 10^10 like fx-991CW, or up to 10^12)
   * into [{ prime: BigInt, exp: number }].
   */
  function primeFactorize(nVal) {
    let n = typeof nVal === "bigint" ? nVal : BigInt(nVal);
    if (n <= 1n) throw new CalcError(ERROR_TYPES.MATH);
    if (n > 1000000000000n) throw new CalcError(ERROR_TYPES.MATH);
    const factors = [];

    let exp = 0;
    while ((n & 1n) === 0n) {
      n >>= 1n;
      exp++;
    }
    if (exp > 0) factors.push({ prime: 2n, exp });

    exp = 0;
    while (n % 3n === 0n) {
      n /= 3n;
      exp++;
    }
    if (exp > 0) factors.push({ prime: 3n, exp });

    let d = 5n;
    let step = 2n;
    while (d * d <= n) {
      if (n % d === 0n) {
        let count = 0;
        while (n % d === 0n) {
          n /= d;
          count++;
        }
        factors.push({ prime: d, exp: count });
      }
      d += step;
      step = 6n - step;
    }
    if (n > 1n) {
      factors.push({ prime: n, exp: 1 });
    }
    return factors;
  }

  /**
   * Extract largest perfect square factor from positive BigInt n:
   * returns { out: BigInt, rad: BigInt } where n = out^2 * rad and rad is square-free.
   */
  function simplifySqrtInt(nVal) {
    const n = typeof nVal === "bigint" ? nVal : BigInt(nVal);
    if (n < 0n) throw new CalcError(ERROR_TYPES.MATH);
    if (n === 0n) return { out: 0n, rad: 1n };
    if (n === 1n) return { out: 1n, rad: 1n };
    if (n > 1000000000000n) return null; // Too large to factorize deterministically

    let out = 1n;
    let rad = 1n;
    const factors = primeFactorize(n);
    for (const { prime, exp } of factors) {
      const pairs = Math.floor(exp / 2);
      if (pairs > 0) out *= bigPow(prime, BigInt(pairs));
      if (exp % 2 === 1) rad *= prime;
    }
    return { out, rad };
  }

  const api = {
    Rational,
    bigAbs,
    bigGcd,
    bigLcm,
    bigPow,
    primeFactorize,
    simplifySqrtInt,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.EngineRational = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
