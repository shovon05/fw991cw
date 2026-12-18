(function (global) {
  "use strict";

  const Core = typeof module !== "undefined" && module.exports
    ? require("../engine/index.js")
    : global.CalcCore;

  function bisectRoot(fn, a, b, tol = 1e-11) {
    let fa = fn(a);
    let fb = fn(b);
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null;
    if (Math.abs(fa) < tol) return a;
    if (Math.abs(fb) < tol) return b;
    if (fa * fb > 0) return null;
    let lo = a, hi = b;
    for (let i = 0; i < 64; i++) {
      const mid = 0.5 * (lo + hi);
      const fm = fn(mid);
      if (!Number.isFinite(fm)) return null;
      if (Math.abs(fm) < tol || Math.abs(hi - lo) < tol) return mid;
      if (fa * fm <= 0) {
        hi = mid; fb = fm;
      } else {
        lo = mid; fa = fm;
      }
    }
    return 0.5 * (lo + hi);
  }

  function findRoots(fn, xmin, xmax, steps = 250) {
    const f = (x) => fn({ x });
    const dx = (xmax - xmin) / steps;
    const roots = [];
    const addRoot = (r) => {
      if (r === null || !Number.isFinite(r)) return;
      const clean = Math.abs(r) < 1e-11 ? 0 : r;
      if (Math.abs(f(clean)) > 1e-4) return; // filter pole sign-changes
      if (!roots.some((prev) => Math.abs(prev - clean) < 1e-5)) {
        roots.push(clean);
      }
    };

    let prevX = xmin;
    let prevY = f(prevX);
    for (let i = 1; i <= steps; i++) {
      const x = xmin + i * dx;
      const y = f(x);
      if (Number.isFinite(y)) {
        if (Math.abs(y) < 1e-11) addRoot(x);
        else if (Number.isFinite(prevY) && prevY * y < 0) {
          addRoot(bisectRoot(f, prevX, x));
        }
      }
      prevX = x;
      prevY = y;
    }
    return roots;
  }

  function goldenSection(f, a, b, findMax = false) {
    const phi = (Math.sqrt(5) - 1) / 2;
    let x1 = b - phi * (b - a);
    let x2 = a + phi * (b - a);
    let f1 = f(x1);
    let f2 = f(x2);
    for (let i = 0; i < 60; i++) {
      const better = findMax ? f1 > f2 : f1 < f2;
      if (better) {
        b = x2; x2 = x1; f2 = f1;
        x1 = b - phi * (b - a); f1 = f(x1);
      } else {
        a = x1; x1 = x2; f1 = f2;
        x2 = a + phi * (b - a); f2 = f(x2);
      }
      if (Math.abs(b - a) < 1e-10) break;
    }
    const x = 0.5 * (a + b);
    const y = f(x);
    return Number.isFinite(y) ? { x: Math.abs(x) < 1e-10 ? 0 : x, y: Math.abs(y) < 1e-11 ? 0 : y } : null;
  }

  function findExtrema(fn, xmin, xmax, steps = 250) {
    const f = (x) => fn({ x });
    const dx = (xmax - xmin) / steps;
    const minima = [];
    const maxima = [];
    const ys = [];
    for (let i = 0; i <= steps; i++) ys.push({ x: xmin + i * dx, y: f(xmin + i * dx) });

    for (let i = 1; i < ys.length - 1; i++) {
      const a = ys[i - 1], b = ys[i], c = ys[i + 1];
      if (!Number.isFinite(a.y) || !Number.isFinite(b.y) || !Number.isFinite(c.y)) continue;
      if (b.y < a.y && b.y < c.y) {
        const m = goldenSection(f, a.x, c.x, false);
        if (m) minima.push(m);
      } else if (b.y > a.y && b.y > c.y) {
        const m = goldenSection(f, a.x, c.x, true);
        if (m) maxima.push(m);
      }
    }
    return { minima, maxima };
  }

  function findYIntercept(fn) {
    const y = fn({ x: 0 });
    return Number.isFinite(y) ? { x: 0, y: Math.abs(y) < 1e-12 ? 0 : y } : null;
  }

  function findIntersections(fn1, fn2, xmin, xmax, steps = 250) {
    const diff = (vars) => fn1(vars) - fn2(vars);
    const xs = findRoots(diff, xmin, xmax, steps);
    return xs.map((x) => ({ x, y: fn1({ x }) })).filter((p) => Number.isFinite(p.y));
  }

  function valueAt(fn, x) {
    const y = fn({ x });
    return Number.isFinite(y) ? { x, y } : null;
  }

  function tangentAt(fn, x0) {
    const y0 = fn({ x: x0 });
    if (!Number.isFinite(y0)) return null;
    const slope = Core.differentiate((x) => {
      const v = fn({ x });
      if (!Number.isFinite(v)) throw new Core.CalcError(Core.ERROR_TYPES.MATH);
      return v;
    }, x0);
    return { x: x0, y: y0, slope };
  }

  function integralBetween(fn, a, b) {
    const res = Core.integrateGK((x) => {
      const v = fn({ x });
      if (!Number.isFinite(v)) throw new Core.CalcError(Core.ERROR_TYPES.MATH);
      return v;
    }, a, b);
    return res.value;
  }

  /**
   * Compute a smart Y window for active Cartesian functions, rejecting pole spikes
   * via percentile clipping (5th..95th percentile + 15% padding).
   */
  function autoFitY(fns, xmin, xmax, samples = 200) {
    const ys = [];
    const dx = (xmax - xmin) / samples;
    for (const fn of fns) {
      for (let i = 0; i <= samples; i++) {
        const y = fn({ x: xmin + i * dx });
        if (Number.isFinite(y) && Math.abs(y) < 1e6) ys.push(y);
      }
    }
    if (!ys.length) return { ymin: -10, ymax: 10 };
    ys.sort((a, b) => a - b);
    const lo = ys[Math.floor(ys.length * 0.04)];
    const hi = ys[Math.min(ys.length - 1, Math.ceil(ys.length * 0.96))];
    const span = hi - lo;
    if (span < 1e-6) return { ymin: lo - 5, ymax: hi + 5 };
    const pad = span * 0.15;
    return { ymin: lo - pad, ymax: hi + pad };
  }

  const api = {
    findRoots,
    findExtrema,
    findYIntercept,
    findIntersections,
    valueAt,
    tangentAt,
    integralBetween,
    autoFitY,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.GraphAnalyzer = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
