(function (global) {
  "use strict";

  const Sampler = global.GraphSampler;
  const Analyzer = global.GraphAnalyzer;
  const Renderer = global.GraphRenderer;

  function createGraphController(getCalcCtx, getStatInfo, onSendToCalc) {
    const graphState = Renderer.createGraphState();
    let rafPending = false;
    let lastSvgExport = "";
    let lastPngExport = "";

    const panel = document.getElementById("graphPanel");
    const canvas = document.getElementById("graphCanvas");
    const exprListEl = document.getElementById("graphExprList");
    const statusEl = document.getElementById("graphStatus");
    const xInputEl = document.getElementById("graphParamX");
    const aInputEl = document.getElementById("graphParamA");
    const bInputEl = document.getElementById("graphParamB");

    function scheduleRender() {
      if (rafPending) return;
      rafPending = true;
      const run = () => {
        rafPending = false;
        renderNow();
      };
      if (typeof global.requestAnimationFrame === "function") {
        global.requestAnimationFrame(run);
      } else {
        run();
      }
    }

    function renderNow() {
      if (canvas) {
        Renderer.renderToCanvas(canvas, graphState, getCalcCtx(), getStatInfo());
      }
      renderExprList();
      renderWindowInputs();
      if (statusEl) {
        if (graphState.trace.active) {
          statusEl.textContent = `Trace: x=${graphState.trace.x.toFixed(4)}, y=${Number.isFinite(graphState.trace.y) ? graphState.trace.y.toFixed(4) : "undef"}`;
        } else {
          statusEl.textContent = graphState.analysis.summary || "Drag to pan • Wheel to zoom";
        }
      }
    }

    function renderWindowInputs() {
      const ids = ["xmin", "xmax", "ymin", "ymax", "xscale", "yscale"];
      for (const k of ids) {
        const inp = document.getElementById(`gw-${k}`);
        if (inp && document.activeElement !== inp) {
          inp.value = String(Number(graphState.window[k].toFixed(4)));
        }
      }
    }

    function renderExprList() {
      if (!exprListEl) return;
      exprListEl.innerHTML = graphState.plots.map((p) => `
        <div class="graph-expr-row" data-plot-id="${p.id}">
          <span class="graph-swatch" style="background:${p.color}"></span>
          <select class="graph-type-sel" data-plot-type="${p.id}" aria-label="Plot type">
            ${[["cartesian", "y="], ["parametric", "x(t),y(t)"], ["polar", "r(θ)="], ["implicit", "f(x,y)=g"], ["inequality", "Ineq"]].map(([t, l]) =>
              `<option value="${t}" ${p.type === t ? "selected" : ""}>${l}</option>`
            ).join("")}
          </select>
          <input class="graph-expr-inp" type="text" value="${String(p.expr).replace(/"/g, "&quot;")}" data-plot-expr="${p.id}" aria-label="Graph expression"/>
          <button type="button" class="drawer-btn" data-plot-vis="${p.id}">${p.visible ? "On" : "Off"}</button>
          <button type="button" class="drawer-btn" data-plot-del="${p.id}">✕</button>
        </div>
      `).join("");

      exprListEl.querySelectorAll("[data-plot-type]").forEach((sel) => {
        sel.addEventListener("change", () => {
          const p = graphState.plots.find((x) => x.id === Number(sel.dataset.plotType));
          if (p) { p.type = sel.value; scheduleRender(); }
        });
      });
      exprListEl.querySelectorAll("[data-plot-expr]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const p = graphState.plots.find((x) => x.id === Number(inp.dataset.plotExpr));
          if (p) { p.expr = inp.value; scheduleRender(); }
        });
      });
      exprListEl.querySelectorAll("[data-plot-vis]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const p = graphState.plots.find((x) => x.id === Number(btn.dataset.plotVis));
          if (p) { p.visible = !p.visible; scheduleRender(); }
        });
      });
      exprListEl.querySelectorAll("[data-plot-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          graphState.plots = graphState.plots.filter((x) => x.id !== Number(btn.dataset.plotDel));
          scheduleRender();
        });
      });
    }

    function addPlot(expr = "x^2", type = "cartesian") {
      const id = graphState.nextPlotId++;
      const color = Renderer.COLORS[(id - 1) % Renderer.COLORS.length];
      graphState.plots.push({ id, type, expr, visible: true, color, tmin: -10, tmax: 10 });
      scheduleRender();
    }

    function sendFunctions(exprs, openPanel = true) {
      graphState.plots = [];
      graphState.nextPlotId = 1;
      for (const item of exprs) {
        if (typeof item === "string" && item.trim()) addPlot(item.trim(), "cartesian");
        else if (item && item.expr && item.expr.trim()) addPlot(item.expr.trim(), item.type || "cartesian");
      }
      if (!graphState.plots.length) addPlot("x", "cartesian");
      if (openPanel && panel) panel.classList.add("open");
      renderNow();
    }

    function panBy(fracX, fracY) {
      const w = graphState.window;
      const dx = (w.xmax - w.xmin) * fracX;
      const dy = (w.ymax - w.ymin) * fracY;
      w.xmin += dx; w.xmax += dx;
      w.ymin += dy; w.ymax += dy;
      scheduleRender();
    }

    function zoomBy(factor, cx = null, cy = null) {
      const w = graphState.window;
      const centerX = cx !== null ? cx : 0.5 * (w.xmin + w.xmax);
      const centerY = cy !== null ? cy : 0.5 * (w.ymin + w.ymax);
      w.xmin = centerX + (w.xmin - centerX) * factor;
      w.xmax = centerX + (w.xmax - centerX) * factor;
      w.ymin = centerY + (w.ymin - centerY) * factor;
      w.ymax = centerY + (w.ymax - centerY) * factor;
      scheduleRender();
    }

    function autoFit() {
      const cCtx = getCalcCtx();
      const fns = graphState.plots
        .filter((p) => p.visible && p.type === "cartesian" && p.expr.trim())
        .map((p) => Sampler.compileExpression(p.expr, cCtx));
      if (!fns.length) return;
      const { ymin, ymax } = Analyzer.autoFitY(fns, graphState.window.xmin, graphState.window.xmax);
      graphState.window.ymin = ymin;
      graphState.window.ymax = ymax;
      renderNow();
    }

    function resetView() {
      graphState.window = { xmin: -10, xmax: 10, ymin: -6.5, ymax: 6.5, xscale: 2, yscale: 2 };
      graphState.analysis = { markers: [], tangent: null, integral: null, summary: "" };
      renderNow();
    }

    function firstCartesianPlot() {
      return graphState.plots.find((p) => p.visible && p.type === "cartesian" && p.expr.trim());
    }

    function runAnalysis(kind) {
      const cCtx = getCalcCtx();
      const p1 = firstCartesianPlot();
      if (!p1) return;
      const fn1 = Sampler.compileExpression(p1.expr, cCtx);
      const w = graphState.window;
      graphState.analysis.markers = [];
      graphState.analysis.tangent = null;
      graphState.analysis.integral = null;

      if (kind === "roots") {
        const roots = Analyzer.findRoots(fn1, w.xmin, w.xmax);
        graphState.analysis.markers = roots.map((x) => ({ x, y: 0, label: "Root" }));
        graphState.analysis.summary = roots.length ? `Roots: ${roots.map((r) => r.toFixed(4)).join(", ")}` : "No roots in view";
        if (roots.length && onSendToCalc) onSendToCalc(roots[0]);
      } else if (kind === "extrema") {
        const { minima, maxima } = Analyzer.findExtrema(fn1, w.xmin, w.xmax);
        const all = [...minima.map((m) => ({ ...m, label: "Min" })), ...maxima.map((m) => ({ ...m, label: "Max" }))];
        graphState.analysis.markers = all;
        graphState.analysis.summary = all.length
          ? all.map((e) => `${e.label}(${e.x.toFixed(3)}, ${e.y.toFixed(3)})`).join(" ")
          : "No local extrema";
      } else if (kind === "yint") {
        const pt = Analyzer.findYIntercept(fn1);
        if (pt) {
          graphState.analysis.markers = [pt];
          graphState.analysis.summary = `Y-Int: (0, ${pt.y.toFixed(5)})`;
          if (onSendToCalc) onSendToCalc(pt.y);
        } else {
          graphState.analysis.summary = "Y-Int undefined";
        }
      } else if (kind === "intersect") {
        const cart = graphState.plots.filter((p) => p.visible && p.type === "cartesian" && p.expr.trim());
        if (cart.length < 2) {
          graphState.analysis.summary = "Need 2 visible y=f(x) curves";
        } else {
          const fn2 = Sampler.compileExpression(cart[1].expr, cCtx);
          const pts = Analyzer.findIntersections(fn1, fn2, w.xmin, w.xmax);
          graphState.analysis.markers = pts.map((pt) => ({ ...pt, label: "Int" }));
          graphState.analysis.summary = pts.length
            ? pts.map((pt) => `(${pt.x.toFixed(3)}, ${pt.y.toFixed(3)})`).join(" ")
            : "No intersection in view";
        }
      } else if (kind === "value") {
        const x0 = parseFloat(xInputEl ? xInputEl.value : "0") || 0;
        const pt = Analyzer.valueAt(fn1, x0);
        if (pt) {
          graphState.analysis.markers = [pt];
          graphState.analysis.summary = `f(${x0}) = ${pt.y.toFixed(6)}`;
          if (onSendToCalc) onSendToCalc(pt.y);
        } else {
          graphState.analysis.summary = "Undefined at x";
        }
      } else if (kind === "tangent") {
        const x0 = parseFloat(xInputEl ? xInputEl.value : "0") || 0;
        const tan = Analyzer.tangentAt(fn1, x0);
        if (tan) {
          graphState.analysis.tangent = tan;
          graphState.analysis.markers = [{ x: tan.x, y: tan.y, label: "Tan" }];
          graphState.analysis.summary = `f'(${x0}) = ${tan.slope.toFixed(6)}`;
          if (onSendToCalc) onSendToCalc(tan.slope);
        } else {
          graphState.analysis.summary = "Derivative undefined";
        }
      } else if (kind === "integral") {
        const a = parseFloat(aInputEl ? aInputEl.value : "0") || 0;
        const b = parseFloat(bInputEl ? bInputEl.value : "1") || 1;
        const val = Analyzer.integralBetween(fn1, a, b);
        graphState.analysis.integral = { plotId: p1.id, a, b, value: val };
        graphState.analysis.summary = `∫[${a},${b}] = ${val.toFixed(6)}`;
        if (onSendToCalc) onSendToCalc(val);
      }
      renderNow();
    }

    function exportSVG() {
      lastSvgExport = Renderer.exportSVG(graphState, getCalcCtx(), getStatInfo());
      return lastSvgExport;
    }

    function exportPNG() {
      lastPngExport = Renderer.exportPNG(canvas);
      return lastPngExport;
    }

    // Wire canvas pan/zoom/trace events
    if (canvas) {
      let dragging = false;
      let lastX = 0;
      let lastY = 0;
      let pinchDist = null;

      canvas.addEventListener("pointerdown", (e) => {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
      });
      canvas.addEventListener("pointermove", (e) => {
        const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: canvas.width, height: canvas.height };
        if (graphState.trace.active) {
          const sx = ((e.clientX - rect.left) / (rect.width || canvas.width)) * canvas.width;
          const { wx } = Renderer.screenToWorld(sx, 0, graphState.window, canvas.width, canvas.height);
          const p = firstCartesianPlot();
          if (p) {
            const fn = Sampler.compileExpression(p.expr, getCalcCtx());
            graphState.trace.x = wx;
            graphState.trace.y = fn({ x: wx });
            scheduleRender();
          }
        }
        if (!dragging) return;
        const dxPx = e.clientX - lastX;
        const dyPx = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        const cw = rect.width || canvas.width;
        const ch = rect.height || canvas.height;
        panBy(-dxPx / cw, dyPx / ch);
      });
      const stopDrag = () => { dragging = false; };
      canvas.addEventListener("pointerup", stopDrag);
      canvas.addEventListener("pointerleave", stopDrag);

      canvas.addEventListener("wheel", (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.15 : 0.87;
        const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: canvas.width, height: canvas.height };
        const sx = ((e.clientX - rect.left) / (rect.width || canvas.width)) * canvas.width;
        const sy = ((e.clientY - rect.top) / (rect.height || canvas.height)) * canvas.height;
        const { wx, wy } = Renderer.screenToWorld(sx, sy, graphState.window, canvas.width, canvas.height);
        zoomBy(factor, wx, wy);
      }, { passive: false });

      canvas.addEventListener("touchmove", (e) => {
        if (e.touches && e.touches.length === 2) {
          const d = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          if (pinchDist !== null && d > 0) zoomBy(pinchDist / d);
          pinchDist = d;
        }
      }, { passive: true });
      canvas.addEventListener("touchend", () => { pinchDist = null; });
    }

    // Bind DOM toolbar buttons
    const bindClick = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", fn);
    };
    bindClick("graphAddPlot", () => addPlot("x^2", "cartesian"));
    bindClick("graphZoomIn", () => zoomBy(0.75));
    bindClick("graphZoomOut", () => zoomBy(1.33));
    bindClick("graphAutoFit", autoFit);
    bindClick("graphReset", resetView);
    bindClick("graphToggleGrid", () => { graphState.showGrid = !graphState.showGrid; renderNow(); });
    bindClick("graphToggleAxes", () => { graphState.showAxes = !graphState.showAxes; renderNow(); });
    bindClick("graphToggleTrace", () => {
      graphState.trace.active = !graphState.trace.active;
      if (graphState.trace.active) {
        const p = firstCartesianPlot();
        if (p) {
          const fn = Sampler.compileExpression(p.expr, getCalcCtx());
          graphState.trace.x = 0.5 * (graphState.window.xmin + graphState.window.xmax);
          graphState.trace.y = fn({ x: graphState.trace.x });
        }
      }
      renderNow();
    });
    bindClick("graphToggleStat", () => { graphState.showStatOverlay = !graphState.showStatOverlay; renderNow(); });
    bindClick("graphExportSvg", () => { exportSVG(); });
    bindClick("graphExportPng", () => { exportPNG(); });

    ["xmin", "xmax", "ymin", "ymax", "xscale", "yscale"].forEach((k) => {
      const inp = document.getElementById(`gw-${k}`);
      if (inp) {
        inp.addEventListener("change", () => {
          const v = parseFloat(inp.value);
          if (Number.isFinite(v)) {
            graphState.window[k] = v;
            scheduleRender();
          }
        });
      }
    });

    if (panel) {
      panel.querySelectorAll("[data-graph-analyze]").forEach((btn) => {
        btn.addEventListener("click", () => runAnalysis(btn.dataset.graphAnalyze));
      });
    }

    return {
      graphState,
      addPlot,
      sendFunctions,
      panBy,
      zoomBy,
      autoFit,
      resetView,
      runAnalysis,
      exportSVG,
      exportPNG,
      renderNow,
      getLastExports: () => ({ svg: lastSvgExport, png: lastPngExport }),
    };
  }

  const api = { createGraphController };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.UiGraph = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
