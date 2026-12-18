(function (global) {
  "use strict";

  const Core = typeof module !== "undefined" && module.exports
    ? require("../engine/index.js")
    : global.CalcCore;

  function createTableState() {
    return {
      fExpr: "x^2",
      gExpr: "",
      start: "-2",
      end: "2",
      step: "1",
      activeField: 0,
      scroll: 0,
      rows: [],
    };
  }

  function buildTable(tableState, ctx, settings = {}) {
    let start, end, step;
    try {
      start = Core.evaluateReal(tableState.start || "0", ctx).value;
      end = Core.evaluateReal(tableState.end || "0", ctx).value;
      step = Core.evaluateReal(tableState.step || "1", ctx).value;
    } catch (_) {
      tableState.rows = [{ x: "ERR", fx: "Invalid range", gx: "" }];
      return tableState.rows;
    }
    if (step === 0 || (end - start) / step < 0) {
      tableState.rows = [{ x: "ERR", fx: "Bad step", gx: "" }];
      return tableState.rows;
    }

    const fmt = (v) => Core.formatNumber(v, settings).plain;
    const rows = [];
    for (let i = 0; i < 200; i++) {
      const xv = Math.abs(start + i * step) < 1e-13 ? 0 : start + i * step;
      if ((step > 0 && xv > end + 1e-10) || (step < 0 && xv < end - 1e-10)) break;
      const localCtx = { ...ctx, vars: { ...(ctx.vars || {}), x: xv } };
      let fx = "ERR";
      let gx = "";
      try {
        fx = fmt(Core.evaluateReal(tableState.fExpr || "0", localCtx).value);
      } catch (_) {}
      if (tableState.gExpr && tableState.gExpr.trim()) {
        try {
          gx = fmt(Core.evaluateReal(tableState.gExpr, localCtx).value);
        } catch (_) {
          gx = "ERR";
        }
      }
      rows.push({ x: fmt(xv), fx, gx });
    }
    tableState.rows = rows;
    tableState.scroll = 0;
    return rows;
  }

  function exportTableCSV(tableState) {
    const hasG = Boolean(tableState.gExpr && tableState.gExpr.trim());
    const header = hasG ? "x,f(x),g(x)" : "x,f(x)";
    const lines = (tableState.rows || []).map((r) =>
      hasG ? `${r.x},${r.fx},${r.gx}` : `${r.x},${r.fx}`
    );
    return [header, ...lines].join("\n");
  }

  const api = {
    createTableState,
    buildTable,
    exportTableCSV,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.AppTable = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
