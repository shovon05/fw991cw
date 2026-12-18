(function (global) {
  "use strict";

  const { CalcError, ERROR_TYPES } =
    typeof module !== "undefined" && module.exports
      ? require("../errors.js")
      : global.EngineErrors;

  const { ExactValue } =
    typeof module !== "undefined" && module.exports
      ? require("./symbolic.js")
      : global.EngineSymbolic;

  function cleanZero(x) {
    return Math.abs(x) < 1e-13 ? 0 : x;
  }

  /**
   * Complex number with numeric { re, im } and optional { exactRe, exactIm }
   * when both components remain representable as ExactValues.
   */
  class ComplexValue {
    constructor(re, im = 0, exactRe = null, exactIm = null) {
      this.re = cleanZero(re);
      this.im = cleanZero(im);
      this.exactRe = exactRe instanceof ExactValue ? exactRe : null;
      this.exactIm = exactIm instanceof ExactValue ? exactIm : null;
    }

    static fromExact(exactRe, exactIm = ExactValue.zero()) {
      return new ComplexValue(exactRe.toNumber(), exactIm.toNumber(), exactRe, exactIm);
    }

    static fromNumbers(re, im = 0) {
      if (!Number.isFinite(re) || !Number.isFinite(im)) {
        throw new CalcError(ERROR_TYPES.MATH);
      }
      return new ComplexValue(re, im, null, null);
    }

    static zero() {
      return C_ZERO;
    }

    static i() {
      return C_I;
    }

    hasExact() {
      return this.exactRe !== null && this.exactIm !== null;
    }

    isReal() {
      return this.im === 0 && (this.exactIm === null || this.exactIm.isZero());
    }

    neg() {
      return new ComplexValue(
        -this.re,
        -this.im,
        this.exactRe ? this.exactRe.neg() : null,
        this.exactIm ? this.exactIm.neg() : null
      );
    }

    conj() {
      return new ComplexValue(
        this.re,
        -this.im,
        this.exactRe,
        this.exactIm ? this.exactIm.neg() : null
      );
    }

    abs() {
      return Math.hypot(this.re, this.im);
    }

    absExact() {
      if (this.hasExact() && !this.exactRe.hasPi() && !this.exactIm.hasPi()) {
        const r2 = this.exactRe.mul(this.exactRe);
        const i2 = this.exactIm.mul(this.exactIm);
        if (r2 && i2) {
          const sum = r2.add(i2);
          if (sum) {
            const sq = sum.sqrt();
            if (sq) return sq;
          }
        }
      }
      return null;
    }

    argRad() {
      if (this.re === 0 && this.im === 0) return 0;
      return Math.atan2(this.im, this.re);
    }

    add(b) {
      const exRe = this.hasExact() && b.hasExact() ? this.exactRe.add(b.exactRe) : null;
      const exIm = this.hasExact() && b.hasExact() ? this.exactIm.add(b.exactIm) : null;
      if (exRe && exIm) return ComplexValue.fromExact(exRe, exIm);
      return ComplexValue.fromNumbers(this.re + b.re, this.im + b.im);
    }

    sub(b) {
      const exRe = this.hasExact() && b.hasExact() ? this.exactRe.sub(b.exactRe) : null;
      const exIm = this.hasExact() && b.hasExact() ? this.exactIm.sub(b.exactIm) : null;
      if (exRe && exIm) return ComplexValue.fromExact(exRe, exIm);
      return ComplexValue.fromNumbers(this.re - b.re, this.im - b.im);
    }

    mul(b) {
      if (this.hasExact() && b.hasExact()) {
        const ac = this.exactRe.mul(b.exactRe);
        const bd = this.exactIm.mul(b.exactIm);
        const ad = this.exactRe.mul(b.exactIm);
        const bc = this.exactIm.mul(b.exactRe);
        if (ac && bd && ad && bc) {
          const re = ac.sub(bd);
          const im = ad.add(bc);
          if (re && im) return ComplexValue.fromExact(re, im);
        }
      }
      return ComplexValue.fromNumbers(
        this.re * b.re - this.im * b.im,
        this.re * b.im + this.im * b.re
      );
    }

    div(b) {
      const d = b.re * b.re + b.im * b.im;
      if (d === 0) throw new CalcError(ERROR_TYPES.MATH);
      if (this.hasExact() && b.hasExact()) {
        const bbRe = b.exactRe.mul(b.exactRe);
        const bbIm = b.exactIm.mul(b.exactIm);
        const denom = bbRe && bbIm ? bbRe.add(bbIm) : null;
        if (denom && !denom.isZero()) {
          const ac = this.exactRe.mul(b.exactRe);
          const bd = this.exactIm.mul(b.exactIm);
          const bc = this.exactIm.mul(b.exactRe);
          const ad = this.exactRe.mul(b.exactIm);
          if (ac && bd && bc && ad) {
            const numRe = ac.add(bd);
            const numIm = bc.sub(ad);
            const qRe = numRe ? numRe.div(denom) : null;
            const qIm = numIm ? numIm.div(denom) : null;
            if (qRe && qIm) return ComplexValue.fromExact(qRe, qIm);
          }
        }
      }
      return ComplexValue.fromNumbers(
        (this.re * b.re + this.im * b.im) / d,
        (this.im * b.re - this.re * b.im) / d
      );
    }

    sqrt() {
      const r = this.abs();
      if (r === 0) return C_ZERO;
      // Exact purely real negative or positive sqrt
      if (this.isReal() && this.exactRe && !this.exactRe.hasPi()) {
        if (this.re >= 0) {
          const s = this.exactRe.sqrt();
          if (s) return ComplexValue.fromExact(s, ExactValue.zero());
        } else {
          const s = this.exactRe.neg().sqrt();
          if (s) return ComplexValue.fromExact(ExactValue.zero(), s);
        }
      }
      const re = Math.sqrt((r + this.re) / 2);
      const im = (this.im < 0 ? -1 : 1) * Math.sqrt((r - this.re) / 2);
      return ComplexValue.fromNumbers(re, im);
    }

    exp() {
      const r = Math.exp(this.re);
      return ComplexValue.fromNumbers(r * Math.cos(this.im), r * Math.sin(this.im));
    }

    ln() {
      const r = this.abs();
      if (r === 0) throw new CalcError(ERROR_TYPES.MATH);
      return ComplexValue.fromNumbers(Math.log(r), this.argRad());
    }

    pow(b) {
      if (this.re === 0 && this.im === 0) {
        if (b.re === 0 && b.im === 0) return ComplexValue.fromExact(ExactValue.one(), ExactValue.zero());
        if (b.re > 0 && b.im === 0) return C_ZERO;
        throw new CalcError(ERROR_TYPES.MATH);
      }
      // Exact integer power when exponent is integer
      if (b.isReal() && Number.isInteger(b.re) && Math.abs(b.re) <= 24 && this.hasExact()) {
        let exp = b.re;
        let base = this;
        if (exp < 0) {
          base = ComplexValue.fromExact(ExactValue.one(), ExactValue.zero()).div(this);
          exp = -exp;
        }
        let acc = ComplexValue.fromExact(ExactValue.one(), ExactValue.zero());
        let cur = base;
        let e = exp;
        let ok = true;
        while (e > 0) {
          if (e & 1) {
            acc = acc.mul(cur);
            if (!acc.hasExact()) { ok = false; break; }
          }
          e >>= 1;
          if (e > 0) {
            cur = cur.mul(cur);
            if (!cur.hasExact()) { ok = false; break; }
          }
        }
        if (ok) return acc;
      }
      return b.mul(this.ln()).exp();
    }

    sin() {
      return ComplexValue.fromNumbers(
        Math.sin(this.re) * Math.cosh(this.im),
        Math.cos(this.re) * Math.sinh(this.im)
      );
    }

    cos() {
      return ComplexValue.fromNumbers(
        Math.cos(this.re) * Math.cosh(this.im),
        -Math.sin(this.re) * Math.sinh(this.im)
      );
    }

    tan() {
      return this.sin().div(this.cos());
    }

    sinh() {
      return this.exp().sub(this.neg().exp()).div(ComplexValue.fromNumbers(2, 0));
    }

    cosh() {
      return this.exp().add(this.neg().exp()).div(ComplexValue.fromNumbers(2, 0));
    }

    tanh() {
      return this.sinh().div(this.cosh());
    }

    asin() {
      const one = ComplexValue.fromNumbers(1, 0);
      const inside = C_I.mul(this).add(one.sub(this.mul(this)).sqrt());
      return ComplexValue.fromNumbers(0, -1).mul(inside.ln());
    }

    acos() {
      const one = ComplexValue.fromNumbers(1, 0);
      const inside = this.add(C_I.mul(one.sub(this.mul(this)).sqrt()));
      return ComplexValue.fromNumbers(0, -1).mul(inside.ln());
    }

    atan() {
      const one = ComplexValue.fromNumbers(1, 0);
      const iz = C_I.mul(this);
      return ComplexValue.fromNumbers(0, 0.5).mul(one.add(iz).div(one.sub(iz)).ln());
    }

    asinh() {
      const one = ComplexValue.fromNumbers(1, 0);
      return this.add(this.mul(this).add(one).sqrt()).ln();
    }

    acosh() {
      const one = ComplexValue.fromNumbers(1, 0);
      return this.add(this.add(one).sqrt().mul(this.sub(one).sqrt())).ln();
    }

    atanh() {
      const one = ComplexValue.fromNumbers(1, 0);
      return ComplexValue.fromNumbers(0.5, 0).mul(one.add(this).div(one.sub(this)).ln());
    }
  }

  const C_ZERO = new ComplexValue(0, 0, ExactValue.zero(), ExactValue.zero());
  const C_I = new ComplexValue(0, 1, ExactValue.zero(), ExactValue.one());

  const api = { ComplexValue };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.EngineComplex = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
