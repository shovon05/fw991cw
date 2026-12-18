(function (global) {
  "use strict";

  const Core = typeof module !== "undefined" && module.exports
    ? require("../engine/index.js")
    : global.CalcCore;

  /**
   * Parse comparison expression like "x < 0", "x >= 2", "x != 1" using Core AST.
   */
  function evalCondition(condStr, scopeVars, ctx) {
    const m = /^(.+?)(<=|>=|!=|==|<|>|=)(.+)$/.exec(String(condStr).trim());
    if (!m) {
      const v = Core.evaluateReal(condStr, { ...ctx, vars: scopeVars }).value;
      return v !== 0;
    }
    const lhs = Core.evaluateReal(m[1], { ...ctx, vars: scopeVars }).value;
    const rhs = Core.evaluateReal(m[3], { ...ctx, vars: scopeVars }).value;
    const op = m[2];
    if (op === "<") return lhs < rhs;
    if (op === "<=") return lhs <= rhs;
    if (op === ">") return lhs > rhs;
    if (op === ">=") return lhs >= rhs;
    if (op === "!=") return Math.abs(lhs - rhs) > 1e-10;
    return Math.abs(lhs - rhs) <= 1e-10;
  }

  function normalizeParamVars(str) {
    let out = String(str || "").replace(/θ/g, "x");
    if (!/\bx\b/.test(out)) {
      out = out.replace(/\bt\b/g, "x");
    }
    return out;
  }

  /**
   * Compile a graph expression string into a fast evaluator fn(scopeVars) -> number | NaN.
   * Supports standard Core AST expressions AND piecewise syntax:
   *   { cond1: expr1; cond2: expr2; exprDefault }
   */
  function compileExpression(exprStr, ctx = {}) {
    const raw = normalizeParamVars(exprStr).trim();
    if (!raw) return () => NaN;

    // Piecewise block: { x < 0: -x; x >= 0: x^2 }
    if (raw.startsWith("{") && raw.endsWith("}")) {
      const inner = raw.slice(1, -1).split(";").map((s) => s.trim()).filter(Boolean);
      const branches = inner.map((part) => {
        const idx = part.indexOf(":");
        if (idx === -1) {
          const ast = Core.parseExpression(part, { autoBalance: true });
          return { cond: null, ast };
        }
        const cond = part.slice(0, idx).trim();
        const body = part.slice(idx + 1).trim();
        const ast = Core.parseExpression(body, { autoBalance: true });
        return { cond, ast };
      });
      return (scopeVars) => {
        const localCtx = { ...ctx, vars: { ...(ctx.vars || {}), ...scopeVars } };
        for (const br of branches) {
          try {
            if (br.cond === null || evalCondition(br.cond, localCtx.vars, localCtx)) {
              return Core.evalRealNode(br.ast, localCtx, null, 0).value;
            }
          } catch (_) {
            return NaN;
          }
        }
        return NaN;
      };
    }

    const ast = Core.parseExpression(raw, { autoBalance: true });
    return (scopeVars) => {
      try {
        const localCtx = { ...ctx, vars: { ...(ctx.vars || {}), ...scopeVars } };
        const v = Core.evalRealNode(ast, localCtx, null, 0).value;
        return Number.isFinite(v) ? v : NaN;
      } catch (_) {
        return NaN;
      }
    };
  }

  /**
   * Adaptive 1D sampler for y = f(x) with midpoint refinement on steep slopes
   * and discontinuity/asymptote splitting so poles never draw false vertical lines.
   */
  function sampleCartesian(fn, xmin, xmax, ymin, ymax, baseSamples = 320) {
    const spanX = xmax - xmin;
    const spanY = Math.max(1e-6, ymax - ymin);
    if (spanX <= 0) return [];

    const dx = spanX / baseSamples;
    const pts = [];
    for (let i = 0; i <= baseSamples; i++) {
      const x = xmin + i * dx;
      pts.push({ x, y: fn({ x }) });
    }

    // Adaptive midpoint refinement where slope is steep or domain boundary occurs
    const refined = [];
    const maxDepth = 4;
    function refineSegment(p1, p2, depth) {
      const y1 = p1.y;
      const y2 = p2.y;
      const v1 = Number.isFinite(y1);
      const v2 = Number.isFinite(y2);
      if (depth >= maxDepth) {
        refined.push(p1);
        return;
      }
      const midX = 0.5 * (p1.x + p2.x);
      const midY = fn({ x: midX });
      const vMid = Number.isFinite(midY);

      // Refine near domain boundary or steep slope / high curvature
      const needsRefine =
        (v1 !== v2) ||
        (v1 && v2 && (
          Math.abs(y2 - y1) > 0.18 * spanY ||
          (vMid && Math.abs(midY - 0.5 * (y1 + y2)) > 0.03 * spanY)
        ));

      if (needsRefine) {
        const pm = { x: midX, y: midY };
        refineSegment(p1, pm, depth + 1);
        refineSegment(pm, p2, depth + 1);
      } else {
        refined.push(p1);
      }
    }

    for (let i = 0; i < pts.length - 1; i++) {
      refineSegment(pts[i], pts[i + 1], 0);
    }
    refined.push(pts[pts.length - 1]);

    // Split into contiguous polylines; detect poles / jump discontinuities
    const segments = [];
    let current = [];
    const jumpThreshold = spanY * 1.4;

    for (let i = 0; i < refined.length; i++) {
      const p = refined[i];
      if (!Number.isFinite(p.y)) {
        if (current.length) { segments.push(current); current = []; }
        continue;
      }
      if (current.length > 0) {
        const prev = current[current.length - 1];
        const dy = Math.abs(p.y - prev.y);
        const oppositeOffscreen =
          ((prev.y > ymax && p.y < ymin) || (prev.y < ymin && p.y > ymax)) && dy > spanY;
        const steepJump = dy > jumpThreshold && (p.x - prev.x) < dx * 1.1;
        if (oppositeOffscreen || steepJump) {
          segments.push(current);
          current = [];
        }
      }
      current.push(p);
    }
    if (current.length) segments.push(current);
    return segments;
  }

  function sampleParametric(fx, fy, tmin, tmax, steps = 400) {
    if (tmax <= tmin || steps < 2) return [];
    const dt = (tmax - tmin) / steps;
    const segments = [];
    let current = [];
    for (let i = 0; i <= steps; i++) {
      const t = tmin + i * dt;
      const x = fx({ t, x: t });
      const y = fy({ t, x: t });
      if (Number.isFinite(x) && Number.isFinite(y)) {
        current.push({ x, y, t });
      } else if (current.length) {
        segments.push(current);
        current = [];
      }
    }
    if (current.length) segments.push(current);
    return segments;
  }

  function samplePolar(fr, tmin, tmax, angleMode = "RAD", steps = 400) {
    if (tmax <= tmin || steps < 2) return [];
    const dt = (tmax - tmin) / steps;
    const segments = [];
    let current = [];
    for (let i = 0; i <= steps; i++) {
      const th = tmin + i * dt;
      const r = fr({ x: th, t: th });
      if (!Number.isFinite(r)) {
        if (current.length) { segments.push(current); current = []; }
        continue;
      }
      const rad = angleMode === "DEG" ? (th * Math.PI) / 180 : angleMode === "GRAD" ? (th * Math.PI) / 200 : th;
      current.push({ x: r * Math.cos(rad), y: r * Math.sin(rad), theta: th, r });
    }
    if (current.length) segments.push(current);
    return segments;
  }

  /**
   * Parse and sample an implicit equation "LHS = RHS" via Marching Squares.
   * Returns an array of 2-point line segments [{ x1, y1, x2, y2 }].
   */
  function sampleImplicit(eqStr, xmin, xmax, ymin, ymax, ctx = {}, gridN = 64) {
    const parts = String(eqStr || "").split("=");
    const exprStr = parts.length === 2 ? `(${parts[0]}) - (${parts[1]})` : eqStr;
    const fn = compileExpression(exprStr, ctx);

    const dx = (xmax - xmin) / gridN;
    const dy = (ymax - ymin) / gridN;
    const grid = Array.from({ length: gridN + 1 }, (_, iy) => {
      const y = ymin + iy * dy;
      return Array.from({ length: gridN + 1 }, (_, ix) => {
        const x = xmin + ix * dx;
        return fn({ x, y });
      });
    });

    const interp = (x1, y1, v1, x2, y2, v2) => {
      const denom = v1 - v2;
      const t = Math.abs(denom) < 1e-14 ? 0.5 : v1 / denom;
      return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
    };

    const lines = [];
    for (let iy = 0; iy < gridN; iy++) {
      const y0 = ymin + iy * dy;
      const y1 = y0 + dy;
      for (let ix = 0; ix < gridN; ix++) {
        const x0 = xmin + ix * dx;
        const x1 = x0 + dx;
        const v00 = grid[iy][ix];
        const v10 = grid[iy][ix + 1];
        const v11 = grid[iy + 1][ix + 1];
        const v01 = grid[iy + 1][ix];
        if (![v00, v10, v11, v01].every(Number.isFinite)) continue;

        const hits = [];
        if ((v00 <= 0 && v10 > 0) || (v00 > 0 && v10 <= 0)) hits.push(interp(x0, y0, v00, x1, y0, v10));
        if ((v10 <= 0 && v11 > 0) || (v10 > 0 && v11 <= 0)) hits.push(interp(x1, y0, v10, x1, y1, v11));
        if ((v11 <= 0 && v01 > 0) || (v11 > 0 && v01 <= 0)) hits.push(interp(x1, y1, v11, x0, y1, v01));
        if ((v01 <= 0 && v00 > 0) || (v01 > 0 && v00 <= 0)) hits.push(interp(x0, y1, v01, x0, y0, v00));

        if (hits.length === 2) {
          lines.push({ x1: hits[0].x, y1: hits[0].y, x2: hits[1].x, y2: hits[1].y });
        } else if (hits.length === 4) {
          lines.push({ x1: hits[0].x, y1: hits[0].y, x2: hits[1].x, y2: hits[1].y });
          lines.push({ x1: hits[2].x, y1: hits[2].y, x2: hits[3].x, y2: hits[3].y });
        }
      }
    }
    return lines;
  }

  /**
   * Parse an inequality like "y > x^2 - 1" or "x^2 + y^2 <= 9" into a predicate (x, y) -> boolean
   * plus boundary curve expression if y-explicit.
   */
  function compileInequality(ineqStr, ctx = {}) {
    const m = /^(.+?)(<=|>=|<|>)(.+)$/.exec(String(ineqStr || "").trim());
    if (!m) return null;
    const lhsFn = compileExpression(m[1], ctx);
    const op = m[2];
    const rhsFn = compileExpression(m[3], ctx);
    const test = (x, y) => {
      const l = lhsFn({ x, y });
      const r = rhsFn({ x, y });
      if (!Number.isFinite(l) || !Number.isFinite(r)) return false;
      if (op === "<") return l < r;
      if (op === "<=") return l <= r;
      if (op === ">") return l > r;
      return l >= r;
    };
    const isYExplicit = m[1].trim() === "y";
    return {
      test,
      op,
      strict: op === "<" || op === ">",
      boundaryType: isYExplicit ? "cartesian" : "implicit",
      boundaryExpr: isYExplicit ? m[3].trim() : `${m[1].trim()} = ${m[3].trim()}`,
    };
  }

  const api = {
    compileExpression,
    sampleCartesian,
    sampleParametric,
    samplePolar,
    sampleImplicit,
    compileInequality,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.GraphSampler = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
