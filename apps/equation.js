(function (global) {
  "use strict";

  const Core = typeof module !== "undefined" && module.exports
    ? require("../engine/index.js")
    : global.CalcCore;

  const { Rational, ExactValue, ComplexValue } = Core;

  function fmtNum(x, settings = {}) {
    return Core.formatNumber(x, settings).plain;
  }

  function fmtExactOrNum(exactVal, numVal, settings = {}) {
    if (exactVal instanceof ExactValue && settings.exactMode !== false) {
      const f = Core.formatExact(exactVal, settings);
      if (f) return f.plain;
    }
    return fmtNum(numVal, settings);
  }

  /**
   * Solve n x (n+1) simultaneous linear system (n = 2, 3, 4) using exact Rational
   * Gauss-Jordan elimination when possible, falling back to floating-point.
   */
  function solveLinear(matrix, settings = {}) {
    const n = matrix.length;
    const labels = ["x", "y", "z", "t"];

    try {
      const m = matrix.map((row) => row.map((v) => Rational.fromNumber(v)));
      for (let col = 0; col < n; col++) {
        let pivot = col;
        for (let r = col + 1; r < n; r++) {
          if (m[r][col].abs().cmp(m[pivot][col].abs()) > 0) pivot = r;
        }
        if (m[pivot][col].isZero()) {
          const inconsistent = m.some((row) =>
            row.slice(0, n).every((v) => v.isZero()) && !row[n].isZero()
          );
          return [inconsistent ? "No solution" : "Infinite solutions"];
        }
        [m[col], m[pivot]] = [m[pivot], m[col]];
        const div = m[col][col];
        for (let j = col; j <= n; j++) m[col][j] = m[col][j].div(div);
        for (let r = 0; r < n; r++) {
          if (r === col) continue;
          const f = m[r][col];
          for (let j = col; j <= n; j++) m[r][j] = m[r][j].sub(f.mul(m[col][j]));
        }
      }
      return m.map((row, idx) => {
        const rat = row[n];
        const exact = ExactValue.fromRational(rat);
        return `${labels[idx]} = ${fmtExactOrNum(exact, rat.toNumber(), settings)}`;
      });
    } catch (_) {
      const m = matrix.map((row) => row.slice());
      for (let col = 0; col < n; col++) {
        let pivot = col;
        for (let r = col + 1; r < n; r++) {
          if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
        }
        if (Math.abs(m[pivot][col]) < 1e-12) {
          const inconsistent = m.some((row) =>
            row.slice(0, n).every((v) => Math.abs(v) < 1e-12) && Math.abs(row[n]) >= 1e-12
          );
          return [inconsistent ? "No solution" : "Infinite solutions"];
        }
        [m[col], m[pivot]] = [m[pivot], m[col]];
        const div = m[col][col];
        for (let j = col; j <= n; j++) m[col][j] /= div;
        for (let r = 0; r < n; r++) {
          if (r === col) continue;
          const f = m[r][col];
          for (let j = col; j <= n; j++) m[r][j] -= f * m[col][j];
        }
      }
      return m.map((row, idx) => `${labels[idx]} = ${fmtNum(row[n], settings)}`);
    }
  }

  /**
   * Solve quadratic a*x^2 + b*x + c = 0 with exact rational/surd roots where possible.
   */
  function solveQuadratic(a, b, c, settings = {}) {
    if (Math.abs(a) < 1e-13) {
      if (Math.abs(b) < 1e-13) return Math.abs(c) < 1e-13 ? ["Infinite solutions"] : ["No solution"];
      try {
        const r = Rational.fromNumber(-c).div(Rational.fromNumber(b));
        return [`x = ${fmtExactOrNum(ExactValue.fromRational(r), -c / b, settings)}`];
      } catch (_) {
        return [`x = ${fmtNum(-c / b, settings)}`];
      }
    }

    const vx = -b / (2 * a);
    const vy = a * vx * vx + b * vx + c;
    const vertexNote = `${a > 0 ? "Min" : "Max"}(${fmtNum(vx, settings)}, ${fmtNum(vy, settings)})`;

    // Attempt exact Rational discriminant
    try {
      const ra = Rational.fromNumber(a);
      const rb = Rational.fromNumber(b);
      const rc = Rational.fromNumber(c);
      const twoA = ra.mul(Rational.of(2n, 1n));
      const disc = rb.mul(rb).sub(ra.mul(rc).mul(Rational.of(4n, 1n)));
      const mid = rb.neg().div(twoA);
      const midEx = ExactValue.fromRational(mid);

      if (disc.isZero()) {
        return [`x = ${fmtExactOrNum(midEx, vx, settings)}`, vertexNote];
      }
      if (disc.sign() > 0) {
        const sdEx = ExactValue.fromRational(disc).sqrt();
        const sdNum = Math.sqrt(disc.toNumber());
        if (sdEx) {
          const halfDiv = ExactValue.fromRational(twoA.inv());
          const r1 = midEx.add(sdEx.mul(halfDiv));
          const r2 = midEx.sub(sdEx.mul(halfDiv));
          return [
            `x₁ = ${fmtExactOrNum(r1, vx + sdNum / (2 * a), settings)}`,
            `x₂ = ${fmtExactOrNum(r2, vx - sdNum / (2 * a), settings)}`,
            vertexNote,
          ];
        }
      } else {
        const sdEx = ExactValue.fromRational(disc.neg()).sqrt();
        const imNum = Math.sqrt(-disc.toNumber()) / Math.abs(2 * a);
        if (sdEx) {
          const imEx = sdEx.mul(ExactValue.fromRational(twoA.abs().inv()));
          const z1 = ComplexValue.fromExact(midEx, imEx);
          const z2 = ComplexValue.fromExact(midEx, imEx.neg());
          return [
            `x₁ = ${Core.formatComplex(z1, settings, false).plain}`,
            `x₂ = ${Core.formatComplex(z2, settings, false).plain}`,
            vertexNote,
          ];
        }
        const reStr = Math.abs(vx) < 1e-12 ? "0" : fmtNum(vx, settings);
        const imStr = `${fmtNum(imNum, settings)}i`;
        return [`x₁ = ${reStr}+${imStr}`, `x₂ = ${reStr}−${imStr}`, vertexNote];
      }
    } catch (_) {}

    const d = b * b - 4 * a * c;
    if (Math.abs(d) < 1e-12) return [`x = ${fmtNum(vx, settings)}`, vertexNote];
    if (d > 0) {
      const sd = Math.sqrt(d);
      return [`x₁ = ${fmtNum((-b + sd) / (2 * a), settings)}`, `x₂ = ${fmtNum((-b - sd) / (2 * a), settings)}`, vertexNote];
    }
    const im = Math.sqrt(-d) / Math.abs(2 * a);
    const reStr = Math.abs(vx) < 1e-12 ? "0" : fmtNum(vx, settings);
    const imStr = `${fmtNum(im, settings)}i`;
    return [`x₁ = ${reStr}+${imStr}`, `x₂ = ${reStr}−${imStr}`, vertexNote];
  }

  /**
   * General complex Aberth-Ehrlich solver for polynomials of degree 1..4.
   * Extracts simple rational/integer roots first for exactness when possible.
   */
  function solvePolynomial(coeffs, settings = {}) {
    const c = coeffs.slice();
    while (c.length > 1 && Math.abs(c[0]) < 1e-13) c.shift();
    const deg = c.length - 1;
    if (deg <= 0) return [Math.abs(c[0]) < 1e-13 ? "Infinite solutions" : "No solution"];
    if (deg === 1) return solveQuadratic(0, c[0], c[1], settings);
    if (deg === 2) return solveQuadratic(c[0], c[1], c[2], settings);

    // Check for simple integer roots first (helps exactness on degree 3 & 4)
    const exactRoots = [];
    let work = c.slice();
    const tryDivideRoot = (r) => {
      const next = [work[0]];
      for (let i = 1; i < work.length; i++) {
        next.push(work[i] + next[i - 1] * r);
      }
      const rem = next.pop();
      if (Math.abs(rem) < 1e-9 * (1 + Math.abs(work[work.length - 1]))) {
        work = next;
        return true;
      }
      return false;
    };

    if (work.every((v) => Number.isInteger(v)) && work[work.length - 1] !== 0) {
      const constTerm = Math.abs(work[work.length - 1]);
      if (constTerm <= 10000) {
        const candidates = [];
        for (let d = 1; d * d <= constTerm; d++) {
          if (constTerm % d === 0) {
            candidates.push(d, -d);
            if (d * d !== constTerm) candidates.push(constTerm / d, -constTerm / d);
          }
        }
        for (const cand of candidates) {
          while (work.length - 1 > 2 && tryDivideRoot(cand)) {
            exactRoots.push(ComplexValue.fromExact(ExactValue.fromInt(cand), ExactValue.zero()));
          }
        }
      }
    }

    // If deflated down to quadratic, use exact quadratic solver for remaining 2 roots!
    if (work.length - 1 === 2) {
      const subLines = solveQuadratic(work[0], work[1], work[2], settings).filter((s) => !s.startsWith("Min") && !s.startsWith("Max"));
      const subRoots = subLines.map((line) => line.replace(/^x[₁₂]?\s*=\s*/, ""));
      const entries = [
        ...exactRoots.map((z) => ({ sortKey: z.re, str: Core.formatComplex(z, settings, false).plain })),
        ...subRoots.map((s) => {
          const n = parseFloat(s);
          return { sortKey: Number.isFinite(n) && !s.includes("i") ? n : -Infinity, str: s };
        }),
      ];
      entries.sort((a, b) => b.sortKey - a.sortKey);
      return entries.map((e, idx) => `x${["₁", "₂", "₃", "₄"][idx]} = ${e.str}`);
    }

    // Aberth-Ehrlich on remaining polynomial `work`
    const remDeg = work.length - 1;
    const lead = work[0];
    const monic = work.map((v) => v / lead);

    const evalPoly = (zr, zi) => {
      let pr = monic[0], pi = 0;
      let dr = 0, di = 0;
      for (let i = 1; i < monic.length; i++) {
        const ndr = dr * zr - di * zi + pr;
        const ndi = dr * zi + di * zr + pi;
        dr = ndr; di = ndi;
        const npr = pr * zr - pi * zi + monic[i];
        const npi = pr * zi + pi * zr;
        pr = npr; pi = npi;
      }
      return { pr, pi, dr, di };
    };

    const radius = 1 + Math.max(...monic.slice(1).map((v) => Math.abs(v)));
    const roots = Array.from({ length: remDeg }, (_, k) => {
      const ang = (2 * Math.PI * k) / remDeg + 0.19;
      return { re: radius * 0.65 * Math.cos(ang), im: radius * 0.65 * Math.sin(ang) };
    });

    for (let iter = 0; iter < 160; iter++) {
      let maxStep = 0;
      for (let i = 0; i < remDeg; i++) {
        const z = roots[i];
        const { pr, pi, dr, di } = evalPoly(z.re, z.im);
        if (Math.hypot(pr, pi) < 1e-14) continue;
        const dDen = dr * dr + di * di;
        if (dDen === 0) continue;
        const wr = (pr * dr + pi * di) / dDen;
        const wi = (pi * dr - pr * di) / dDen;

        let sr = 0, si = 0;
        for (let j = 0; j < remDeg; j++) {
          if (i === j) continue;
          const dx = z.re - roots[j].re;
          const dy = z.im - roots[j].im;
          const den = dx * dx + dy * dy;
          if (den > 0) { sr += dx / den; si -= dy / den; }
        }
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

    const complexRoots = [
      ...exactRoots,
      ...roots.map((r) => ComplexValue.fromNumbers(
        Math.abs(r.re) < 1e-10 ? 0 : r.re,
        Math.abs(r.im) < 1e-8 ? 0 : r.im
      )),
    ];

    // Sort real roots descending, complex pairs grouped together
    complexRoots.sort((a, b) => {
      if (a.im === 0 && b.im !== 0) return -1;
      if (a.im !== 0 && b.im === 0) return 1;
      if (a.im === 0 && b.im === 0) return b.re - a.re;
      if (Math.abs(a.re - b.re) > 1e-6) return b.re - a.re;
      return b.im - a.im;
    });

    const sub = ["₁", "₂", "₃", "₄"];
    return complexRoots.map((z, idx) => `x${sub[idx] || idx + 1} = ${Core.formatComplex(z, settings, false).plain}`);
  }

  function solveCubic(a, b, c, d, settings = {}) {
    return solvePolynomial([a, b, c, d], settings);
  }

  function solveQuartic(a, b, c, d, e, settings = {}) {
    return solvePolynomial([a, b, c, d, e], settings);
  }

  function createEquationState() {
    return {
      type: "quad", // quad | cubic | quartic | lin2 | lin3 | lin4 | solver
      fields: ["1", "-3", "2"],
      activeField: 0,
      solutions: [],
    };
  }

  const api = {
    solveLinear,
    solveQuadratic,
    solveCubic,
    solveQuartic,
    solvePolynomial,
    createEquationState,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.AppEquation = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
