(function (global) {
  "use strict";

  const Core = typeof module !== "undefined" && module.exports
    ? require("../engine/index.js")
    : global.CalcCore;

  /**
   * Find all real roots of polynomial c[0]*x^d + c[1]*x^(d-1) + ... + c[d] = 0
   * up to degree 4 using Aberth-Ehrlich / quadratic / cubic formulas.
   */
  function findRealPolynomialRoots(coeffs) {
    // Strip leading zeros
    let c = coeffs.slice();
    while (c.length > 1 && Math.abs(c[0]) < 1e-13) c.shift();
    const deg = c.length - 1;
    if (deg <= 0) return [];
    if (deg === 1) return [-c[1] / c[0]];
    if (deg === 2) {
      const [a, b, k] = c;
      const d = b * b - 4 * a * k;
      if (d < -1e-12) return [];
      if (Math.abs(d) <= 1e-12) return [-b / (2 * a)];
      const sd = Math.sqrt(d);
      return [(-b - sd) / (2 * a), (-b + sd) / (2 * a)].sort((x, y) => x - y);
    }

    // Normalize monic polynomial for Aberth-Ehrlich root finding (deg 3 or 4)
    const lead = c[0];
    c = c.map((v) => v / lead);

    const evalPoly = (zr, zi) => {
      let pr = c[0], pi = 0;
      let dr = 0, di = 0;
      for (let i = 1; i < c.length; i++) {
        // d = d * z + p
        const ndr = dr * zr - di * zi + pr;
        const ndi = dr * zi + di * zr + pi;
        dr = ndr; di = ndi;
        // p = p * z + c[i]
        const npr = pr * zr - pi * zi + c[i];
        const npi = pr * zi + pi * zr;
        pr = npr; pi = npi;
      }
      return { pr, pi, dr, di };
    };

    const radius = 1 + Math.max(...c.slice(1).map((v) => Math.abs(v)));
    const roots = Array.from({ length: deg }, (_, k) => {
      const ang = (2 * Math.PI * k) / deg + 0.17;
      return { re: radius * 0.6 * Math.cos(ang), im: radius * 0.6 * Math.sin(ang) };
    });

    for (let iter = 0; iter < 120; iter++) {
      let maxStep = 0;
      for (let i = 0; i < deg; i++) {
        const z = roots[i];
        const { pr, pi, dr, di } = evalPoly(z.re, z.im);
        const pMag = Math.hypot(pr, pi);
        if (pMag < 1e-14) continue;
        // w = p / p'
        const dDen = dr * dr + di * di;
        if (dDen === 0) continue;
        const wr = (pr * dr + pi * di) / dDen;
        const wi = (pi * dr - pr * di) / dDen;

        // sum_{j!=i} 1 / (z_i - z_j)
        let sr = 0, si = 0;
        for (let j = 0; j < deg; j++) {
          if (i === j) continue;
          const dx = z.re - roots[j].re;
          const dy = z.im - roots[j].im;
          const den = dx * dx + dy * dy;
          if (den > 0) {
            sr += dx / den;
            si -= dy / den;
          }
        }
        // step = w / (1 - w * s)
        const wsr = wr * sr - wi * si;
        const wsi = wr * si + wi * sr;
        const kr = 1 - wsr;
        const ki = -wsi;
        const kDen = kr * kr + ki * ki;
        if (kDen === 0) continue;
        const stepR = (wr * kr + wi * ki) / kDen;
        const stepI = (wi * kr - wr * ki) / kDen;
        z.re -= stepR;
        z.im -= stepI;
        maxStep = Math.max(maxStep, Math.hypot(stepR, stepI));
      }
      if (maxStep < 1e-13) break;
    }

    const realRoots = [];
    for (const z of roots) {
      if (Math.abs(z.im) < 1e-6) {
        const x = Math.abs(z.re) < 1e-12 ? 0 : z.re;
        if (!realRoots.some((r) => Math.abs(r - x) < 1e-6)) {
          realRoots.push(x);
        }
      }
    }
    return realRoots.sort((a, b) => a - b);
  }

  function evalPolyReal(coeffs, x) {
    let acc = 0;
    for (let i = 0; i < coeffs.length; i++) {
      acc = acc * x + coeffs[i];
    }
    return acc;
  }

  /**
   * Solve polynomial inequality P(x) <op> 0 where op is "<", ">", "<=", ">=".
   * Returns { text, intervals, points } describing exact solution ranges.
   */
  function solvePolynomialInequality(coeffs, op = ">", settings = {}) {
    const cleanCoeffs = coeffs.map((v) => Number(v) || 0);
    const fmt = (x) => Core.formatNumber(x, settings).plain;
    const inclusive = op === "<=" || op === ">=";
    const checkVal = (val) => {
      if (op === ">") return val > 1e-12;
      if (op === "<") return val < -1e-12;
      if (op === ">=") return val >= -1e-12;
      return val <= 1e-12;
    };

    // Constant case
    const allZeroLeading = cleanCoeffs.slice(0, -1).every((v) => Math.abs(v) < 1e-13);
    if (allZeroLeading) {
      const ok = checkVal(cleanCoeffs[cleanCoeffs.length - 1]);
      return { text: ok ? "All Real Numbers" : "No Solution", allReals: ok, none: !ok, intervals: [] };
    }

    const roots = findRealPolynomialRoots(cleanCoeffs);
    // Test open intervals: (-inf, r0), (r0, r1), ..., (rk, +inf)
    const testPoints = [];
    if (roots.length === 0) {
      testPoints.push(0);
    } else {
      testPoints.push(roots[0] - 1);
      for (let i = 0; i < roots.length - 1; i++) {
        testPoints.push(0.5 * (roots[i] + roots[i + 1]));
      }
      testPoints.push(roots[roots.length - 1] + 1);
    }

    const openOk = testPoints.map((pt) => checkVal(evalPolyReal(cleanCoeffs, pt)));
    const segments = [];
    for (let i = 0; i < openOk.length; i++) {
      if (!openOk[i]) continue;
      const lo = i === 0 ? -Infinity : roots[i - 1];
      const hi = i === openOk.length - 1 ? Infinity : roots[i];
      segments.push({ lo, hi, loInc: lo !== -Infinity && inclusive, hiInc: hi !== Infinity && inclusive });
    }

    // Merge adjacent segments when the shared root satisfies the inequality (e.g. <= or >=)
    const merged = [];
    for (const seg of segments) {
      const prev = merged[merged.length - 1];
      if (prev && Math.abs(prev.hi - seg.lo) < 1e-9 && inclusive) {
        prev.hi = seg.hi;
        prev.hiInc = seg.hiInc;
      } else {
        merged.push({ ...seg });
      }
    }

    // Check isolated equality points when inclusive and neither adjacent interval is active
    const isolatedPoints = [];
    if (inclusive) {
      for (const r of roots) {
        const covered = merged.some((s) => r >= s.lo - 1e-9 && r <= s.hi + 1e-9);
        if (!covered) isolatedPoints.push(r);
      }
    }

    if (merged.length === 1 && merged[0].lo === -Infinity && merged[0].hi === Infinity) {
      return { text: "All Real Numbers", allReals: true, none: false, intervals: merged, points: [] };
    }
    if (merged.length === 0 && isolatedPoints.length === 0) {
      return { text: "No Solution", allReals: false, none: true, intervals: [], points: [] };
    }

    // Special readable case: all reals except single root(s)
    if (
      !inclusive &&
      merged.length === 2 &&
      merged[0].lo === -Infinity &&
      merged[1].hi === Infinity &&
      Math.abs(merged[0].hi - merged[1].lo) < 1e-9
    ) {
      return {
        text: `x ≠ ${fmt(merged[0].hi)}`,
        intervals: merged,
        points: [],
      };
    }

    const parts = merged.map((s) => {
      if (s.lo === -Infinity) return `x ${s.hiInc ? "≤" : "<"} ${fmt(s.hi)}`;
      if (s.hi === Infinity) return `x ${s.loInc ? "≥" : ">"} ${fmt(s.lo)}`;
      return `${fmt(s.lo)} ${s.loInc ? "≤" : "<"} x ${s.hiInc ? "≤" : "<"} ${fmt(s.hi)}`;
    });
    for (const pt of isolatedPoints) parts.push(`x = ${fmt(pt)}`);

    return {
      text: parts.join(", "),
      intervals: merged,
      points: isolatedPoints,
    };
  }

  function createInequalityState() {
    return {
      degree: 2, // 2 | 3 | 4
      op: ">",   // ">" | "<" | ">=" | "<="
      fields: ["1", "-3", "2"],
      activeField: 0,
      resultText: "x < 1, x > 2",
      error: "",
    };
  }

  const api = {
    findRealPolynomialRoots,
    solvePolynomialInequality,
    createInequalityState,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.AppInequality = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
