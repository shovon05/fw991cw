(function (global) {
  "use strict";

  const Core = typeof module !== "undefined" && module.exports
    ? require("../engine/index.js")
    : global.CalcCore;

  const { CalcError, ERROR_TYPES } = Core;

  const COLS = ["A", "B", "C", "D", "E"];
  const NUM_COLS = 5;
  const NUM_ROWS = 45;
  const MAX_ITEMS = 170;

  function parseCellRef(ref) {
    const m = /^(\$?)([A-E])(\$?)([1-9][0-9]?)$/.exec(String(ref).trim().toUpperCase());
    if (!m) return null;
    const col = COLS.indexOf(m[2]);
    const row = parseInt(m[4], 10) - 1;
    if (col < 0 || row < 0 || row >= NUM_ROWS) return null;
    return { col, row, absCol: m[1] === "$", absRow: m[3] === "$", key: `${COLS[col]}${row + 1}` };
  }

  function cellKey(col, row) {
    return `${COLS[col]}${row + 1}`;
  }

  function expandRange(rangeStr) {
    const parts = String(rangeStr).split(":");
    if (parts.length !== 2) return null;
    const a = parseCellRef(parts[0]);
    const b = parseCellRef(parts[1]);
    if (!a || !b) return null;
    const r0 = Math.min(a.row, b.row);
    const r1 = Math.max(a.row, b.row);
    const c0 = Math.min(a.col, b.col);
    const c1 = Math.max(a.col, b.col);
    const keys = [];
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        keys.push(cellKey(c, r));
      }
    }
    return keys;
  }

  function shiftFormulaRefs(formula, dCol, dRow) {
    if (!String(formula).startsWith("=")) return formula;
    return "=" + formula.slice(1).replace(/(\$?)([A-E])(\$?)([1-9][0-9]?)/g, (full, ac, colL, ar, rowStr) => {
      const cIdx = COLS.indexOf(colL);
      const rIdx = parseInt(rowStr, 10) - 1;
      if (cIdx < 0 || rIdx < 0 || rIdx >= NUM_ROWS) return full;
      const nc = ac ? cIdx : cIdx + dCol;
      const nr = ar ? rIdx : rIdx + dRow;
      if (nc < 0 || nc >= NUM_COLS || nr < 0 || nr >= NUM_ROWS) return full;
      return `${ac}${COLS[nc]}${ar}${nr + 1}`;
    });
  }

  function createSpreadsheetState() {
    return {
      cells: {}, // key "A1" -> raw string (number, expr, or "=formula")
      values: {}, // key -> numeric value or error string
      activeCol: 0,
      activeRow: 0,
      scrollRow: 0,
      input: "",
      clipboard: null, // { raw, col, row }
      error: "",
    };
  }

  function countNonEmpty(cells) {
    let count = 0;
    for (const v of Object.values(cells)) {
      if (v !== undefined && v !== null && String(v).trim() !== "") count++;
    }
    return count;
  }

  function setCell(sheet, col, row, raw) {
    if (col < 0 || col >= NUM_COLS || row < 0 || row >= NUM_ROWS) {
      throw new CalcError(ERROR_TYPES.ARGUMENT);
    }
    const key = cellKey(col, row);
    const trimmed = String(raw ?? "").trim();
    const wasEmpty = !sheet.cells[key] || String(sheet.cells[key]).trim() === "";
    if (trimmed === "") {
      delete sheet.cells[key];
      sheet.error = "";
      return;
    }
    if (wasEmpty && countNonEmpty(sheet.cells) >= MAX_ITEMS) {
      sheet.error = "Memory Full (max 170)";
      throw new CalcError(ERROR_TYPES.MEMORY || "Memory Full");
    }
    sheet.cells[key] = trimmed;
    sheet.error = "";
  }

  function recalculate(sheet, ctx = {}) {
    const cache = {};
    const visiting = new Set();

    function evalCell(key) {
      if (key in cache) {
        if (cache[key] instanceof Error) throw cache[key];
        return cache[key];
      }
      if (visiting.has(key)) {
        throw new CalcError(ERROR_TYPES.CIRCULAR);
      }
      const raw = sheet.cells[key];
      if (raw === undefined || String(raw).trim() === "") {
        cache[key] = 0;
        return 0;
      }
      visiting.add(key);
      try {
        let exprStr = String(raw).trim();
        if (exprStr.startsWith("=")) exprStr = exprStr.slice(1);

        // Replace range aggregate functions: Sum(A1:A5), Mean(A1:A5), Avg(...), Min(...), Max(...)
        exprStr = exprStr.replace(
          /\b(Sum|Mean|Avg|Min|Max)\s*\(\s*([A-E][1-9][0-9]?\s*:\s*[A-E][1-9][0-9]?)\s*\)/gi,
          (_, fn, range) => {
            const keys = expandRange(range.replace(/\s+/g, ""));
            if (!keys || !keys.length) throw new CalcError(ERROR_TYPES.SYNTAX);
            const vals = keys
              .filter((k) => sheet.cells[k] !== undefined && String(sheet.cells[k]).trim() !== "")
              .map((k) => evalCell(k));
            if (!vals.length) {
              if (fn.toLowerCase() === "sum") return "0";
              throw new CalcError(ERROR_TYPES.MATH);
            }
            const low = fn.toLowerCase();
            let ans;
            if (low === "sum") ans = vals.reduce((a, b) => a + b, 0);
            else if (low === "mean" || low === "avg") ans = vals.reduce((a, b) => a + b, 0) / vals.length;
            else if (low === "min") ans = Math.min(...vals);
            else ans = Math.max(...vals);
            return `(${ans})`;
          }
        );

        // Replace individual cell references ($A$1, A1, B12)
        exprStr = exprStr.replace(/\$?([A-E])\$?([1-9][0-9]?)/g, (full, colL, rowStr) => {
          const ref = parseCellRef(`${colL}${rowStr}`);
          if (!ref) return full;
          const v = evalCell(ref.key);
          return `(${v})`;
        });

        const res = Core.evaluateReal(exprStr, ctx).value;
        cache[key] = res;
        return res;
      } catch (e) {
        const err = e instanceof Error ? e : new CalcError(ERROR_TYPES.MATH);
        cache[key] = err;
        throw err;
      } finally {
        visiting.delete(key);
      }
    }

    const out = {};
    for (const key of Object.keys(sheet.cells)) {
      try {
        out[key] = evalCell(key);
      } catch (e) {
        out[key] = e.message || "ERR";
      }
    }
    sheet.values = out;
    return out;
  }

  function fillDown(sheet, startCol, startRow, count, ctx = {}) {
    const srcKey = cellKey(startCol, startRow);
    const srcRaw = sheet.cells[srcKey];
    if (srcRaw === undefined) return;
    for (let k = 1; k <= count; k++) {
      const r = startRow + k;
      if (r >= NUM_ROWS) break;
      const shifted = shiftFormulaRefs(srcRaw, 0, k);
      setCell(sheet, startCol, r, shifted);
    }
    recalculate(sheet, ctx);
  }

  function fillRight(sheet, startCol, startRow, count, ctx = {}) {
    const srcKey = cellKey(startCol, startRow);
    const srcRaw = sheet.cells[srcKey];
    if (srcRaw === undefined) return;
    for (let k = 1; k <= count; k++) {
      const c = startCol + k;
      if (c >= NUM_COLS) break;
      const shifted = shiftFormulaRefs(srcRaw, k, 0);
      setCell(sheet, c, startRow, shifted);
    }
    recalculate(sheet, ctx);
  }

  function copyCell(sheet) {
    const key = cellKey(sheet.activeCol, sheet.activeRow);
    sheet.clipboard = {
      raw: sheet.cells[key] || "",
      col: sheet.activeCol,
      row: sheet.activeRow,
    };
  }

  function pasteCell(sheet, ctx = {}) {
    if (!sheet.clipboard) return;
    const dCol = sheet.activeCol - sheet.clipboard.col;
    const dRow = sheet.activeRow - sheet.clipboard.row;
    const val = shiftFormulaRefs(sheet.clipboard.raw, dCol, dRow);
    setCell(sheet, sheet.activeCol, sheet.activeRow, val);
    recalculate(sheet, ctx);
  }

  const api = {
    COLS,
    NUM_COLS,
    NUM_ROWS,
    MAX_ITEMS,
    cellKey,
    parseCellRef,
    expandRange,
    shiftFormulaRefs,
    countNonEmpty,
    createSpreadsheetState,
    setCell,
    recalculate,
    fillDown,
    fillRight,
    copyCell,
    pasteCell,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.AppSpreadsheet = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
