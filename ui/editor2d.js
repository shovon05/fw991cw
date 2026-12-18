(function (global) {
  "use strict";

  let nextId = 1;
  function genId() {
    return "n" + nextId++;
  }

  function createRow(items = []) {
    return { kind: "row", id: genId(), items };
  }

  function cloneRow(row) {
    return {
      kind: "row",
      id: row.id,
      items: row.items.map(cloneNode),
    };
  }

  function cloneNode(node) {
    switch (node.kind) {
      case "char":
        return { kind: "char", id: node.id, ch: node.ch };
      case "token":
        return { kind: "token", id: node.id, text: node.text, engineText: node.engineText };
      case "frac":
        return { kind: "frac", id: node.id, num: cloneRow(node.num), den: cloneRow(node.den) };
      case "sqrt":
        return { kind: "sqrt", id: node.id, body: cloneRow(node.body) };
      case "nroot":
        return { kind: "nroot", id: node.id, index: cloneRow(node.index), body: cloneRow(node.body) };
      case "pow":
        return { kind: "pow", id: node.id, exp: cloneRow(node.exp) };
      case "abs":
        return { kind: "abs", id: node.id, body: cloneRow(node.body) };
      case "integ":
        return { kind: "integ", id: node.id, body: cloneRow(node.body), lower: cloneRow(node.lower), upper: cloneRow(node.upper) };
      case "sum":
        return { kind: "sum", id: node.id, body: cloneRow(node.body), lower: cloneRow(node.lower), upper: cloneRow(node.upper) };
      case "deriv":
        return { kind: "deriv", id: node.id, body: cloneRow(node.body), at: cloneRow(node.at) };
      case "matrix":
        return {
          kind: "matrix",
          id: node.id,
          rows: node.rows,
          cols: node.cols,
          cells: node.cells.map((r) => r.map(cloneRow)),
        };
      default:
        return { ...node };
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function getChildRows(node) {
    switch (node.kind) {
      case "frac": return [node.num, node.den];
      case "sqrt": return [node.body];
      case "nroot": return [node.index, node.body];
      case "pow": return [node.exp];
      case "abs": return [node.body];
      case "integ": return [node.lower, node.upper, node.body];
      case "sum": return [node.lower, node.upper, node.body];
      case "deriv": return [node.body, node.at];
      case "matrix": return node.cells.flat();
      default: return [];
    }
  }

  function isSimpleBaseNode(node) {
    if (!node) return false;
    if (node.kind === "char") return /[0-9.a-zA-Zπ]/.test(node.ch);
    if (node.kind === "token") return /^(Ans|PreAns|Ran#|pi)$/.test(node.engineText);
    return false;
  }

  /**
   * 2D Natural Textbook Expression Editor tree with structured cursor movement,
   * UNDO/REDO history, plain/engine serialization, and error-position cursor jump.
   */
  class Editor2D {
    constructor() {
      this.root = createRow();
      this.cursor = { rowId: this.root.id, index: 0 };
      this.undoStack = [];
      this.redoStack = [];
    }

    findRowInfo(targetId, row = this.root, parentNode = null, parentRow = null, parentIndex = -1, childSlot = -1) {
      if (row.id === targetId) {
        return { row, parentNode, parentRow, parentIndex, childSlot };
      }
      for (let i = 0; i < row.items.length; i++) {
        const node = row.items[i];
        const children = getChildRows(node);
        for (let s = 0; s < children.length; s++) {
          const found = this.findRowInfo(targetId, children[s], node, row, i, s);
          if (found) return found;
        }
      }
      return null;
    }

    activeRowInfo() {
      const info = this.findRowInfo(this.cursor.rowId);
      if (!info) {
        this.cursor = { rowId: this.root.id, index: this.root.items.length };
        return this.findRowInfo(this.root.id);
      }
      return info;
    }

    saveSnapshot() {
      this.undoStack.push({
        root: cloneRow(this.root),
        cursor: { ...this.cursor },
      });
      if (this.undoStack.length > 80) this.undoStack.shift();
      this.redoStack = [];
    }

    canUndo() {
      return this.undoStack.length > 0;
    }

    undo() {
      if (this.undoStack.length === 0) return false;
      this.redoStack.push({
        root: cloneRow(this.root),
        cursor: { ...this.cursor },
      });
      const prev = this.undoStack.pop();
      this.root = prev.root;
      this.cursor = prev.cursor;
      return true;
    }

    redo() {
      if (this.redoStack.length === 0) return false;
      this.undoStack.push({
        root: cloneRow(this.root),
        cursor: { ...this.cursor },
      });
      const next = this.redoStack.pop();
      this.root = next.root;
      this.cursor = next.cursor;
      return true;
    }

    clear(saveUndo = true) {
      if (saveUndo && !this.isEmpty()) this.saveSnapshot();
      this.root = createRow();
      this.cursor = { rowId: this.root.id, index: 0 };
    }

    isEmpty() {
      return this.root.items.length === 0;
    }

    insertNode(node, moveInsideRow = null) {
      this.saveSnapshot();
      const { row } = this.activeRowInfo();
      const idx = Math.max(0, Math.min(this.cursor.index, row.items.length));
      row.items.splice(idx, 0, node);
      if (moveInsideRow) {
        this.cursor = { rowId: moveInsideRow.id, index: moveInsideRow.items.length };
      } else {
        this.cursor = { rowId: row.id, index: idx + 1 };
      }
    }

    insertChar(ch) {
      this.insertNode({ kind: "char", id: genId(), ch });
    }

    insertToken(text, engineText = text) {
      this.insertNode({ kind: "token", id: genId(), text, engineText });
    }

    insertText(str) {
      if (!str) return;
      this.saveSnapshot();
      const { row } = this.activeRowInfo();
      let idx = Math.max(0, Math.min(this.cursor.index, row.items.length));
      for (const ch of str) {
        row.items.splice(idx, 0, { kind: "char", id: genId(), ch });
        idx++;
      }
      this.cursor = { rowId: row.id, index: idx };
    }

    insertTemplate(kind, opts = {}) {
      if (kind === "frac") {
        this.saveSnapshot();
        const { row } = this.activeRowInfo();
        const idx = Math.max(0, Math.min(this.cursor.index, row.items.length));
        // Pull preceding simple number/ident into numerator if present
        let pullStart = idx;
        while (pullStart > 0 && isSimpleBaseNode(row.items[pullStart - 1])) {
          pullStart--;
        }
        const pulled = row.items.splice(pullStart, idx - pullStart);
        const num = createRow(pulled);
        const den = createRow();
        const node = { kind: "frac", id: genId(), num, den };
        row.items.splice(pullStart, 0, node);
        this.cursor = pulled.length > 0
          ? { rowId: den.id, index: 0 }
          : { rowId: num.id, index: 0 };
        return;
      }
      if (kind === "sqrt") {
        const body = createRow();
        this.insertNode({ kind: "sqrt", id: genId(), body }, body);
        return;
      }
      if (kind === "nroot") {
        this.saveSnapshot();
        const { row } = this.activeRowInfo();
        const idx = Math.max(0, Math.min(this.cursor.index, row.items.length));
        let pullStart = idx;
        while (pullStart > 0 && isSimpleBaseNode(row.items[pullStart - 1])) {
          pullStart--;
        }
        const pulled = row.items.splice(pullStart, idx - pullStart);
        const index = createRow(pulled);
        const body = createRow();
        row.items.splice(pullStart, 0, { kind: "nroot", id: genId(), index, body });
        this.cursor = pulled.length > 0
          ? { rowId: body.id, index: 0 }
          : { rowId: index.id, index: 0 };
        return;
      }
      if (kind === "pow") {
        const exp = createRow();
        this.insertNode({ kind: "pow", id: genId(), exp }, exp);
        return;
      }
      if (kind === "pow2" || kind === "pow3" || kind === "recip") {
        const val = kind === "pow2" ? "2" : kind === "pow3" ? "3" : "-1";
        const exp = createRow([...val].map((ch) => ({ kind: "char", id: genId(), ch })));
        this.insertNode({ kind: "pow", id: genId(), exp }, null);
        return;
      }
      if (kind === "abs") {
        const body = createRow();
        this.insertNode({ kind: "abs", id: genId(), body }, body);
        return;
      }
      if (kind === "integ") {
        const lower = createRow();
        const upper = createRow();
        const body = createRow();
        this.insertNode({ kind: "integ", id: genId(), lower, upper, body }, body);
        return;
      }
      if (kind === "sum") {
        const lower = createRow();
        const upper = createRow();
        const body = createRow();
        this.insertNode({ kind: "sum", id: genId(), lower, upper, body }, body);
        return;
      }
      if (kind === "deriv") {
        const body = createRow();
        const at = createRow();
        this.insertNode({ kind: "deriv", id: genId(), body, at }, body);
        return;
      }
      if (kind === "matrix") {
        const rows = opts.rows || 2;
        const cols = opts.cols || 2;
        const cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => createRow()));
        this.insertNode({ kind: "matrix", id: genId(), rows, cols, cells }, cells[0][0]);
      }
    }

    deleteBackward() {
      const info = this.activeRowInfo();
      const { row, parentNode, parentRow, parentIndex, childSlot } = info;
      if (this.cursor.index > 0) {
        this.saveSnapshot();
        const target = row.items[this.cursor.index - 1];
        const children = getChildRows(target);
        // If deleting an empty container template or any node before cursor, remove it
        if (children.length > 0 && children.some((c) => c.items.length > 0)) {
          // Enter the last non-empty child slot at the end, like ClassWiz DEL
          const nonEmpty = [...children].reverse().find((c) => c.items.length > 0);
          this.undoStack.pop(); // no structural mutation yet
          this.cursor = { rowId: nonEmpty.id, index: nonEmpty.items.length };
          return;
        }
        row.items.splice(this.cursor.index - 1, 1);
        this.cursor.index -= 1;
        return;
      }

      // At index 0 of a child slot: if whole parent template is empty, delete the template
      if (parentNode && parentRow) {
        const children = getChildRows(parentNode);
        const allEmpty = children.every((c) => c.items.length === 0);
        if (allEmpty) {
          this.saveSnapshot();
          parentRow.items.splice(parentIndex, 1);
          this.cursor = { rowId: parentRow.id, index: parentIndex };
          return;
        }
        if (childSlot > 0) {
          const prevSlot = children[childSlot - 1];
          this.cursor = { rowId: prevSlot.id, index: prevSlot.items.length };
        } else {
          this.cursor = { rowId: parentRow.id, index: parentIndex };
        }
      }
    }

    moveLeft() {
      const info = this.activeRowInfo();
      const { row, parentNode, parentRow, parentIndex, childSlot } = info;
      if (this.cursor.index > 0) {
        const prevNode = row.items[this.cursor.index - 1];
        const children = getChildRows(prevNode);
        if (children.length > 0) {
          const lastChild = children[children.length - 1];
          this.cursor = { rowId: lastChild.id, index: lastChild.items.length };
          return;
        }
        this.cursor.index -= 1;
        return;
      }
      if (parentNode && parentRow) {
        const children = getChildRows(parentNode);
        if (childSlot > 0) {
          const prevSlot = children[childSlot - 1];
          this.cursor = { rowId: prevSlot.id, index: prevSlot.items.length };
        } else {
          this.cursor = { rowId: parentRow.id, index: parentIndex };
        }
      }
    }

    moveRight() {
      const info = this.activeRowInfo();
      const { row, parentNode, parentRow, parentIndex, childSlot } = info;
      if (this.cursor.index < row.items.length) {
        const nextNode = row.items[this.cursor.index];
        const children = getChildRows(nextNode);
        if (children.length > 0) {
          this.cursor = { rowId: children[0].id, index: 0 };
          return;
        }
        this.cursor.index += 1;
        return;
      }
      if (parentNode && parentRow) {
        const children = getChildRows(parentNode);
        if (childSlot + 1 < children.length) {
          const nextSlot = children[childSlot + 1];
          this.cursor = { rowId: nextSlot.id, index: 0 };
        } else {
          this.cursor = { rowId: parentRow.id, index: parentIndex + 1 };
        }
      }
    }

    moveUp() {
      const info = this.activeRowInfo();
      const { parentNode, childSlot } = info;
      if (!parentNode) return false;
      if (parentNode.kind === "frac" && childSlot === 1) {
        this.cursor = { rowId: parentNode.num.id, index: Math.min(this.cursor.index, parentNode.num.items.length) };
        return true;
      }
      if ((parentNode.kind === "integ" || parentNode.kind === "sum") && childSlot === 0) {
        this.cursor = { rowId: parentNode.upper.id, index: Math.min(this.cursor.index, parentNode.upper.items.length) };
        return true;
      }
      if (parentNode.kind === "matrix") {
        const r = Math.floor(childSlot / parentNode.cols);
        const c = childSlot % parentNode.cols;
        if (r > 0) {
          const target = parentNode.cells[r - 1][c];
          this.cursor = { rowId: target.id, index: Math.min(this.cursor.index, target.items.length) };
          return true;
        }
      }
      return false;
    }

    moveDown() {
      const info = this.activeRowInfo();
      const { parentNode, childSlot } = info;
      if (!parentNode) return false;
      if (parentNode.kind === "frac" && childSlot === 0) {
        this.cursor = { rowId: parentNode.den.id, index: Math.min(this.cursor.index, parentNode.den.items.length) };
        return true;
      }
      if ((parentNode.kind === "integ" || parentNode.kind === "sum") && childSlot === 1) {
        this.cursor = { rowId: parentNode.lower.id, index: Math.min(this.cursor.index, parentNode.lower.items.length) };
        return true;
      }
      if (parentNode.kind === "matrix") {
        const r = Math.floor(childSlot / parentNode.cols);
        const c = childSlot % parentNode.cols;
        if (r + 1 < parentNode.rows) {
          const target = parentNode.cells[r + 1][c];
          this.cursor = { rowId: target.id, index: Math.min(this.cursor.index, target.items.length) };
          return true;
        }
      }
      return false;
    }

    moveHome() {
      this.cursor = { rowId: this.root.id, index: 0 };
    }

    moveEnd() {
      this.cursor = { rowId: this.root.id, index: this.root.items.length };
    }

    /**
     * Serialize the 2D expression tree into a flat engine expression string,
     * along with a character-index-to-{rowId, index} map for error cursor jumping.
     */
    toEngineStringWithMap() {
      let out = "";
      const posMap = [];

      const emit = (str, rowId, index) => {
        for (let i = 0; i < str.length; i++) {
          out += str[i];
          posMap.push({ rowId, index });
        }
      };

      const walkRow = (row) => {
        for (let i = 0; i < row.items.length; i++) {
          const node = row.items[i];
          switch (node.kind) {
            case "char":
              emit(node.ch, row.id, i);
              break;
            case "token":
              emit(node.engineText, row.id, i);
              break;
            case "frac":
              emit("((", node.num.id, 0);
              walkRow(node.num);
              emit(")/(", node.den.id, 0);
              walkRow(node.den);
              emit("))", row.id, i + 1);
              break;
            case "sqrt":
              emit("sqrt(", node.body.id, 0);
              walkRow(node.body);
              emit(")", row.id, i + 1);
              break;
            case "nroot":
              emit("(", node.index.id, 0);
              walkRow(node.index);
              emit(")ˣ√(", node.body.id, 0);
              walkRow(node.body);
              emit(")", row.id, i + 1);
              break;
            case "pow":
              emit("^(", node.exp.id, 0);
              walkRow(node.exp);
              emit(")", row.id, i + 1);
              break;
            case "abs":
              emit("abs(", node.body.id, 0);
              walkRow(node.body);
              emit(")", row.id, i + 1);
              break;
            case "integ":
              emit("integ(", node.body.id, 0);
              walkRow(node.body);
              emit(",", node.lower.id, 0);
              walkRow(node.lower);
              emit(",", node.upper.id, 0);
              walkRow(node.upper);
              emit(")", row.id, i + 1);
              break;
            case "sum":
              emit("sum(", node.body.id, 0);
              walkRow(node.body);
              emit(",", node.lower.id, 0);
              walkRow(node.lower);
              emit(",", node.upper.id, 0);
              walkRow(node.upper);
              emit(")", row.id, i + 1);
              break;
            case "deriv":
              emit("deriv(", node.body.id, 0);
              walkRow(node.body);
              emit(",", node.at.id, 0);
              walkRow(node.at);
              emit(")", row.id, i + 1);
              break;
            case "matrix":
              emit("[", row.id, i);
              for (let r = 0; r < node.rows; r++) {
                if (r > 0) emit(";", row.id, i);
                for (let c = 0; c < node.cols; c++) {
                  if (c > 0) emit(",", row.id, i);
                  walkRow(node.cells[r][c]);
                }
              }
              emit("]", row.id, i + 1);
              break;
          }
        }
      };

      walkRow(this.root);
      posMap.push({ rowId: this.root.id, index: this.root.items.length });
      return { text: out, posMap };
    }

    toEngineString() {
      return this.toEngineStringWithMap().text;
    }

    jumpToEnginePos(pos) {
      if (typeof pos !== "number" || pos < 0) return;
      const { posMap } = this.toEngineStringWithMap();
      const clamped = Math.min(pos, posMap.length - 1);
      const target = posMap[clamped];
      if (target) {
        this.cursor = { rowId: target.rowId, index: target.index };
      }
    }

    /**
     * Render a clean text representation (used for history/subtitles & existing tests).
     */
    toPlainText() {
      const renderRowPlain = (row) =>
        row.items.map((node) => {
          switch (node.kind) {
            case "char": return node.ch;
            case "token": return node.text;
            case "frac": return `(${renderRowPlain(node.num)}/${renderRowPlain(node.den)})`;
            case "sqrt": return `√(${renderRowPlain(node.body)})`;
            case "nroot": return `${renderRowPlain(node.index)}ˣ√(${renderRowPlain(node.body)})`;
            case "pow": {
              const e = renderRowPlain(node.exp);
              if (e === "2") return "^2";
              if (e === "3") return "^3";
              if (e === "-1") return "^(-1)";
              return `^(${e})`;
            }
            case "abs": return `|${renderRowPlain(node.body)}|`;
            case "integ": return `∫(${renderRowPlain(node.body)},${renderRowPlain(node.lower)},${renderRowPlain(node.upper)})`;
            case "sum": return `Σ(${renderRowPlain(node.body)},${renderRowPlain(node.lower)},${renderRowPlain(node.upper)})`;
            case "deriv": return `d/dx(${renderRowPlain(node.body)},${renderRowPlain(node.at)})`;
            case "matrix":
              return "[" + node.cells.map((r) => r.map(renderRowPlain).join(",")).join(";") + "]";
            default: return "";
          }
        }).join("");
      return renderRowPlain(this.root);
    }

    /**
     * Render 2D Natural Textbook Display HTML with active-slot 4-gradation highlight
     * and blinking caret at the exact cursor location.
     */
    toHtml(showCaret = true) {
      const activeRowId = this.cursor.rowId;
      const activeIndex = this.cursor.index;

      const renderSlot = (row, placeholderCls = "tb-slot") => {
        const isActive = row.id === activeRowId;
        const inner = renderRow(row);
        const cls = isActive ? `${placeholderCls} tb-active-slot` : placeholderCls;
        return `<span class="${cls}" data-row-id="${row.id}">${inner}</span>`;
      };

      const renderRow = (row) => {
        const isActive = row.id === activeRowId;
        let html = "";
        if (row.items.length === 0 && !isActive) {
          return `<span class="tb-placeholder">□</span>`;
        }
        for (let i = 0; i <= row.items.length; i++) {
          if (showCaret && isActive && i === activeIndex) {
            html += `<span class="caret"></span>`;
          }
          if (i === row.items.length) break;
          const node = row.items[i];
          switch (node.kind) {
            case "char":
              html += escapeHtml(node.ch);
              break;
            case "token":
              html += `<span class="tb-tok">${escapeHtml(node.text)}</span>`;
              break;
            case "frac":
              html += `<span class="tb-frac"><span class="tb-num">${renderSlot(node.num)}</span><span class="tb-den">${renderSlot(node.den)}</span></span>`;
              break;
            case "sqrt":
              html += `<span class="tb-sqrt"><span class="tb-rad-sym">√</span><span class="tb-rad-body">${renderSlot(node.body)}</span></span>`;
              break;
            case "nroot":
              html += `<span class="tb-nroot"><sup class="tb-root-idx">${renderSlot(node.index)}</sup><span class="tb-sqrt"><span class="tb-rad-sym">√</span><span class="tb-rad-body">${renderSlot(node.body)}</span></span></span>`;
              break;
            case "pow":
              html += `<sup class="tb-pow">${renderSlot(node.exp)}</sup>`;
              break;
            case "abs":
              html += `<span class="tb-abs"><span class="tb-bar">|</span>${renderSlot(node.body)}<span class="tb-bar">|</span></span>`;
              break;
            case "integ":
              html += `<span class="tb-calc"><span class="tb-calc-op"><span class="tb-calc-sym">∫</span><span class="tb-calc-bounds"><span class="tb-bound">${renderSlot(node.upper)}</span><span class="tb-bound">${renderSlot(node.lower)}</span></span></span>(${renderSlot(node.body)})<span class="tb-dx">dx</span></span>`;
              break;
            case "sum":
              html += `<span class="tb-calc"><span class="tb-calc-op"><span class="tb-calc-sym">Σ</span><span class="tb-calc-bounds"><span class="tb-bound">${renderSlot(node.upper)}</span><span class="tb-bound">x=${renderSlot(node.lower)}</span></span></span>(${renderSlot(node.body)})</span>`;
              break;
            case "deriv":
              html += `<span class="tb-calc"><span class="tb-deriv-frac">d/dx</span>(${renderSlot(node.body)})<span class="tb-at">|<sub>x=${renderSlot(node.at)}</sub></span></span>`;
              break;
            case "matrix":
              html += `<span class="tb-matrix" style="grid-template-columns:repeat(${node.cols},auto)">${node.cells.map((r) => r.map((c) => `<span class="tb-cell">${renderSlot(c)}</span>`).join("")).join("")}</span>`;
              break;
          }
        }
        return html;
      };

      return renderRow(this.root);
    }

    /**
     * Populate the editor from a plain string (e.g. history replay or paste),
     * preserving atomic function tokens for smart DEL.
     */
    loadFromString(str, atomicTokens = []) {
      this.saveSnapshot();
      this.root = createRow();
      const s = String(str ?? "");
      let i = 0;
      const sorted = [...atomicTokens].sort((a, b) => b.length - a.length);
      while (i < s.length) {
        const rest = s.slice(i);
        const tok = sorted.find((t) => rest.startsWith(t));
        if (tok) {
          this.root.items.push({ kind: "token", id: genId(), text: tok, engineText: tok });
          i += tok.length;
        } else {
          this.root.items.push({ kind: "char", id: genId(), ch: s[i] });
          i++;
        }
      }
      this.cursor = { rowId: this.root.id, index: this.root.items.length };
    }

    serializeState() {
      return { root: cloneRow(this.root), cursor: { ...this.cursor } };
    }

    restoreState(snap) {
      if (!snap || !snap.root) return;
      this.root = cloneRow(snap.root);
      this.cursor = { ...snap.cursor };
    }
  }

  const api = { Editor2D, createRow };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.UiEditor2D = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
