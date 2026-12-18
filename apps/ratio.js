(function (global) {
  "use strict";

  const Core = typeof module !== "undefined" && module.exports
    ? require("../engine/index.js")
    : global.CalcCore;

  /**
   * Ratio app state & solver for proportions a : b = c : d.
   * Exactly one of the 4 fields is "x" (or "?").
   */
  function createRatioState() {
    return {
      fields: ["3", "4", "6", "x"],
      activeField: 0,
      resultText: "x = 8",
      error: "",
    };
  }

  function solveRatioState(ratioState, ctx) {
    try {
      const [a, b, c, d] = ratioState.fields;
      const res = Core.solveRatio(a, b, c, d, ctx);
      const settings = ctx.settings || {};
      const exactFmt = res.exact ? Core.formatExact(res.exact, settings) : null;
      const decFmt = Core.formatNumber(res.value, settings);
      ratioState.resultText = exactFmt && exactFmt.plain !== decFmt.plain
        ? `x = ${exactFmt.plain} (${decFmt.plain})`
        : `x = ${decFmt.plain}`;
      ratioState.error = "";
      return res;
    } catch (e) {
      ratioState.error = e && e.message ? e.message : "Math ERROR";
      ratioState.resultText = "";
      return null;
    }
  }

  const api = { createRatioState, solveRatioState };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.AppRatio = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
