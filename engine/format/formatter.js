(function (global) {
  "use strict";

  const { CalcError, ERROR_TYPES } =
    typeof module !== "undefined" && module.exports
      ? require("../errors.js")
      : global.EngineErrors;

  const { Rational, bigAbs, bigLcm } =
    typeof module !== "undefined" && module.exports
      ? require("../numbers/rational.js")
      : global.EngineRational;

  const { BigDecimal } =
    typeof module !== "undefined" && module.exports
      ? require("../numbers/bigdecimal.js")
      : global.EngineBigDecimal;

  const { ExactValue } =
    typeof module !== "undefined" && module.exports
      ? require("../numbers/symbolic.js")
      : global.EngineSymbolic;

  const ENG_SYMBOLS = Object.freeze({
    18: "E",
    15: "P",
    12: "T",
    9: "G",
    6: "M",
    3: "k",
    0: "",
    "-3": "m",
    "-6": "µ",
    "-9": "n",
    "-12": "p",
    "-15": "f",
    "-18": "a",
  });

  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function addDigitSeparator(intPartStr, sep = ",") {
    if (!sep) return intPartStr;
    return intPartStr.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  }

  function formatExponent10Plus2(exp) {
    const sign = exp < 0 ? "-" : "";
    const abs = Math.abs(exp);
    return sign + (abs < 10 ? "0" + abs : String(abs));
  }

  function decimalPartsFromBigDecimal(bd) {
    const s = bd.coeff.toString();
    const mag = bd.exp10 + s.length - 1;
    return { sign: bd.sign, digits: s, exp10: bd.exp10, mag };
  }

  function formatStandardDecimalStr(bd, maxDigits = 10, digitSep = false) {
    if (bd.sign === 0) return "0";
    const rounded = bd.roundSig(maxDigits);
    if (rounded.sign === 0) return "0";
    const { sign, digits, exp10 } = decimalPartsFromBigDecimal(rounded);
    const prefix = sign < 0 ? "-" : "";

    let intStr = "0";
    let fracStr = "";

    if (exp10 >= 0) {
      intStr = digits + "0".repeat(exp10);
    } else {
      const dotPos = digits.length + exp10;
      if (dotPos > 0) {
        intStr = digits.slice(0, dotPos);
        fracStr = digits.slice(dotPos);
      } else {
        intStr = "0";
        fracStr = "0".repeat(-dotPos) + digits;
      }
    }

    if (digitSep) intStr = addDigitSeparator(intStr, ",");
    return fracStr ? `${prefix}${intStr}.${fracStr}` : `${prefix}${intStr}`;
  }

  function formatFixedStr(bd, places, digitSep = false, normExpFallback = true) {
    if (bd.sign === 0) {
      return places === 0 ? "0" : "0." + "0".repeat(places);
    }
    const mag = bd.orderOfMagnitude();
    if (normExpFallback && (mag >= 10 || (mag < -places - 1 && bd.roundFixed(places).sign === 0))) {
      // Fall back to 10-digit scientific if outside 10-digit integer display
      if (mag >= 10) return formatSciPlain(bd, 10);
    }
    const rounded = bd.roundFixed(places);
    if (rounded.sign === 0) {
      return places === 0 ? "0" : "0." + "0".repeat(places);
    }
    const prefix = rounded.sign < 0 ? "-" : "";
    const s = rounded.coeff.toString();
    let intStr;
    let fracStr;
    if (rounded.exp10 >= 0) {
      intStr = s + "0".repeat(rounded.exp10);
      fracStr = "0".repeat(places);
    } else {
      const dotPos = s.length + rounded.exp10;
      if (dotPos > 0) {
        intStr = s.slice(0, dotPos);
        fracStr = s.slice(dotPos).padEnd(places, "0");
      } else {
        intStr = "0";
        fracStr = ("0".repeat(-dotPos) + s).padEnd(places, "0");
      }
    }
    if (digitSep) intStr = addDigitSeparator(intStr, ",");
    return places === 0 ? `${prefix}${intStr}` : `${prefix}${intStr}.${fracStr}`;
  }

  function formatSciParts(bd, sigDigits = 10) {
    if (bd.sign === 0) return { sign: "", mant: "0", exp: 0 };
    const rounded = bd.roundSig(sigDigits);
    const s = rounded.coeff.toString();
    const exp = rounded.exp10 + s.length - 1;
    const mant = s.length === 1 ? s : `${s[0]}.${s.slice(1)}`;
    return { sign: rounded.sign < 0 ? "-" : "", mant, exp };
  }

  function formatSciPlain(bd, sigDigits = 10, padMantissa = false) {
    const p = formatSciParts(bd, sigDigits);
    if (p.mant === "0") return padMantissa && sigDigits > 1 ? `0.${"0".repeat(sigDigits - 1)}×10^00` : "0";
    let mant = p.mant;
    if (padMantissa && sigDigits > 1) {
      if (!mant.includes(".")) mant += ".";
      const currentDigits = mant.replace(".", "").length;
      if (currentDigits < sigDigits) mant += "0".repeat(sigDigits - currentDigits);
    }
    return `${p.sign}${mant}×10^${formatExponent10Plus2(p.exp)}`;
  }

  function formatSciHTML(bd, sigDigits = 10, padMantissa = false) {
    const p = formatSciParts(bd, sigDigits);
    if (p.mant === "0") return "0";
    let mant = p.mant;
    if (padMantissa && sigDigits > 1) {
      if (!mant.includes(".")) mant += ".";
      const currentDigits = mant.replace(".", "").length;
      if (currentDigits < sigDigits) mant += "0".repeat(sigDigits - currentDigits);
    }
    return `${p.sign}${mant}×10<sup>${p.exp}</sup>`;
  }

  function formatNumber(val, settings = {}) {
    const x = val instanceof ExactValue ? val.toNumber() : val;
    if (x === null || x === undefined || typeof x !== "number" || !Number.isFinite(x)) {
      return { plain: "Math ERROR", html: "Math ERROR" };
    }
    const clean = Object.is(x, -0) || Math.abs(x) === 0 ? 0 : x;
    const bd = val instanceof ExactValue && val.isRational()
      ? BigDecimal.fromRational(val.asRational())
      : BigDecimal.from(clean);

    const mode = settings.numberFormat || "NORM1";
    const digitSep = Boolean(settings.digitSeparator);

    if (mode === "FIX") {
      const places = Math.max(0, Math.min(9, settings.fixDigits ?? 2));
      if (bd.sign !== 0 && bd.orderOfMagnitude() >= 10) {
        return {
          plain: formatSciPlain(bd, 10, false),
          html: formatSciHTML(bd, 10, false),
        };
      }
      const s = formatFixedStr(bd, places, digitSep, true);
      return { plain: s, html: escapeHtml(s) };
    }

    if (mode === "SCI") {
      const sig = Math.max(1, Math.min(10, settings.sciDigits ?? 3));
      if (bd.sign === 0) {
        const z = sig === 1 ? "0×10^00" : `0.${"0".repeat(sig - 1)}×10^00`;
        return { plain: z, html: z.replace("×10^", "×10<sup>") + "</sup>" };
      }
      return {
        plain: formatSciPlain(bd, sig, true),
        html: formatSciHTML(bd, sig, true),
      };
    }

    // NORM1: sci when |x| < 10^-2 or |x| >= 10^10
    // NORM2: sci when |x| < 10^-9 or |x| >= 10^10
    if (bd.sign === 0) return { plain: "0", html: "0" };
    const rounded = bd.roundSig(10);
    const mag = rounded.orderOfMagnitude();
    const minExp = mode === "NORM2" ? -9 : -2;
    if (mag >= 10 || mag < minExp) {
      return {
        plain: formatSciPlain(rounded, 10, false),
        html: formatSciHTML(rounded, 10, false),
      };
    }
    const s = formatStandardDecimalStr(rounded, 10, digitSep);
    return { plain: s, html: escapeHtml(s) };
  }

  function formatEngineering(x, settings = {}) {
    if (!Number.isFinite(x)) return { plain: "Math ERROR", html: "Math ERROR" };
    const useSymbol = Boolean(settings.engSymbol);
    const digitSep = Boolean(settings.digitSeparator);
    if (x === 0) {
      return useSymbol ? { plain: "0", html: "0" } : { plain: "0×10^0", html: "0×10<sup>0</sup>" };
    }
    const bd = BigDecimal.from(x).roundSig(10);
    const mag = bd.orderOfMagnitude();
    const exp3 = Math.floor(mag / 3) * 3;
    const shift = bd.exp10 - exp3;
    const mantBd = new BigDecimal(bd.sign, bd.coeff, shift, 10);
    const mantStr = formatStandardDecimalStr(mantBd, 10, digitSep);

    if (useSymbol && String(exp3) in ENG_SYMBOLS) {
      const sym = ENG_SYMBOLS[String(exp3)];
      const plain = `${mantStr}${sym}`;
      return { plain, html: escapeHtml(plain) };
    }
    return {
      plain: `${mantStr}×10^${exp3}`,
      html: `${escapeHtml(mantStr)}×10<sup>${exp3}</sup>`,
    };
  }

  function formatDMS(x) {
    if (!Number.isFinite(x)) return "Math ERROR";
    const sign = x < 0 ? "-" : "";
    const ax = Math.abs(x);
    let d = Math.floor(ax + 1e-12);
    const mFloat = (ax - d) * 60;
    let m = Math.floor(mFloat + 1e-10);
    let s = (mFloat - m) * 60;
    s = Math.round(s * 100) / 100;
    if (s >= 60) { s -= 60; m += 1; }
    if (m >= 60) { m -= 60; d += 1; }
    return `${sign}${d}°${m}'${s}"`;
  }

  /**
   * Format an ExactValue as plain text and HTML (stacked fractions, surds, pi).
   * Returns null if it is not representable cleanly or exceeds display bounds.
   */
  function formatExact(exactVal, settings = {}) {
    if (!(exactVal instanceof ExactValue) || !exactVal.isDisplayableExact()) {
      return null;
    }
    if (exactVal.isZero()) return { plain: "0", html: "0" };

    const improper = settings.fractionMode === "IMPROPER";

    // Case 1: Pure rational
    if (exactVal.isRational()) {
      const q = exactVal.asRational();
      if (q.isInteger()) {
        const s = settings.digitSeparator
          ? (q.num < 0n ? "-" : "") + addDigitSeparator(bigAbs(q.num).toString(), ",")
          : q.num.toString();
        return { plain: s, html: escapeHtml(s) };
      }
      const signStr = q.num < 0n ? "-" : "";
      if (improper) {
        const absNum = bigAbs(q.num).toString();
        const den = q.den.toString();
        return {
          plain: `${signStr}${absNum}/${den}`,
          html: `${signStr}<span class="frac"><span class="fnum">${absNum}</span><span class="fden">${den}</span></span>`,
        };
      }
      const m = q.toMixed();
      if (m.whole === 0n) {
        return {
          plain: `${signStr}${m.num}/${m.den}`,
          html: `${signStr}<span class="frac"><span class="fnum">${m.num}</span><span class="fden">${m.den}</span></span>`,
        };
      }
      return {
        plain: `${signStr}${m.whole} ${m.num}/${m.den}`,
        html: `${signStr}${m.whole}<span class="frac"><span class="fnum">${m.num}</span><span class="fden">${m.den}</span></span>`,
      };
    }

    // Case 2: Pure pi multiple (no other terms)
    if (exactVal.surds.size === 0 && !exactVal.piCoeff.isZero()) {
      const p = exactVal.piCoeff;
      const signStr = p.num < 0n ? "-" : "";
      const absNum = bigAbs(p.num);
      const numText = absNum === 1n ? "π" : `${absNum}π`;
      if (p.den === 1n) {
        return { plain: `${signStr}${numText}`, html: escapeHtml(`${signStr}${numText}`) };
      }
      return {
        plain: `${signStr}${numText}/${p.den}`,
        html: `${signStr}<span class="frac"><span class="fnum">${numText}</span><span class="fden">${p.den}</span></span>`,
      };
    }

    // Case 3: Pure surd terms (combined over common denominator)
    if (!exactVal.hasPi() && exactVal.surds.size > 0) {
      let commonDen = 1n;
      for (const c of exactVal.surds.values()) {
        commonDen = bigLcm(commonDen, c.den);
      }
      const orderedKeys = [...exactVal.surds.keys()].sort((a, b) => {
        const ba = BigInt(a);
        const bb = BigInt(b);
        return ba < bb ? -1 : ba > bb ? 1 : 0;
      });

      const parts = [];
      let leadingSign = "";
      for (let idx = 0; idx < orderedKeys.length; idx++) {
        const k = orderedKeys[idx];
        const c = exactVal.surds.get(k);
        const scaledNum = (c.num * commonDen) / c.den;
        const neg = scaledNum < 0n;
        const absN = bigAbs(scaledNum);
        let termBody;
        if (k === "1") {
          termBody = absN.toString();
        } else {
          termBody = absN === 1n ? `√${k}` : `${absN}√${k}`;
        }
        if (idx === 0) {
          if (neg) leadingSign = "-";
          parts.push(termBody);
        } else {
          parts.push((neg ? " - " : " + ") + termBody);
        }
      }

      // If leading term was negative and there are multiple terms with a denominator, keep sign inside or outside
      let numStr = parts.join("");
      let outerSign = "";
      if (commonDen === 1n) {
        const plain = leadingSign + numStr;
        return { plain, html: escapeHtml(plain) };
      }
      if (orderedKeys.length === 1) {
        outerSign = leadingSign;
      } else {
        numStr = leadingSign + numStr;
      }
      const plain = orderedKeys.length > 1 ? `${outerSign}(${numStr})/${commonDen}` : `${outerSign}${numStr}/${commonDen}`;
      const html = `${outerSign}<span class="frac"><span class="fnum">${escapeHtml(numStr)}</span><span class="fden">${commonDen}</span></span>`;
      return { plain, html };
    }

    // Case 4: Rational + pi sum (e.g. 1 + 2π)
    if (exactVal.hasPi() && exactVal.surds.size === 1 && exactVal.surds.has("1")) {
      const ratPart = formatExact(ExactValue.fromRational(exactVal.surds.get("1")), settings);
      const piPart = formatExact(ExactValue.fromPi(exactVal.piCoeff), settings);
      if (!ratPart || !piPart) return null;
      const negPi = exactVal.piCoeff.sign() < 0;
      const piAbsPlain = negPi ? piPart.plain.slice(1) : piPart.plain;
      const piAbsHtml = negPi ? piPart.html.slice(1) : piPart.html;
      return {
        plain: `${ratPart.plain}${negPi ? " - " : " + "}${piAbsPlain}`,
        html: `${ratPart.html}${negPi ? " - " : " + "}${piAbsHtml}`,
      };
    }

    return null;
  }

  /**
   * Continued-fraction rational approximation fallback for S<>D when ExactValue is unavailable.
   */
  function approxFraction(x, maxDen = 100000) {
    if (!Number.isFinite(x)) return null;
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const whole = Math.floor(ax + 1e-12);
    const frac = ax - whole;
    if (frac < 1e-10) return Rational.of(BigInt(sign * whole), 1n);
    let h1 = 1, h2 = 0, k1 = 0, k2 = 1, b = frac, num = 0, den = 1;
    for (let i = 0; i < 40; i++) {
      const a = Math.floor(b);
      const h = a * h1 + h2;
      const k = a * k1 + k2;
      if (k > maxDen) break;
      num = h; den = k;
      h2 = h1; h1 = h;
      k2 = k1; k1 = k;
      const rem = b - a;
      if (rem < 1e-11) break;
      b = 1 / rem;
    }
    if (den === 0 || Math.abs(ax - (whole + num / den)) > 1e-9) return null;
    const totalNum = BigInt(sign) * (BigInt(whole) * BigInt(den) + BigInt(num));
    return Rational.of(totalNum, BigInt(den));
  }

  const SUP_DIGITS = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
  function toSuperscript(n) {
    return String(n).split("").map((c) => SUP_DIGITS[c] || c).join("");
  }

  function formatPrimeFactors(factors) {
    if (!factors || !factors.length) throw new CalcError(ERROR_TYPES.MATH);
    const plain = factors
      .map((f) => (f.exp === 1 ? f.prime.toString() : `${f.prime}${toSuperscript(f.exp)}`))
      .join(" × ");
    const html = factors
      .map((f) => (f.exp === 1 ? f.prime.toString() : `${f.prime}<sup>${f.exp}</sup>`))
      .join("×");
    return { plain, html };
  }

  function formatComplex(z, settings = {}, polar = false) {
    const angleMode = settings.angleMode || "DEG";
    if (polar) {
      const rExact = z.absExact ? z.absExact() : null;
      const rStr = rExact && settings.exactMode !== false
        ? (formatExact(rExact, settings)?.plain || formatNumber(z.abs(), settings).plain)
        : formatNumber(z.abs(), settings).plain;
      const rHtml = rExact && settings.exactMode !== false
        ? (formatExact(rExact, settings)?.html || formatNumber(z.abs(), settings).html)
        : formatNumber(z.abs(), settings).html;
      let theta = z.argRad();
      if (angleMode === "DEG") theta = (theta * 180) / Math.PI;
      else if (angleMode === "GRAD") theta = (theta * 200) / Math.PI;
      const tFmt = formatNumber(theta, settings);
      return {
        plain: `${rStr}∠${tFmt.plain}`,
        html: `${rHtml}∠${tFmt.html}`,
      };
    }

    const useExact = settings.exactMode !== false && z.hasExact && z.hasExact();
    const reZero = z.re === 0;
    const imZero = z.im === 0;
    if (imZero) {
      if (useExact) {
        const ex = formatExact(z.exactRe, settings);
        if (ex) return ex;
      }
      return formatNumber(z.re, settings);
    }

    const formatImPart = (imVal, exactIm) => {
      if (Math.abs(Math.abs(imVal) - 1) < 1e-13) return { plain: "i", html: "i" };
      if (useExact && exactIm) {
        const absEx = imVal < 0 ? exactIm.neg() : exactIm;
        const ex = formatExact(absEx, settings);
        if (ex) return { plain: `${ex.plain}i`, html: `${ex.html}i` };
      }
      const f = formatNumber(Math.abs(imVal), settings);
      return { plain: `${f.plain}i`, html: `${f.html}i` };
    };

    const imFmt = formatImPart(z.im, z.exactIm);
    if (reZero) {
      const sign = z.im < 0 ? "-" : "";
      return { plain: sign + imFmt.plain, html: sign + imFmt.html };
    }

    let reFmt;
    if (useExact && z.exactRe) reFmt = formatExact(z.exactRe, settings);
    if (!reFmt) reFmt = formatNumber(z.re, settings);

    const op = z.im < 0 ? "−" : "+";
    return {
      plain: `${reFmt.plain}${op}${imFmt.plain}`,
      html: `${reFmt.html}${op}${imFmt.html}`,
    };
  }

  const api = {
    ENG_SYMBOLS,
    escapeHtml,
    formatNumber,
    formatEngineering,
    formatDMS,
    formatExact,
    approxFraction,
    formatPrimeFactors,
    formatComplex,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.EngineFormatter = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
