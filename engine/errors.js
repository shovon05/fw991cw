(function (global) {
  "use strict";

  const ERROR_TYPES = Object.freeze({
    MATH: "Math ERROR",
    SYNTAX: "Syntax ERROR",
    STACK: "Stack ERROR",
    ARGUMENT: "Argument ERROR",
    DIMENSION: "Dimension ERROR",
    CIRCULAR: "Circular ERROR",
    CANT_SOLVE: "Can't Solve",
  });

  /**
   * Structured calculator error carrying type and optional source position
   * so the UI can jump the editor cursor directly to the offending token.
   */
  class CalcError extends Error {
    constructor(type, pos = null, detail = "") {
      super(type);
      this.name = "CalcError";
      this.type = type;
      this.pos = typeof pos === "number" && pos >= 0 ? pos : null;
      this.detail = detail;
    }
  }

  function isCalcError(err) {
    return err instanceof CalcError || (err && err.name === "CalcError");
  }

  const api = { ERROR_TYPES, CalcError, isCalcError };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.EngineErrors = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
