(function (global) {
  "use strict";

  const { CalcError, ERROR_TYPES } =
    typeof module !== "undefined" && module.exports
      ? require("../errors.js")
      : global.EngineErrors;

  // Standard 15-point Gauss-Kronrod (G7-K15) nodes and weights on [-1, 1]
  const GK_NODES = [
    0.0,
    0.207784955007898467600689403773245,
    0.405845151377397166906606412076961,
    0.586087235467691130294144838258730,
    0.741531185599394439863864773280788,
    0.864864423359769072789712788640926,
    0.949107912342758524526189684047851,
    0.991455371120812639206854697526329,
  ];

  const GK_WEIGHTS_K15 = [
    0.209482141084727828012999174891714,
    0.204432940075298892414161999234649,
    0.190350578064785409913256402421014,
    0.169004726639267902826583426598550,
    0.140653259715525918745189590510238,
    0.104790010322250183839876322541518,
    0.063092092629978553290700663189204,
    0.022935322010529224963732008058970,
  ];

  // Weights for embedded G7 at indices 0, 2, 4, 6
  const GK_WEIGHTS_G7 = {
    0: 0.417959183673469387755102040816327,
    2: 0.381830050505118944950369775488975,
    4: 0.279705391489276667901467771423780,
    6: 0.129484966168869693270611432679082,
  };

  function gkPanel(fn, a, b) {
    const mid = 0.5 * (a + b);
    const half = 0.5 * (b - a);
    const f0 = fn(mid);
    let k15 = GK_WEIGHTS_K15[0] * f0;
    let g7 = GK_WEIGHTS_G7[0] * f0;

    for (let i = 1; i < GK_NODES.length; i++) {
      const dx = half * GK_NODES[i];
      const fSum = fn(mid - dx) + fn(mid + dx);
      k15 += GK_WEIGHTS_K15[i] * fSum;
      if (i in GK_WEIGHTS_G7) {
        g7 += GK_WEIGHTS_G7[i] * fSum;
      }
    }

    const integral = k15 * half;
    const g7Val = g7 * half;
    const err = Math.abs(integral - g7Val);
    if (!Number.isFinite(integral)) throw new CalcError(ERROR_TYPES.MATH);
    return { value: integral, error: err };
  }

  /**
   * Adaptive Gauss-Kronrod G7-K15 definite integration on [a, b].
   */
  function integrateGK(fn, a, b, opts = {}) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) throw new CalcError(ERROR_TYPES.MATH);
    if (a === b) return { value: 0, error: 0 };
    const sign = a > b ? -1 : 1;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const absTol = opts.absTol ?? 1e-11;
    const relTol = opts.relTol ?? 1e-10;
    const maxDepth = opts.maxDepth ?? 14;

    function recurse(x0, x1, depth) {
      const panel = gkPanel(fn, x0, x1);
      const tol = Math.max(absTol, relTol * Math.abs(panel.value));
      if (panel.error <= tol || depth >= maxDepth || (x1 - x0) <= 1e-14 * (1 + Math.abs(x0))) {
        return panel;
      }
      const mid = 0.5 * (x0 + x1);
      const left = recurse(x0, mid, depth + 1);
      const right = recurse(mid, x1, depth + 1);
      return {
        value: left.value + right.value,
        error: left.error + right.error,
      };
    }

    const res = recurse(lo, hi, 0);
    return { value: sign * res.value, error: res.error };
  }

  /**
   * High-order 4-point central difference with 1-step Richardson extrapolation.
   */
  function differentiate(fn, x) {
    if (!Number.isFinite(x)) throw new CalcError(ERROR_TYPES.MATH);
    const d4 = (h) => {
      const f1 = fn(x - 2 * h);
      const f2 = fn(x - h);
      const f3 = fn(x + h);
      const f4 = fn(x + 2 * h);
      const d = (f1 - 8 * f2 + 8 * f3 - f4) / (12 * h);
      if (!Number.isFinite(d)) throw new CalcError(ERROR_TYPES.MATH);
      return d;
    };
    const h1 = 1e-4 * Math.max(1, Math.abs(x));
    const h2 = h1 * 0.5;
    const r1 = d4(h1);
    const r2 = d4(h2);
    // 4th-order error scales as h^4 => Richardson factor 16/15
    const rich = (16 * r2 - r1) / 15;
    return Math.abs(rich) < 1e-13 ? 0 : rich;
  }

  /**
   * Equation solver f(x) = 0 starting at initial guess x0.
   * Combines damped Newton-Raphson with automatic bracketing + Brent/bisection fallback.
   */
  function solveEquation(fn, x0 = 0, opts = {}) {
    if (!Number.isFinite(x0)) throw new CalcError(ERROR_TYPES.ARGUMENT);
    const maxIter = opts.maxIter ?? 80;
    const tol = opts.tol ?? 1e-12;

    let x = x0;
    let fx;
    try {
      fx = fn(x);
    } catch (_) {
      fx = NaN;
    }

    // Try damped Newton-Raphson if starting point is valid
    if (Number.isFinite(fx)) {
      if (Math.abs(fx) <= tol) return { x, residual: fx };

      for (let iter = 0; iter < maxIter; iter++) {
        let dfx;
        try {
          dfx = differentiate(fn, x);
        } catch (_) {
          dfx = NaN;
        }
        if (!Number.isFinite(dfx) || Math.abs(dfx) < 1e-15) break;

        let step = fx / dfx;
        // Clamp huge Newton jumps
        const maxStep = Math.max(10, Math.abs(x) * 10);
        if (Math.abs(step) > maxStep) step = Math.sign(step) * maxStep;

        let accepted = false;
        let alpha = 1.0;
        for (let ls = 0; ls < 12; ls++) {
          const nx = x - alpha * step;
          let nfx;
          try { nfx = fn(nx); } catch (_) { nfx = NaN; }
          if (Number.isFinite(nfx) && (Math.abs(nfx) < Math.abs(fx) || Math.abs(nfx) <= tol)) {
            x = nx;
            fx = nfx;
            accepted = true;
            break;
          }
          alpha *= 0.5;
        }
        if (!accepted) break;
        if (Math.abs(fx) <= tol || Math.abs(alpha * step) <= 1e-14 * (1 + Math.abs(x))) {
          if (Math.abs(fx) < 1e-8) return { x, residual: fx };
        }
      }
      if (Number.isFinite(fx) && Math.abs(fx) < 1e-8) {
        return { x, residual: fx };
      }
    }

    // Bracketing search outward from x0
    const tryEval = (v) => {
      try {
        const y = fn(v);
        return Number.isFinite(y) ? y : null;
      } catch (_) {
        return null;
      }
    };

    const offsets = [
      0, 1e-3, -1e-3, 1e-2, -1e-2, 0.1, -0.1, 0.5, -0.5, 1, -1,
      2, -2, 5, -5, 10, -10, 25, -25, 50, -50, 100, -100, 500, -500,
    ];
    let bracket = null;
    let prevX = null;
    let prevY = null;
    const pts = offsets.map((d) => x0 + d).sort((a, b) => a - b);

    for (const px of pts) {
      const py = tryEval(px);
      if (py === null) continue;
      if (Math.abs(py) <= tol) return { x: px, residual: py };
      if (prevY !== null && ((prevY < 0 && py > 0) || (prevY > 0 && py < 0))) {
        bracket = [prevX, px, prevY, py];
        break;
      }
      prevX = px;
      prevY = py;
    }

    if (!bracket) {
      throw new CalcError(ERROR_TYPES.CANT_SOLVE);
    }

    let [lo, hi, flo, fhi] = bracket;
    for (let i = 0; i < 100; i++) {
      const mid = 0.5 * (lo + hi);
      const fmid = tryEval(mid);
      if (fmid === null) {
        lo = mid;
        continue;
      }
      if (Math.abs(fmid) <= tol || Math.abs(hi - lo) <= 1e-14 * (1 + Math.abs(mid))) {
        return { x: mid, residual: fmid };
      }
      if ((flo < 0 && fmid < 0) || (flo > 0 && fmid > 0)) {
        lo = mid;
        flo = fmid;
      } else {
        hi = mid;
        fhi = fmid;
      }
    }
    const finalX = 0.5 * (lo + hi);
    return { x: finalX, residual: fhi };
  }

  const api = { integrateGK, differentiate, solveEquation };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.EngineNumerical = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
