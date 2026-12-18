(function (global) {
  "use strict";

  const Sampler = typeof module !== "undefined" && module.exports
    ? require("./sampler.js")
    : global.GraphSampler;

  const COLORS = ["#0b7a75", "#c95d1e", "#3b5bdb", "#a61e4d", "#5c940d", "#7048e8"];

  function createGraphState() {
    return {
      plots: [
        { id: 1, type: "cartesian", expr: "sin(x)", visible: true, color: COLORS[0], tmin: -10, tmax: 10 },
      ],
      nextPlotId: 2,
      window: { xmin: -10, xmax: 10, ymin: -6.5, ymax: 6.5, xscale: 2, yscale: 2 },
      showGrid: true,
      showAxes: true,
      showStatOverlay: false,
      trace: { active: false, plotId: 1, x: 0, y: 0 },
      analysis: {
        markers: [],     // [{ x, y, label }]
        tangent: null,   // { x, y, slope }
        integral: null,  // { plotId, a, b, value }
        summary: "",
      },
    };
  }

  function worldToScreen(wx, wy, win, w, h) {
    const sx = ((wx - win.xmin) / (win.xmax - win.xmin)) * w;
    const sy = h - ((wy - win.ymin) / (win.ymax - win.ymin)) * h;
    return { sx, sy };
  }

  function screenToWorld(sx, sy, win, w, h) {
    const wx = win.xmin + (sx / w) * (win.xmax - win.xmin);
    const wy = win.ymax - (sy / h) * (win.ymax - win.ymin);
    return { wx, wy };
  }

  function niceStep(span, targetTicks = 8) {
    const rough = span / targetTicks;
    const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
    const frac = rough / pow10;
    const mult = frac <= 1.5 ? 1 : frac <= 3 ? 2 : frac <= 7 ? 5 : 10;
    return mult * pow10;
  }

  function escapeXml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /**
   * Render graph state to an HTML5 2D canvas context.
   */
  function renderToCanvas(canvas, graphState, calcCtx = {}, statData = null) {
    if (!canvas || !canvas.getContext) return;
    let ctx2d = null;
    try { ctx2d = canvas.getContext("2d"); } catch (_) { return; }
    if (!ctx2d) return;
    const w = canvas.width;
    const h = canvas.height;
    const win = graphState.window;
    const angleMode = calcCtx.angleMode || "DEG";

    ctx2d.clearRect(0, 0, w, h);
    ctx2d.fillStyle = "#f9faf8";
    ctx2d.fillRect(0, 0, w, h);

    // Grid
    const xStep = win.xscale > 0 ? win.xscale : niceStep(win.xmax - win.xmin);
    const yStep = win.yscale > 0 ? win.yscale : niceStep(win.ymax - win.ymin);

    if (graphState.showGrid) {
      ctx2d.strokeStyle = "#e3e7e2";
      ctx2d.lineWidth = 1;
      const x0 = Math.ceil(win.xmin / xStep) * xStep;
      for (let gx = x0; gx <= win.xmax; gx += xStep) {
        const { sx } = worldToScreen(gx, 0, win, w, h);
        ctx2d.beginPath(); ctx2d.moveTo(sx, 0); ctx2d.lineTo(sx, h); ctx2d.stroke();
      }
      const y0 = Math.ceil(win.ymin / yStep) * yStep;
      for (let gy = y0; gy <= win.ymax; gy += yStep) {
        const { sy } = worldToScreen(0, gy, win, w, h);
        ctx2d.beginPath(); ctx2d.moveTo(0, sy); ctx2d.lineTo(w, sy); ctx2d.stroke();
      }
    }

    // Axes
    if (graphState.showAxes) {
      ctx2d.strokeStyle = "#4b5563";
      ctx2d.lineWidth = 1.4;
      const origin = worldToScreen(0, 0, win, w, h);
      if (origin.sy >= 0 && origin.sy <= h) {
        ctx2d.beginPath(); ctx2d.moveTo(0, origin.sy); ctx2d.lineTo(w, origin.sy); ctx2d.stroke();
      }
      if (origin.sx >= 0 && origin.sx <= w) {
        ctx2d.beginPath(); ctx2d.moveTo(origin.sx, 0); ctx2d.lineTo(origin.sx, h); ctx2d.stroke();
      }
    }

    // Integral shaded area
    if (graphState.analysis.integral) {
      const { plotId, a, b } = graphState.analysis.integral;
      const plot = graphState.plots.find((p) => p.id === plotId);
      if (plot && plot.type === "cartesian") {
        try {
          const fn = Sampler.compileExpression(plot.expr, calcCtx);
          const lo = Math.min(a, b);
          const hi = Math.max(a, b);
          ctx2d.fillStyle = "rgba(11, 122, 117, 0.22)";
          ctx2d.beginPath();
          const p0 = worldToScreen(lo, 0, win, w, h);
          ctx2d.moveTo(p0.sx, p0.sy);
          const steps = 100;
          for (let i = 0; i <= steps; i++) {
            const x = lo + ((hi - lo) * i) / steps;
            const y = fn({ x });
            const pt = worldToScreen(x, Number.isFinite(y) ? y : 0, win, w, h);
            ctx2d.lineTo(pt.sx, pt.sy);
          }
          const pEnd = worldToScreen(hi, 0, win, w, h);
          ctx2d.lineTo(pEnd.sx, pEnd.sy);
          ctx2d.closePath();
          ctx2d.fill();
        } catch (_) {}
      }
    }

    // Plots
    for (const plot of graphState.plots) {
      if (!plot.visible || !plot.expr.trim()) continue;
      ctx2d.strokeStyle = plot.color;
      ctx2d.lineWidth = 2;

      try {
        if (plot.type === "cartesian") {
          const fn = Sampler.compileExpression(plot.expr, calcCtx);
          const segs = Sampler.sampleCartesian(fn, win.xmin, win.xmax, win.ymin, win.ymax);
          for (const seg of segs) {
            ctx2d.beginPath();
            seg.forEach((p, idx) => {
              const { sx, sy } = worldToScreen(p.x, p.y, win, w, h);
              if (idx === 0) ctx2d.moveTo(sx, sy);
              else ctx2d.lineTo(sx, sy);
            });
            ctx2d.stroke();
          }
        } else if (plot.type === "parametric") {
          const [xExpr, yExpr] = plot.expr.split(",");
          const fx = Sampler.compileExpression(xExpr, calcCtx);
          const fy = Sampler.compileExpression(yExpr || "t", calcCtx);
          const segs = Sampler.sampleParametric(fx, fy, plot.tmin ?? -10, plot.tmax ?? 10);
          for (const seg of segs) {
            ctx2d.beginPath();
            seg.forEach((p, idx) => {
              const { sx, sy } = worldToScreen(p.x, p.y, win, w, h);
              if (idx === 0) ctx2d.moveTo(sx, sy);
              else ctx2d.lineTo(sx, sy);
            });
            ctx2d.stroke();
          }
        } else if (plot.type === "polar") {
          const fr = Sampler.compileExpression(plot.expr, calcCtx);
          const tmax = plot.tmax ?? (angleMode === "DEG" ? 360 : angleMode === "GRAD" ? 400 : 2 * Math.PI);
          const segs = Sampler.samplePolar(fr, plot.tmin ?? 0, tmax, angleMode);
          for (const seg of segs) {
            ctx2d.beginPath();
            seg.forEach((p, idx) => {
              const { sx, sy } = worldToScreen(p.x, p.y, win, w, h);
              if (idx === 0) ctx2d.moveTo(sx, sy);
              else ctx2d.lineTo(sx, sy);
            });
            ctx2d.stroke();
          }
        } else if (plot.type === "implicit") {
          const lines = Sampler.sampleImplicit(plot.expr, win.xmin, win.xmax, win.ymin, win.ymax, calcCtx);
          ctx2d.beginPath();
          for (const ln of lines) {
            const p1 = worldToScreen(ln.x1, ln.y1, win, w, h);
            const p2 = worldToScreen(ln.x2, ln.y2, win, w, h);
            ctx2d.moveTo(p1.sx, p1.sy);
            ctx2d.lineTo(p2.sx, p2.sy);
          }
          ctx2d.stroke();
        } else if (plot.type === "inequality") {
          const ineq = Sampler.compileInequality(plot.expr, calcCtx);
          if (ineq) {
            ctx2d.fillStyle = plot.color + "33";
            const cell = 6;
            for (let py = 0; py < h; py += cell) {
              for (let px = 0; px < w; px += cell) {
                const { wx, wy } = screenToWorld(px + cell / 2, py + cell / 2, win, w, h);
                if (ineq.test(wx, wy)) ctx2d.fillRect(px, py, cell, cell);
              }
            }
            if (ineq.strict) ctx2d.setLineDash([5, 4]);
            if (ineq.boundaryType === "cartesian") {
              const fn = Sampler.compileExpression(ineq.boundaryExpr, calcCtx);
              for (const seg of Sampler.sampleCartesian(fn, win.xmin, win.xmax, win.ymin, win.ymax)) {
                ctx2d.beginPath();
                seg.forEach((p, idx) => {
                  const pt = worldToScreen(p.x, p.y, win, w, h);
                  if (idx === 0) ctx2d.moveTo(pt.sx, pt.sy);
                  else ctx2d.lineTo(pt.sx, pt.sy);
                });
                ctx2d.stroke();
              }
            } else {
              const lines = Sampler.sampleImplicit(ineq.boundaryExpr, win.xmin, win.xmax, win.ymin, win.ymax, calcCtx);
              ctx2d.beginPath();
              for (const ln of lines) {
                const p1 = worldToScreen(ln.x1, ln.y1, win, w, h);
                const p2 = worldToScreen(ln.x2, ln.y2, win, w, h);
                ctx2d.moveTo(p1.sx, p1.sy); ctx2d.lineTo(p2.sx, p2.sy);
              }
              ctx2d.stroke();
            }
            ctx2d.setLineDash([]);
          }
        }
      } catch (_) {}
    }

    // Stat scatter overlay
    if (graphState.showStatOverlay && statData && statData.xs && statData.xs.length) {
      ctx2d.fillStyle = "#d9480f";
      for (let i = 0; i < statData.xs.length; i++) {
        const y = statData.ys && i < statData.ys.length ? statData.ys[i] : 0;
        const { sx, sy } = worldToScreen(statData.xs[i], y, win, w, h);
        ctx2d.beginPath();
        ctx2d.arc(sx, sy, 3.5, 0, Math.PI * 2);
        ctx2d.fill();
      }
      if (statData.reg && typeof statData.reg.predictY === "function") {
        ctx2d.strokeStyle = "#d9480f";
        ctx2d.lineWidth = 1.6;
        ctx2d.beginPath();
        for (let i = 0; i <= 120; i++) {
          const x = win.xmin + ((win.xmax - win.xmin) * i) / 120;
          try {
            const y = statData.reg.predictY(x);
            if (Number.isFinite(y)) {
              const { sx, sy } = worldToScreen(x, y, win, w, h);
              if (i === 0) ctx2d.moveTo(sx, sy);
              else ctx2d.lineTo(sx, sy);
            }
          } catch (_) {}
        }
        ctx2d.stroke();
      }
    }

    // Tangent line
    if (graphState.analysis.tangent) {
      const { x, y, slope } = graphState.analysis.tangent;
      const yL = y + slope * (win.xmin - x);
      const yR = y + slope * (win.xmax - x);
      const pL = worldToScreen(win.xmin, yL, win, w, h);
      const pR = worldToScreen(win.xmax, yR, win, w, h);
      ctx2d.strokeStyle = "#e67700";
      ctx2d.lineWidth = 1.6;
      ctx2d.setLineDash([4, 3]);
      ctx2d.beginPath(); ctx2d.moveTo(pL.sx, pL.sy); ctx2d.lineTo(pR.sx, pR.sy); ctx2d.stroke();
      ctx2d.setLineDash([]);
    }

    // Markers & Trace crosshair
    for (const m of graphState.analysis.markers) {
      const { sx, sy } = worldToScreen(m.x, m.y, win, w, h);
      ctx2d.fillStyle = "#c92a2a";
      ctx2d.beginPath(); ctx2d.arc(sx, sy, 4, 0, Math.PI * 2); ctx2d.fill();
    }
    if (graphState.trace.active && Number.isFinite(graphState.trace.y)) {
      const { sx, sy } = worldToScreen(graphState.trace.x, graphState.trace.y, win, w, h);
      ctx2d.strokeStyle = "#1864ab";
      ctx2d.lineWidth = 1;
      ctx2d.beginPath(); ctx2d.moveTo(sx - 7, sy); ctx2d.lineTo(sx + 7, sy); ctx2d.stroke();
      ctx2d.beginPath(); ctx2d.moveTo(sx, sy - 7); ctx2d.lineTo(sx, sy + 7); ctx2d.stroke();
    }
  }

  /**
   * Generate a standalone SVG string matching the canvas plot.
   */
  function exportSVG(graphState, calcCtx = {}, statData = null, w = 480, h = 320) {
    const win = graphState.window;
    const angleMode = calcCtx.angleMode || "DEG";
    const els = [];
    els.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="#f9faf8"/>`);

    const xStep = win.xscale > 0 ? win.xscale : niceStep(win.xmax - win.xmin);
    const yStep = win.yscale > 0 ? win.yscale : niceStep(win.ymax - win.ymin);

    if (graphState.showGrid) {
      const x0 = Math.ceil(win.xmin / xStep) * xStep;
      for (let gx = x0; gx <= win.xmax; gx += xStep) {
        const { sx } = worldToScreen(gx, 0, win, w, h);
        els.push(`<line x1="${sx.toFixed(1)}" y1="0" x2="${sx.toFixed(1)}" y2="${h}" stroke="#e3e7e2"/>`);
      }
      const y0 = Math.ceil(win.ymin / yStep) * yStep;
      for (let gy = y0; gy <= win.ymax; gy += yStep) {
        const { sy } = worldToScreen(0, gy, win, w, h);
        els.push(`<line x1="0" y1="${sy.toFixed(1)}" x2="${w}" y2="${sy.toFixed(1)}" stroke="#e3e7e2"/>`);
      }
    }

    if (graphState.showAxes) {
      const origin = worldToScreen(0, 0, win, w, h);
      if (origin.sy >= 0 && origin.sy <= h) {
        els.push(`<line x1="0" y1="${origin.sy.toFixed(1)}" x2="${w}" y2="${origin.sy.toFixed(1)}" stroke="#4b5563" stroke-width="1.4"/>`);
      }
      if (origin.sx >= 0 && origin.sx <= w) {
        els.push(`<line x1="${origin.sx.toFixed(1)}" y1="0" x2="${origin.sx.toFixed(1)}" y2="${h}" stroke="#4b5563" stroke-width="1.4"/>`);
      }
    }

    for (const plot of graphState.plots) {
      if (!plot.visible || !plot.expr.trim()) continue;
      try {
        if (plot.type === "cartesian") {
          const fn = Sampler.compileExpression(plot.expr, calcCtx);
          for (const seg of Sampler.sampleCartesian(fn, win.xmin, win.xmax, win.ymin, win.ymax)) {
            const pts = seg.map((p) => {
              const { sx, sy } = worldToScreen(p.x, p.y, win, w, h);
              return `${sx.toFixed(1)},${sy.toFixed(1)}`;
            }).join(" ");
            els.push(`<polyline fill="none" stroke="${escapeXml(plot.color)}" stroke-width="2" points="${pts}"/>`);
          }
        } else if (plot.type === "parametric") {
          const [xExpr, yExpr] = plot.expr.split(",");
          const fx = Sampler.compileExpression(xExpr, calcCtx);
          const fy = Sampler.compileExpression(yExpr || "t", calcCtx);
          for (const seg of Sampler.sampleParametric(fx, fy, plot.tmin ?? -10, plot.tmax ?? 10)) {
            const pts = seg.map((p) => {
              const { sx, sy } = worldToScreen(p.x, p.y, win, w, h);
              return `${sx.toFixed(1)},${sy.toFixed(1)}`;
            }).join(" ");
            els.push(`<polyline fill="none" stroke="${escapeXml(plot.color)}" stroke-width="2" points="${pts}"/>`);
          }
        } else if (plot.type === "polar") {
          const fr = Sampler.compileExpression(plot.expr, calcCtx);
          const tmax = plot.tmax ?? (angleMode === "DEG" ? 360 : angleMode === "GRAD" ? 400 : 2 * Math.PI);
          for (const seg of Sampler.samplePolar(fr, plot.tmin ?? 0, tmax, angleMode)) {
            const pts = seg.map((p) => {
              const { sx, sy } = worldToScreen(p.x, p.y, win, w, h);
              return `${sx.toFixed(1)},${sy.toFixed(1)}`;
            }).join(" ");
            els.push(`<polyline fill="none" stroke="${escapeXml(plot.color)}" stroke-width="2" points="${pts}"/>`);
          }
        } else if (plot.type === "implicit") {
          const lines = Sampler.sampleImplicit(plot.expr, win.xmin, win.xmax, win.ymin, win.ymax, calcCtx);
          for (const ln of lines) {
            const p1 = worldToScreen(ln.x1, ln.y1, win, w, h);
            const p2 = worldToScreen(ln.x2, ln.y2, win, w, h);
            els.push(`<line x1="${p1.sx.toFixed(1)}" y1="${p1.sy.toFixed(1)}" x2="${p2.sx.toFixed(1)}" y2="${p2.sy.toFixed(1)}" stroke="${escapeXml(plot.color)}" stroke-width="2"/>`);
          }
        }
      } catch (_) {}
    }

    if (graphState.showStatOverlay && statData && statData.xs) {
      for (let i = 0; i < statData.xs.length; i++) {
        const y = statData.ys && i < statData.ys.length ? statData.ys[i] : 0;
        const { sx, sy } = worldToScreen(statData.xs[i], y, win, w, h);
        els.push(`<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="3.5" fill="#d9480f"/>`);
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${els.join("")}</svg>`;
  }

  function exportPNG(canvas) {
    if (!canvas || typeof canvas.toDataURL !== "function") return "";
    return canvas.toDataURL("image/png");
  }

  const api = {
    COLORS,
    createGraphState,
    worldToScreen,
    screenToWorld,
    renderToCanvas,
    exportSVG,
    exportPNG,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.GraphRenderer = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
