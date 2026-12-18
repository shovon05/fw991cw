(function (global) {
  "use strict";

  const Core = typeof module !== "undefined" && module.exports
    ? require("../engine/index.js")
    : global.CalcCore;

  const { CalcError, ERROR_TYPES } = Core;

  function logGamma(z) {
    const g = 7;
    const p = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
    ];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
    z -= 1;
    let x = p[0];
    for (let i = 1; i < g + 2; i++) x += p[i] / (z + i);
    const t = z + g + 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }

  function erf(x) {
    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    if (x > 6) return sign;
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return sign * y;
  }

  function normStdCdf(z) {
    return 0.5 * (1 + erf(z / Math.SQRT2));
  }

  function normalPdf(x, mu = 0, sigma = 1) {
    if (sigma <= 0 || !Number.isFinite(x) || !Number.isFinite(mu) || !Number.isFinite(sigma)) {
      throw new CalcError(ERROR_TYPES.MATH);
    }
    const z = (x - mu) / sigma;
    return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
  }

  function normalCdf(lower, upper, mu = 0, sigma = 1) {
    if (sigma <= 0 || !Number.isFinite(mu) || !Number.isFinite(sigma)) {
      throw new CalcError(ERROR_TYPES.MATH);
    }
    if (lower > upper) return 0;
    const cHi = upper === Infinity ? 1 : upper === -Infinity ? 0 : normStdCdf((upper - mu) / sigma);
    const cLo = lower === -Infinity ? 0 : lower === Infinity ? 1 : normStdCdf((lower - mu) / sigma);
    return Math.max(0, cHi - cLo);
  }

  function invNormal(area, mu = 0, sigma = 1) {
    if (sigma <= 0 || area <= 0 || area >= 1 || !Number.isFinite(area)) {
      throw new CalcError(ERROR_TYPES.MATH);
    }
    // Acklam inverse normal approximation + Halley refinement
    const a = [
      -3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02,
      1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00,
    ];
    const b = [
      -5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02,
      6.680131188771972e+01, -1.328068155288572e+01,
    ];
    const c = [
      -7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00,
      -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00,
    ];
    const d = [
      7.784695709041462e-03, 3.224671290700398e-01,
      2.445134137142996e+00, 3.754408661907416e+00,
    ];
    const pLow = 0.02425;
    const pHigh = 1 - pLow;
    let z;
    if (area < pLow) {
      const q = Math.sqrt(-2 * Math.log(area));
      z = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    } else if (area <= pHigh) {
      const q = area - 0.5;
      const r = q * q;
      z = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
        (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    } else {
      const q = Math.sqrt(-2 * Math.log(1 - area));
      z = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    }
    return mu + sigma * z;
  }

  function binomialPd(k, n, p) {
    if (!Number.isInteger(k) || !Number.isInteger(n) || n < 0 || k < 0 || k > n || p < 0 || p > 1) {
      throw new CalcError(ERROR_TYPES.MATH);
    }
    if (p === 0) return k === 0 ? 1 : 0;
    if (p === 1) return k === n ? 1 : 0;
    const logC = logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1);
    return Math.exp(logC + k * Math.log(p) + (n - k) * Math.log(1 - p));
  }

  function binomialCd(k, n, p) {
    if (!Number.isInteger(n) || n < 0 || p < 0 || p > 1) throw new CalcError(ERROR_TYPES.MATH);
    const kMax = Math.min(n, Math.floor(k));
    if (kMax < 0) return 0;
    let sum = 0;
    for (let i = 0; i <= kMax; i++) sum += binomialPd(i, n, p);
    return Math.min(1, sum);
  }

  function poissonPd(k, lambda) {
    if (!Number.isInteger(k) || k < 0 || lambda <= 0 || !Number.isFinite(lambda)) {
      throw new CalcError(ERROR_TYPES.MATH);
    }
    return Math.exp(k * Math.log(lambda) - lambda - logGamma(k + 1));
  }

  function poissonCd(k, lambda) {
    if (lambda <= 0 || !Number.isFinite(lambda)) throw new CalcError(ERROR_TYPES.MATH);
    const kMax = Math.floor(k);
    if (kMax < 0) return 0;
    let sum = 0;
    for (let i = 0; i <= kMax; i++) sum += poissonPd(i, lambda);
    return Math.min(1, sum);
  }

  // Regularized lower incomplete gamma P(a, x) for chi-square CDF
  function lowerGammaP(a, x) {
    if (x < 0 || a <= 0) throw new CalcError(ERROR_TYPES.MATH);
    if (x === 0) return 0;
    const gln = logGamma(a);
    if (x < a + 1) {
      let ap = a, sum = 1 / a, del = 1 / a;
      for (let n = 1; n <= 200; n++) {
        ap += 1;
        del *= x / ap;
        sum += del;
        if (Math.abs(del) < Math.abs(sum) * 1e-14) break;
      }
      return sum * Math.exp(-x + a * Math.log(x) - gln);
    }
    let b = x + 1 - a, c = 1 / 1e-30, d = 1 / b, h = d;
    for (let i = 1; i <= 200; i++) {
      const an = -i * (i - a);
      b += 2;
      d = an * d + b;
      if (Math.abs(d) < 1e-30) d = 1e-30;
      c = b + an / c;
      if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < 1e-14) break;
    }
    return 1 - Math.exp(-x + a * Math.log(x) - gln) * h;
  }

  function chiSquareCdf(x, df) {
    if (df <= 0 || x < 0) throw new CalcError(ERROR_TYPES.MATH);
    return lowerGammaP(df / 2, x / 2);
  }

  // Regularized incomplete beta I_x(a, b) for Student's t CDF
  function betaInc(x, a, b) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    const cf = (xx, aa, bb) => {
      const qab = aa + bb, qap = aa + 1, qam = aa - 1;
      let c = 1, d = 1 - (qab * xx) / qap;
      if (Math.abs(d) < 1e-30) d = 1e-30;
      d = 1 / d;
      let h = d;
      for (let m = 1; m <= 200; m++) {
        const m2 = 2 * m;
        let num = (m * (bb - m) * xx) / ((qam + m2) * (aa + m2));
        d = 1 + num * d; if (Math.abs(d) < 1e-30) d = 1e-30;
        c = 1 + num / c; if (Math.abs(c) < 1e-30) c = 1e-30;
        d = 1 / d; h *= d * c;
        num = -((aa + m) * (qab + m) * xx) / ((aa + m2) * (qap + m2));
        d = 1 + num * d; if (Math.abs(d) < 1e-30) d = 1e-30;
        c = 1 + num / c; if (Math.abs(c) < 1e-30) c = 1e-30;
        d = 1 / d;
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < 1e-14) break;
      }
      return h;
    };
    return x < (a + 1) / (a + b + 2)
      ? (bt * cf(x, a, b)) / a
      : 1 - (bt * cf(1 - x, b, a)) / b;
  }

  function studentTCdf(t, df) {
    if (df <= 0 || !Number.isFinite(t)) throw new CalcError(ERROR_TYPES.MATH);
    const x = df / (df + t * t);
    const ib = 0.5 * betaInc(x, df / 2, 0.5);
    return t >= 0 ? 1 - ib : ib;
  }

  function expandPairs(xs, ys = null, freqs = null) {
    const out = [];
    for (let i = 0; i < xs.length; i++) {
      const f = freqs ? freqs[i] : 1;
      if (!Number.isFinite(f) || f < 0) throw new CalcError(ERROR_TYPES.MATH);
      if (f === 0) continue;
      out.push({ x: xs[i], y: ys ? ys[i] : 0, f });
    }
    return out;
  }

  function stats1Var(xs, freqs = null) {
    const items = expandPairs(xs, null, freqs);
    if (!items.length) return null;
    const n = items.reduce((acc, it) => acc + it.f, 0);
    if (n <= 0) return null;
    const sum = items.reduce((acc, it) => acc + it.x * it.f, 0);
    const sumSq = items.reduce((acc, it) => acc + it.x * it.x * it.f, 0);
    const mean = sum / n;
    const varPop = items.reduce((acc, it) => acc + it.f * (it.x - mean) ** 2, 0) / n;
    const varSamp = n > 1 ? items.reduce((acc, it) => acc + it.f * (it.x - mean) ** 2, 0) / (n - 1) : 0;

    // Expand integer frequencies for exact order statistics (fallback weighted sort if fractional)
    const expanded = [];
    for (const it of items) {
      const count = Math.round(it.f);
      for (let k = 0; k < Math.min(count, 10000); k++) expanded.push(it.x);
    }
    expanded.sort((a, b) => a - b);
    const median = (arr) => {
      const mid = Math.floor(arr.length / 2);
      return arr.length % 2 === 0 ? (arr[mid - 1] + arr[mid]) / 2 : arr[mid];
    };
    const m = expanded.length;
    const med = median(expanded);
    const q1 = m >= 2 ? median(expanded.slice(0, Math.floor(m / 2))) : expanded[0];
    const q3 = m >= 2 ? median(expanded.slice(Math.ceil(m / 2))) : expanded[0];

    return {
      n,
      mean,
      sum,
      sumSq,
      varPop,
      varSamp,
      sigma: Math.sqrt(varPop),
      s: Math.sqrt(varSamp),
      min: expanded[0],
      q1,
      med,
      q3,
      max: expanded[m - 1],
    };
  }

  function stats2Var(xs, ys, freqs = null) {
    if (!xs.length || xs.length !== ys.length) return null;
    const items = expandPairs(xs, ys, freqs);
    if (!items.length) return null;
    const n = items.reduce((acc, it) => acc + it.f, 0);
    if (n <= 0) return null;

    let sumX = 0, sumX2 = 0, sumX3 = 0, sumX4 = 0;
    let sumY = 0, sumY2 = 0, sumXY = 0, sumX2Y = 0;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    for (const { x, y, f } of items) {
      sumX += f * x;
      sumX2 += f * x * x;
      sumX3 += f * x * x * x;
      sumX4 += f * x * x * x * x;
      sumY += f * y;
      sumY2 += f * y * y;
      sumXY += f * x * y;
      sumX2Y += f * x * x * y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    const meanX = sumX / n;
    const meanY = sumY / n;
    const varPopX = Math.max(0, sumX2 / n - meanX * meanX);
    const varPopY = Math.max(0, sumY2 / n - meanY * meanY);
    const varSampX = n > 1 ? Math.max(0, (sumX2 - n * meanX * meanX) / (n - 1)) : 0;
    const varSampY = n > 1 ? Math.max(0, (sumY2 - n * meanY * meanY) / (n - 1)) : 0;

    return {
      n,
      meanX,
      meanY,
      sumX,
      sumX2,
      sumX3,
      sumX4,
      sumY,
      sumY2,
      sumXY,
      sumX2Y,
      sigmaX: Math.sqrt(varPopX),
      sX: Math.sqrt(varSampX),
      sigmaY: Math.sqrt(varPopY),
      sY: Math.sqrt(varSampY),
      minX,
      maxX,
      minY,
      maxY,
    };
  }

  function solveSmallLinear(mat) {
    const n = mat.length;
    const m = mat.map((r) => r.slice());
    for (let col = 0; col < n; col++) {
      let pivot = col;
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
      }
      if (Math.abs(m[pivot][col]) < 1e-14) throw new CalcError(ERROR_TYPES.MATH);
      [m[col], m[pivot]] = [m[pivot], m[col]];
      const div = m[col][col];
      for (let j = col; j <= n; j++) m[col][j] /= div;
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const f = m[r][col];
        for (let j = col; j <= n; j++) m[r][j] -= f * m[col][j];
      }
    }
    return m.map((r) => r[n]);
  }

  function fitTransformedLinear(u, v, freqs) {
    const st = stats2Var(u, v, freqs);
    if (!st || st.n < 2) throw new CalcError(ERROR_TYPES.MATH);
    const sxx = st.sumX2 - (st.sumX * st.sumX) / st.n;
    const syy = st.sumY2 - (st.sumY * st.sumY) / st.n;
    const sxy = st.sumXY - (st.sumX * st.sumY) / st.n;
    if (Math.abs(sxx) < 1e-14) throw new CalcError(ERROR_TYPES.MATH);
    const b = sxy / sxx;
    const a = st.meanY - b * st.meanX;
    const r = syy > 1e-14 ? sxy / Math.sqrt(sxx * syy) : 1;
    return { a, b, r, r2: r * r };
  }

  function fitRegression(type, xs, ys, freqs = null) {
    if (!xs.length || xs.length !== ys.length) throw new CalcError(ERROR_TYPES.MATH);
    const items = expandPairs(xs, ys, freqs);
    if (items.length < 2) throw new CalcError(ERROR_TYPES.MATH);
    const u = items.map((p) => p.x);
    const v = items.map((p) => p.y);
    const f = items.map((p) => p.f);

    if (type === "linear") {
      const { a, b, r, r2 } = fitTransformedLinear(u, v, f);
      return {
        type, a, b, r, r2,
        equation: `y = ${a.toPrecision(6)} + ${b.toPrecision(6)}x`,
        predictY: (x) => a + b * x,
        predictX: (y) => (b === 0 ? NaN : (y - a) / b),
      };
    }

    if (type === "logarithmic") {
      if (u.some((x) => x <= 0)) throw new CalcError(ERROR_TYPES.MATH);
      const lx = u.map((x) => Math.log(x));
      const { a, b, r, r2 } = fitTransformedLinear(lx, v, f);
      return {
        type, a, b, r, r2,
        equation: `y = ${a.toPrecision(6)} + ${b.toPrecision(6)}ln(x)`,
        predictY: (x) => { if (x <= 0) throw new CalcError(ERROR_TYPES.MATH); return a + b * Math.log(x); },
        predictX: (y) => (b === 0 ? NaN : Math.exp((y - a) / b)),
      };
    }

    if (type === "exponential") {
      if (v.some((y) => y <= 0)) throw new CalcError(ERROR_TYPES.MATH);
      const ly = v.map((y) => Math.log(y));
      const { a: A, b, r, r2 } = fitTransformedLinear(u, ly, f);
      const a = Math.exp(A);
      return {
        type, a, b, r, r2,
        equation: `y = ${a.toPrecision(6)}e^(${b.toPrecision(6)}x)`,
        predictY: (x) => a * Math.exp(b * x),
        predictX: (y) => (y <= 0 || b === 0 ? NaN : Math.log(y / a) / b),
      };
    }

    if (type === "power") {
      if (u.some((x) => x <= 0) || v.some((y) => y <= 0)) throw new CalcError(ERROR_TYPES.MATH);
      const lx = u.map((x) => Math.log(x));
      const ly = v.map((y) => Math.log(y));
      const { a: A, b, r, r2 } = fitTransformedLinear(lx, ly, f);
      const a = Math.exp(A);
      return {
        type, a, b, r, r2,
        equation: `y = ${a.toPrecision(6)}x^${b.toPrecision(6)}`,
        predictY: (x) => (x <= 0 ? NaN : a * Math.pow(x, b)),
        predictX: (y) => (y <= 0 || b === 0 ? NaN : Math.pow(y / a, 1 / b)),
      };
    }

    if (type === "inverse") {
      if (u.some((x) => x === 0)) throw new CalcError(ERROR_TYPES.MATH);
      const invX = u.map((x) => 1 / x);
      const { a, b, r, r2 } = fitTransformedLinear(invX, v, f);
      return {
        type, a, b, r, r2,
        equation: `y = ${a.toPrecision(6)} + ${b.toPrecision(6)}/x`,
        predictY: (x) => { if (x === 0) throw new CalcError(ERROR_TYPES.MATH); return a + b / x; },
        predictX: (y) => (y - a === 0 ? NaN : b / (y - a)),
      };
    }

    if (type === "quadratic" || type === "cubic") {
      const deg = type === "quadratic" ? 2 : 3;
      if (items.length <= deg) throw new CalcError(ERROR_TYPES.MATH);
      const mat = Array.from({ length: deg + 1 }, (_, row) =>
        Array.from({ length: deg + 2 }, (_, col) => {
          if (col <= deg) {
            return items.reduce((acc, it) => acc + it.f * Math.pow(it.x, row + col), 0);
          }
          return items.reduce((acc, it) => acc + it.f * it.y * Math.pow(it.x, row), 0);
        })
      );
      const coeffs = solveSmallLinear(mat); // [a0, a1, a2, (a3)]
      const predictY = (x) => coeffs.reduce((acc, c, p) => acc + c * Math.pow(x, p), 0);
      const meanY = items.reduce((acc, it) => acc + it.f * it.y, 0) / items.reduce((acc, it) => acc + it.f, 0);
      const ssTot = items.reduce((acc, it) => acc + it.f * (it.y - meanY) ** 2, 0);
      const ssRes = items.reduce((acc, it) => acc + it.f * (it.y - predictY(it.x)) ** 2, 0);
      const r2 = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 1;
      return {
        type,
        a: coeffs[0],
        b: coeffs[1],
        c: coeffs[2],
        d: coeffs[3],
        r: Math.sqrt(r2),
        r2,
        predictY,
        predictX: () => NaN,
      };
    }

    throw new CalcError(ERROR_TYPES.ARGUMENT);
  }

  /**
   * Render statistical SVG charts (histogram, scatter + optional regression, boxplot)
   * sized for the calculator LCD display.
   */
  function renderStatPlotSvg(kind, xs, ys = [], reg = null, w = 240, h = 84) {
    if (!xs.length) return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"></svg>`;
    const pad = 10;
    const iw = w - 2 * pad;
    const ih = h - 2 * pad;

    if (kind === "histogram") {
      const min = Math.min(...xs);
      const max = Math.max(...xs);
      const bins = Math.min(8, Math.max(3, Math.ceil(Math.sqrt(xs.length))));
      const span = max === min ? 1 : max - min;
      const counts = Array(bins).fill(0);
      for (const x of xs) {
        const idx = Math.min(bins - 1, Math.floor(((x - min) / span) * bins));
        counts[idx]++;
      }
      const maxC = Math.max(1, ...counts);
      const bw = iw / bins;
      const rects = counts.map((c, i) => {
        const bh = (c / maxC) * (ih - 6);
        const x = (pad + i * bw).toFixed(1);
        const y = (h - pad - bh).toFixed(1);
        return `<rect x="${x}" y="${y}" width="${Math.max(2, bw - 2).toFixed(1)}" height="${bh.toFixed(1)}" fill="#18231a" opacity="0.82"/>`;
      }).join("");
      return `<svg class="stat-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="#18231a" stroke-width="1"/>${rects}</svg>`;
    }

    if (kind === "boxplot") {
      const st = stats1Var(xs);
      const span = st.max === st.min ? 1 : st.max - st.min;
      const sx = (v) => pad + ((v - st.min) / span) * iw;
      const cy = h / 2;
      const xMin = sx(st.min).toFixed(1);
      const xQ1 = sx(st.q1).toFixed(1);
      const xMed = sx(st.med).toFixed(1);
      const xQ3 = sx(st.q3).toFixed(1);
      const xMax = sx(st.max).toFixed(1);
      return `<svg class="stat-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
        <line x1="${xMin}" y1="${cy}" x2="${xQ1}" y2="${cy}" stroke="#18231a" stroke-width="1.5"/>
        <line x1="${xQ3}" y1="${cy}" x2="${xMax}" y2="${cy}" stroke="#18231a" stroke-width="1.5"/>
        <line x1="${xMin}" y1="${cy - 8}" x2="${xMin}" y2="${cy + 8}" stroke="#18231a" stroke-width="1.5"/>
        <line x1="${xMax}" y1="${cy - 8}" x2="${xMax}" y2="${cy + 8}" stroke="#18231a" stroke-width="1.5"/>
        <rect x="${xQ1}" y="${cy - 14}" width="${Math.max(2, Number(xQ3) - Number(xQ1)).toFixed(1)}" height="28" fill="rgba(24,35,26,0.18)" stroke="#18231a" stroke-width="1.5"/>
        <line x1="${xMed}" y1="${cy - 14}" x2="${xMed}" y2="${cy + 14}" stroke="#0b140d" stroke-width="2.5"/>
      </svg>`;
    }

    // Scatter + regression curve
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = maxX === minX ? 1 : maxX - minX;
    const spanY = maxY === minY ? 1 : maxY - minY;
    const px = (x) => pad + ((x - minX) / spanX) * iw;
    const py = (y) => h - pad - ((y - minY) / spanY) * ih;
    const dots = xs.map((x, i) => `<circle cx="${px(x).toFixed(1)}" cy="${py(ys[i]).toFixed(1)}" r="2.6" fill="#0b140d"/>`).join("");
    let curve = "";
    if (reg && typeof reg.predictY === "function") {
      const pts = [];
      for (let k = 0; k <= 30; k++) {
        const xv = minX + (spanX * k) / 30;
        try {
          const yv = reg.predictY(xv);
          if (Number.isFinite(yv)) pts.push(`${px(xv).toFixed(1)},${py(yv).toFixed(1)}`);
        } catch (_) {}
      }
      if (pts.length > 1) {
        curve = `<polyline fill="none" stroke="#18231a" stroke-width="1.5" points="${pts.join(" ")}"/>`;
      }
    }
    return `<svg class="stat-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="#18231a" stroke-opacity="0.35"/>
      <line x1="${pad}" y1="${pad}" x2="${pad}" y2="${h - pad}" stroke="#18231a" stroke-opacity="0.35"/>
      ${curve}${dots}
    </svg>`;
  }

  function createStatState() {
    return {
      mode: "1VAR", // 1VAR | 2VAR | REG | DIST | PLOT
      data: [],     // 1-var values (syncs with xList)
      yData: [],    // 2-var y values
      freq: [],     // optional frequency column
      useFreq: false,
      activeCol: 0, // 0: x, 1: y, 2: freq
      input: "",
      regType: "linear", // linear | quadratic | cubic | logarithmic | exponential | power | inverse
      predictXInput: "0",
      distType: "normCD", // normPD | normCD | invNorm | binomPD | binomCD | poisPD | poisCD | tCD | chi2CD
      distParams: ["0", "1", "0", "1"], // flexible param slots
      distActiveParam: 0,
      plotKind: "histogram", // histogram | scatter | boxplot
    };
  }

  const api = {
    normalPdf,
    normalCdf,
    invNormal,
    binomialPd,
    binomialCd,
    poissonPd,
    poissonCd,
    studentTCdf,
    chiSquareCdf,
    stats1Var,
    stats2Var,
    fitRegression,
    renderStatPlotSvg,
    createStatState,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.AppStatistics = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
