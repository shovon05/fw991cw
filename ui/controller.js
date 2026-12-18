(function (global) {
  "use strict";

  const Core = global.CalcCore;
  const { Editor2D } = global.UiEditor2D;
  const { HOME_APPS, buildCatalogItems, SETTINGS_MENU_SCHEMA } = global.UiMenus;

  const STORAGE_KEY = "fw991cw_state_v3";
  const SETTINGS_STORAGE_KEY = "fw991cw_settings_v1";
  const FORMAT_MODES = ["DEC", "FRAC", "IMPR", "ENG", "DMS"];
  const VAR_NAMES = ["A", "B", "C", "D", "E", "F", "x", "y"];

  // Ordered longest-first for atomic DEL & string loading
  const ATOMIC_TOKENS = [
    "asinh(", "acosh(", "atanh(", "asin(", "acos(", "atan(",
    "sinh(", "cosh(", "tanh(", "sin(", "cos(", "tan(",
    "RanInt(", "integ(", "deriv(", "floor(", "round(", "ceil(",
    "sqrt(", "cbrt(", "conj(", "PreAns", "nPr(", "nCr(",
    "gcd(", "lcm(", "mod(", "Pol(", "Rec(", "sum(",
    "arg(", "abs(", "exp(", "log(", "ln(", "Re(", "Im(", "Rnd(",
    "f(", "g(", "×10^", "ˣ√(", " mod ", "Ran#", "Ans",
  ];

  const storageAdapter = (() => {
    try {
      if (typeof localStorage !== "undefined") return localStorage;
    } catch (_) {}
    return Core.createMemoryStorage();
  })();

  const settingsStore = new Core.SettingsStore(storageAdapter, SETTINGS_STORAGE_KEY);
  const editor = new Editor2D();

  const CAT_TABS = ["ALL", "FUNC", "CONST", "CONV", "TOOLS"];

  const state = {
    app: "CALC",          // CALC | CMPLX | BASE-N | EQN | TABLE | STAT | MATRIX | VECTOR | INEQ | RATIO | SHEET | MATHBOX | GRAPH | SETTINGS | AUTH
    overlay: null,        // null | "HOME" | "CATALOG" | "SOLVE" | "FUNC" | "VARS"
    overlayIndex: 0,
    catalogCat: "ALL",
    settingsIndex: 0,
    poweredOff: false,

    expr: "",
    cursor: 0,
    subText: "",
    shiftActive: false,
    alphaActive: false,
    hypActive: false,
    stoPending: false,
    angleMode: settingsStore.get().angleMode,
    formatMode: "DEC",    // DEC | FRAC | IMPR | ENG | DMS
    showFraction: false,

    memory: 0,
    ans: 0,
    ansExact: null,
    preAns: 0,
    preAnsExact: null,
    complexAns: Core.ComplexValue.zero(),
    complexPolar: false,
    lastComplexValue: Core.ComplexValue.zero(),
    vars: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, x: 0, y: 0 },
    functions: { f: "x^2", g: "2*x" },

    justEvaluated: false,
    hasError: false,
    errorMessage: "Math ERROR",
    errorPos: null,
    lastResultValue: 0,
    lastExactValue: null,
    resultList: null,
    primeFactorsText: null,

    history: [],
    historyCursor: -1,

    solveState: {
      expr: "x^2-2=0",
      targetVar: "x",
      guess: "1",
      activeField: 0,
      result: null,
      residual: null,
      error: "",
    },

    funcState: {
      activeField: 0, // 0: f(x), 1: g(x)
    },

    ratio: global.AppRatio ? global.AppRatio.createRatioState() : { fields: ["3", "4", "6", "x"], activeField: 0, resultText: "x = 8", error: "" },

    matrix: global.AppMatrix ? global.AppMatrix.createMatrixState() : {},

    vector: global.AppVector ? global.AppVector.createVectorState() : {},

    ineq: global.AppInequality ? global.AppInequality.createInequalityState() : {},

    baseN: { base: 10, expr: "0", value: 0, error: "" },

    eqn: {
      type: "quad",
      fields: ["1", "-3", "2"],
      activeField: 0,
      solutions: [],
    },

    table: {
      fExpr: "x^2",
      gExpr: "",
      start: "-2",
      end: "2",
      step: "1",
      activeField: 0,
      scroll: 0,
      rows: [],
    },

    stat: global.AppStatistics ? global.AppStatistics.createStatState() : {
      mode: "1VAR", data: [], yData: [], freq: [], useFreq: false, activeCol: 0, input: "",
      regType: "linear", predictXInput: "0", distType: "normCD", distParams: ["0", "1", "0", "1"],
      distActiveParam: 0, plotKind: "histogram",
    },

    sheet: global.AppSpreadsheet ? global.AppSpreadsheet.createSpreadsheetState() : {},

    mathbox: global.AppMathBox ? global.AppMathBox.createMathBoxState() : {},
  };

  function syncExprSnapshot() {
    state.expr = editor.toPlainText();
    state.cursor = editor.cursor.index;
  }

  /* -------------------------------------------------------------------------
     Persistence & Power Management
     ------------------------------------------------------------------------- */

  function savePersistentState() {
    try {
      storageAdapter.setItem(
        STORAGE_KEY,
        JSON.stringify({
          memory: state.memory,
          vars: state.vars,
          functions: state.functions,
          history: state.history.slice(0, 50),
          statData: state.stat.data.slice(0, 200),
          sheetCells: state.sheet.cells || {},
        })
      );
    } catch (_) {}
  }

  function loadPersistentState() {
    try {
      const s = settingsStore.get();
      state.angleMode = s.angleMode;
      const raw = storageAdapter.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (typeof saved.memory === "number" && Number.isFinite(saved.memory)) state.memory = saved.memory;
      if (saved.vars && typeof saved.vars === "object") {
        for (const k of VAR_NAMES) {
          if (typeof saved.vars[k] === "number" && Number.isFinite(saved.vars[k])) state.vars[k] = saved.vars[k];
        }
      }
      if (saved.functions && typeof saved.functions === "object") {
        if (typeof saved.functions.f === "string") state.functions.f = saved.functions.f;
        if (typeof saved.functions.g === "string") state.functions.g = saved.functions.g;
      }
      if (Array.isArray(saved.history)) {
        state.history = saved.history.filter((h) => h && typeof h.expr === "string" && typeof h.value === "number");
      }
      if (Array.isArray(saved.statData)) {
        state.stat.data = saved.statData.filter((n) => typeof n === "number" && Number.isFinite(n));
      }
      if (saved.sheetCells && typeof saved.sheetCells === "object" && global.AppSpreadsheet) {
        state.sheet.cells = saved.sheetCells;
        global.AppSpreadsheet.recalculate(state.sheet, ctx());
      }
    } catch (_) {}
  }

  function resetAllMemory(mode = "ALL") {
    if (mode === "SETTINGS" || mode === "ALL") {
      settingsStore.reset();
      state.angleMode = settingsStore.get().angleMode;
      state.formatMode = "DEC";
      state.showFraction = false;
      state.complexPolar = false;
    }
    if (mode === "VARS" || mode === "ALL") {
      state.memory = 0;
      state.ans = 0;
      state.ansExact = null;
      state.preAns = 0;
      state.preAnsExact = null;
      state.complexAns = Core.ComplexValue.zero();
      for (const k of VAR_NAMES) state.vars[k] = 0;
      state.functions = { f: "x^2", g: "2*x" };
    }
    if (mode === "ALL") {
      state.history = [];
      state.historyCursor = -1;
      state.stat.data = [];
      state.stat.input = "";
      if (global.AppSpreadsheet) state.sheet = global.AppSpreadsheet.createSpreadsheetState();
      editor.clear(false);
      syncExprSnapshot();
      state.justEvaluated = false;
      state.hasError = false;
      try {
        storageAdapter.removeItem(STORAGE_KEY);
      } catch (_) {}
    } else {
      savePersistentState();
    }
  }

  let autoOffTimer = null;
  function resetIdleTimer() {
    clearTimeout(autoOffTimer);
    const mins = settingsStore.get().autoPowerOffMinutes;
    if (mins > 0 && !state.poweredOff) {
      autoOffTimer = setTimeout(() => {
        state.poweredOff = true;
        render();
      }, mins * 60 * 1000);
      if (autoOffTimer && typeof autoOffTimer.unref === "function") {
        autoOffTimer.unref();
      }
    }
  }

  function wakeIfAsleep() {
    if (state.poweredOff) {
      state.poweredOff = false;
      resetIdleTimer();
      render();
      return true;
    }
    resetIdleTimer();
    return false;
  }

  /* -------------------------------------------------------------------------
     DOM References
     ------------------------------------------------------------------------- */

  const el = {
    calculator: document.getElementById("calculator"),
    screen: document.getElementById("screen"),
    screenMain: document.getElementById("screenMain"),
    lcdOverlay: document.getElementById("lcdOverlay"),
    lcdToast: document.getElementById("lcdToast"),
    exprDisplay: document.getElementById("exprDisplay"),
    subDisplay: document.getElementById("subDisplay"),
    resultDisplay: document.getElementById("resultDisplay"),

    indShift: document.getElementById("ind-shift"),
    indAlpha: document.getElementById("ind-alpha"),
    indHyp: document.getElementById("ind-hyp"),
    indSto: document.getElementById("ind-sto"),
    indM: document.getElementById("ind-m"),
    indApp: document.getElementById("ind-app"),
    indMode: document.getElementById("ind-mode"),
    indFmt: document.getElementById("ind-fmt"),
    indSd: document.getElementById("ind-sd"),

    powerBtn: document.getElementById("powerToggle"),
    historyPanel: document.getElementById("historyPanel"),
    historyList: document.getElementById("historyList"),
    historyToggle: document.getElementById("historyToggle"),
    clearHistory: document.getElementById("clearHistory"),

    varsPanel: document.getElementById("varsPanel"),
    varsList: document.getElementById("varsList"),
    varsToggle: document.getElementById("varsToggle"),
    clearVars: document.getElementById("clearVars"),

    graphPanel: document.getElementById("graphPanel"),
    graphToggle: document.getElementById("graphToggle"),

    qrPanel: document.getElementById("qrPanel"),
    qrToggle: document.getElementById("qrToggle"),
    qrSvgWrap: document.getElementById("qrSvgWrap"),
    qrUrlText: document.getElementById("qrUrlText"),
    qrRefreshBtn: document.getElementById("qrRefreshBtn"),
    qrCopyBtn: document.getElementById("qrCopyBtn"),
    qrOpenHashBtn: document.getElementById("qrOpenHashBtn"),

    helpPanel: document.getElementById("helpPanel"),
    helpToggle: document.getElementById("helpToggle"),
  };

  function getStatOverlayData() {
    if (!state.stat.data.length) return null;
    const x = state.stat.data.slice();
    const y = state.stat.yData.length === x.length ? state.stat.yData.slice() : null;
    let reg = null;
    if (y && x.length >= 2 && global.AppStatistics) {
      try {
        const freqs = state.stat.useFreq && state.stat.freq.length === x.length ? state.stat.freq : null;
        reg = global.AppStatistics.fitRegression(state.stat.regType, x, y, freqs);
      } catch (_) {}
    }
    return { xs: x, ys: y, reg };
  }

  function onGraphResultToCalc(val) {
    if (typeof val === "number" && Number.isFinite(val)) {
      state.ans = val;
      state.lastResultValue = val;
      renderVarsPanel();
    }
  }

  const graphCtrl = global.UiGraph
    ? global.UiGraph.createGraphController(ctx, getStatOverlayData, onGraphResultToCalc)
    : null;

  let toastTimer = null;
  function showToast(msg) {
    if (!el.lcdToast) return;
    el.lcdToast.textContent = msg;
    el.lcdToast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.lcdToast.classList.remove("show"), 1300);
  }

  function ctx() {
    return {
      angleMode: state.angleMode,
      ans: state.ans,
      ansExact: state.ansExact,
      preAns: state.preAns,
      preAnsExact: state.preAnsExact,
      memory: state.memory,
      complexAns: state.complexAns,
      vars: state.vars,
      functions: state.functions,
      settings: settingsStore.get(),
    };
  }

  /* -------------------------------------------------------------------------
     Formatting & Preview Helpers
     ------------------------------------------------------------------------- */

  function formatPlainNumber(x) {
    return Core.formatNumber(x, settingsStore.get()).plain;
  }

  function formatDisplayValue(val, exact = null) {
    const s = settingsStore.get();
    switch (state.formatMode) {
      case "FRAC": {
        const ex = exact instanceof Core.ExactValue ? Core.formatExact(exact, { ...s, fractionMode: "MIXED" }) : null;
        if (ex) return ex.html;
        const r = Core.approxFraction(val);
        if (r && r.den !== 1n) {
          const fmt = Core.formatExact(Core.ExactValue.fromRational(r), { ...s, fractionMode: "MIXED" });
          if (fmt) return fmt.html;
        }
        return Core.formatNumber(val, s).html;
      }
      case "IMPR": {
        const ex = exact instanceof Core.ExactValue ? Core.formatExact(exact, { ...s, fractionMode: "IMPROPER" }) : null;
        if (ex) return ex.html;
        const r = Core.approxFraction(val);
        if (r && r.den !== 1n) {
          const fmt = Core.formatExact(Core.ExactValue.fromRational(r), { ...s, fractionMode: "IMPROPER" });
          if (fmt) return fmt.html;
        }
        return Core.formatNumber(val, s).html;
      }
      case "ENG":
        return Core.formatEngineering(val, s).html;
      case "DMS":
        return Core.escapeHtml(Core.formatDMS(val));
      default:
        return Core.formatNumber(val, s).html;
    }
  }

  function startFreshIfNeeded(isOperator) {
    if (!state.justEvaluated) return;
    if (isOperator && !state.hasError) {
      editor.clear(false);
      editor.insertToken("Ans", "Ans");
    } else {
      editor.clear(true);
    }
    syncExprSnapshot();
    state.subText = "";
    state.primeFactorsText = null;
    state.justEvaluated = false;
    state.hasError = false;
    state.errorPos = null;
  }

  function livePreview() {
    const src = editor.toEngineString();
    if (!src.trim()) return null;
    if (src.includes("Ran#") || src.includes("RanInt(")) return null;
    try {
      if (state.app === "CMPLX") return Core.evaluateComplex(src, ctx());
      return Core.evaluateReal(src, ctx());
    } catch (_) {
      return null;
    }
  }

  /* -------------------------------------------------------------------------
     Rendering (Main Screen, LCD Overlays, Companion Drawers)
     ------------------------------------------------------------------------- */

  function baseLabel(b) {
    return b === 16 ? "HEX" : b === 2 ? "BIN" : b === 8 ? "OCT" : "DEC";
  }

  function renderSettingsOverlay() {
    const s = settingsStore.get();
    const start = Math.max(0, Math.min(state.settingsIndex - 2, SETTINGS_MENU_SCHEMA.length - 5));
    const slice = SETTINGS_MENU_SCHEMA.slice(start, start + 5);

    const valLabel = (item) => {
      if (item.type === "action") return "Execute";
      const v = s[item.key];
      if (item.type === "bool") return v ? "On" : "Off";
      if (item.key === "autoPowerOffMinutes") return v === 0 ? "Off" : `${v} min`;
      return String(v);
    };

    el.lcdOverlay.innerHTML = `
      <div class="lcd-title"><span>SETTINGS (${state.settingsIndex + 1}/${SETTINGS_MENU_SCHEMA.length})</span><span class="lcd-hint">▲▼ • EXE change • AC back</span></div>
      <div class="lcd-list">
        ${slice.map((item, i) => {
          const realIdx = start + i;
          return `<div class="lcd-row ${realIdx === state.settingsIndex ? "selected" : ""}" data-set-idx="${realIdx}">
            <span>${Core.escapeHtml(item.label)}</span>
            <span class="lcd-meta">${Core.escapeHtml(valLabel(item))}</span>
          </div>`;
        }).join("")}
      </div>`;

    el.lcdOverlay.querySelectorAll("[data-set-idx]").forEach((row) => {
      row.addEventListener("click", () => {
        state.settingsIndex = Number(row.dataset.setIdx);
        activateSettingItem(state.settingsIndex);
      });
    });
  }

  function renderOverlay() {
    if (state.poweredOff) {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      el.lcdOverlay.innerHTML = `
        <div class="sleep-screen">
          <div class="sleep-title">POWER OFF (Memory Protected)</div>
          <div class="sleep-hint">Press AC, ⏻, or any key to wake</div>
        </div>`;
      return true;
    }

    if (state.overlay === "HOME") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title"><span>HOME — Select App</span><span class="lcd-hint">Arrows / 1–9,A–F / EXE</span></div>
        <div class="home-grid">
          ${HOME_APPS.map((a, idx) => `
            <button type="button" class="home-item ${idx === state.overlayIndex ? "selected" : ""}" data-home-app="${a.id}">
              <span class="home-icon">${a.icon}</span>
              <span class="home-label"><span class="home-num">${a.num}</span> ${a.title}</span>
            </button>
          `).join("")}
        </div>`;
      el.lcdOverlay.querySelectorAll("[data-home-app]").forEach((btn) => {
        btn.addEventListener("click", () => switchApp(btn.dataset.homeApp));
      });
      return true;
    }

    if (state.overlay === "CATALOG") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const items = buildCatalogItems(state.app, Core.PHYS_CONSTS, Core.UNIT_CONVERSIONS, state.catalogCat);
      if (state.overlayIndex >= items.length) state.overlayIndex = 0;
      const start = Math.max(0, Math.min(state.overlayIndex - 2, items.length - 5));
      const slice = items.slice(start, start + 5);
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title"><span>CATALOG [${state.catalogCat}] (${items.length ? state.overlayIndex + 1 : 0}/${items.length})</span><span class="lcd-hint">◀▶ tab • ▲▼ • EXE</span></div>
        <div class="eqn-tabs">
          ${CAT_TABS.map((t) => `<button type="button" class="eqn-tab ${state.catalogCat === t ? "active" : ""}" data-cat-tab="${t}">${t}</button>`).join("")}
        </div>
        <div class="lcd-list">
          ${slice.map((item, i) => {
            const realIdx = start + i;
            return `<div class="lcd-row ${realIdx === state.overlayIndex ? "selected" : ""}" data-cat-idx="${realIdx}">
              <span>${Core.escapeHtml(item.label)}</span>
              <span class="lcd-meta">${Core.escapeHtml(item.hint)}</span>
            </div>`;
          }).join("")}
        </div>`;
      el.lcdOverlay.querySelectorAll("[data-cat-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.catalogCat = btn.dataset.catTab;
          state.overlayIndex = 0;
          render();
        });
      });
      el.lcdOverlay.querySelectorAll("[data-cat-idx]").forEach((row) => {
        row.addEventListener("click", () => selectCatalogItem(Number(row.dataset.catIdx)));
      });
      return true;
    }

    if (state.overlay === "SOLVE") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const sv = state.solveState;
      const fields = [
        { label: "Eq", val: sv.expr },
        { label: "Var", val: sv.targetVar },
        { label: "Guess", val: sv.guess },
      ];
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title"><span>SOLVE</span><span class="lcd-hint">◀▶ field • EXE solve • AC</span></div>
        <div class="eqn-fields">
          ${fields.map((f, idx) => `
            <span class="eqn-field ${sv.activeField === idx ? "active" : ""}" data-solve-idx="${idx}">
              <strong>${f.label}:</strong>${Core.escapeHtml(f.val || "_")}
            </span>
          `).join("")}
        </div>
        <div class="eqn-solutions">
          ${sv.error ? `<div class="error">${Core.escapeHtml(sv.error)}</div>` : sv.result !== null ? `
            <div>${sv.targetVar} = ${Core.escapeHtml(formatPlainNumber(sv.result))}</div>
            <div class="lcd-hint">L−R = ${Core.escapeHtml(formatPlainNumber(sv.residual))}</div>
          ` : `<div class="lcd-hint">Enter equation (e.g. x^2-2=0) &amp; press EXE</div>`}
        </div>`;
      el.lcdOverlay.querySelectorAll("[data-solve-idx]").forEach((f) => {
        f.addEventListener("click", () => { sv.activeField = Number(f.dataset.solveIdx); render(); });
      });
      return true;
    }

    if (state.overlay === "FUNC") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const active = state.funcState.activeField;
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title"><span>FUNCTION MEMORY</span><span class="lcd-hint">▲▼ switch • EXE insert • AC</span></div>
        <div class="lcd-list">
          <div class="lcd-row ${active === 0 ? "selected" : ""}" data-fn-idx="0">
            <span><strong>f(x)=</strong>${Core.escapeHtml(state.functions.f || "_")}</span>
            <span class="lcd-meta">Insert f(</span>
          </div>
          <div class="lcd-row ${active === 1 ? "selected" : ""}" data-fn-idx="1">
            <span><strong>g(x)=</strong>${Core.escapeHtml(state.functions.g || "_")}</span>
            <span class="lcd-meta">Insert g(</span>
          </div>
        </div>
        <div class="lcd-hint">Type expression directly to edit active function; Table/Sheet can call f(x), g(x).</div>`;
      el.lcdOverlay.querySelectorAll("[data-fn-idx]").forEach((r) => {
        r.addEventListener("click", () => {
          state.funcState.activeField = Number(r.dataset.fnIdx);
          render();
        });
      });
      return true;
    }

    if (state.overlay === "VARS") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const names = ["A", "B", "C", "D", "E", "F", "x", "y", "M", "Ans", "PreAns"];
      if (state.overlayIndex >= names.length) state.overlayIndex = 0;
      const start = Math.max(0, Math.min(state.overlayIndex - 2, names.length - 5));
      const slice = names.slice(start, start + 5);
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title"><span>VARIABLES (${state.overlayIndex + 1}/${names.length})</span><span class="lcd-hint">▲▼ • EXE insert • AC</span></div>
        <div class="lcd-list">
          ${slice.map((nm, i) => {
            const realIdx = start + i;
            const val = nm === "M" ? state.memory : nm === "Ans" ? state.ans : nm === "PreAns" ? state.preAns : state.vars[nm];
            return `<div class="lcd-row ${realIdx === state.overlayIndex ? "selected" : ""}" data-v-idx="${realIdx}">
              <span><strong>${nm}</strong></span>
              <span class="lcd-meta">${Core.escapeHtml(formatPlainNumber(val))}</span>
            </div>`;
          }).join("")}
        </div>`;
      el.lcdOverlay.querySelectorAll("[data-v-idx]").forEach((row) => {
        row.addEventListener("click", () => {
          const nm = names[Number(row.dataset.vIdx)];
          state.overlay = null;
          startFreshIfNeeded(false);
          editor.insertToken(nm, nm);
          syncExprSnapshot();
          render();
        });
      });
      return true;
    }

    if (state.app === "RATIO") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const rt = state.ratio;
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title"><span>RATIO (a : b = c : d)</span><span class="lcd-hint">◀▶ field • x unknown • EXE</span></div>
        <div class="ratio-row">
          ${rt.fields.map((v, idx) => `
            ${idx === 1 || idx === 3 ? '<span class="ratio-sep">:</span>' : idx === 2 ? '<span class="ratio-sep">=</span>' : ""}
            <span class="eqn-field ${rt.activeField === idx ? "active" : ""}" data-ratio-idx="${idx}">${Core.escapeHtml(v || "_")}</span>
          `).join("")}
        </div>
        <div class="eqn-solutions">
          ${rt.error ? `<div class="error">${Core.escapeHtml(rt.error)}</div>` : `<div>${Core.escapeHtml(rt.resultText)}</div>`}
        </div>`;
      el.lcdOverlay.querySelectorAll("[data-ratio-idx]").forEach((f) => {
        f.addEventListener("click", () => { rt.activeField = Number(f.dataset.ratioIdx); render(); });
      });
      return true;
    }

    if (state.app === "SETTINGS") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      renderSettingsOverlay();
      return true;
    }

    if (state.app === "BASE-N") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const all = Core.formatAllBases(state.baseN.value);
      const bases = [
        { b: 10, label: "DEC", text: all.DEC },
        { b: 16, label: "HEX", text: all.HEX },
        { b: 2, label: "BIN", text: all.BIN },
        { b: 8, label: "OCT", text: all.OCT },
      ];
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title"><span>BASE-N (${baseLabel(state.baseN.base)})</span><span class="lcd-hint">${Core.escapeHtml(state.baseN.error || state.baseN.expr)}</span></div>
        <div class="basen-grid">
          ${bases.map((item) => `
            <span class="basen-tag ${state.baseN.base === item.b ? "active" : ""}" data-set-base="${item.b}">${item.label}</span>
            <span class="basen-val">${Core.escapeHtml(item.text)}</span>
          `).join("")}
        </div>`;
      el.lcdOverlay.querySelectorAll("[data-set-base]").forEach((tag) => {
        tag.addEventListener("click", () => {
          state.baseN.base = Number(tag.dataset.setBase);
          state.baseN.expr = Core.formatInt32(state.baseN.value, state.baseN.base);
          state.baseN.error = "";
          render();
        });
      });
      return true;
    }

    if (state.app === "EQN") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const tabs = [
        ["quad", "deg2"],
        ["cubic", "deg3"],
        ["quartic", "deg4"],
        ["lin2", "2×2"],
        ["lin3", "3×3"],
        ["lin4", "4×4"],
        ["solver", "Solver"],
      ];
      if (state.eqn.type === "solver") {
        const sv = state.solveState;
        const fields = [
          { label: "Eq", val: sv.expr },
          { label: "Var", val: sv.targetVar },
          { label: "Guess", val: sv.guess },
        ];
        el.lcdOverlay.innerHTML = `
          <div class="lcd-title"><span>EQUATION / SOLVER</span><span class="lcd-hint">◀▶ field • EXE solve</span></div>
          <div class="eqn-tabs">
            ${tabs.map(([t, lbl]) => `<button type="button" class="eqn-tab ${state.eqn.type === t ? "active" : ""}" data-eqn-type="${t}">${lbl}</button>`).join("")}
            <button type="button" class="eqn-tab" data-eqn-graph="1">→Graph</button>
          </div>
          <div class="eqn-fields">
            ${fields.map((f, idx) => `<span class="eqn-field ${sv.activeField === idx ? "active" : ""}" data-solve-idx="${idx}"><strong>${f.label}:</strong>${Core.escapeHtml(f.val || "_")}</span>`).join("")}
          </div>
          <div class="eqn-solutions">
            ${sv.error ? `<div class="error">${Core.escapeHtml(sv.error)}</div>` : sv.result !== null ? `<div>${sv.targetVar} = ${Core.escapeHtml(formatPlainNumber(sv.result))}</div><div class="lcd-hint">L−R = ${Core.escapeHtml(formatPlainNumber(sv.residual))}</div>` : `<div class="lcd-hint">Enter equation &amp; press EXE</div>`}
          </div>`;
        el.lcdOverlay.querySelectorAll("[data-eqn-type]").forEach((b) => {
          b.addEventListener("click", () => setEqnType(b.dataset.eqnType));
        });
        el.lcdOverlay.querySelectorAll("[data-solve-idx]").forEach((f) => {
          f.addEventListener("click", () => { sv.activeField = Number(f.dataset.solveIdx); render(); });
        });
        const gBtn = el.lcdOverlay.querySelector("[data-eqn-graph]");
        if (gBtn) gBtn.addEventListener("click", () => sendEqnToGraph());
        return true;
      }
      const names = eqnFieldNames(state.eqn.type);
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title"><span>EQUATION SOLVER</span><span class="lcd-hint">◀▶ field • EXE solve</span></div>
        <div class="eqn-tabs">
          ${tabs.map(([t, lbl]) => `<button type="button" class="eqn-tab ${state.eqn.type === t ? "active" : ""}" data-eqn-type="${t}">${lbl}</button>`).join("")}
          <button type="button" class="eqn-tab" data-eqn-graph="1">→Graph</button>
        </div>
        <div class="eqn-fields">
          ${names.map((nm, idx) => `
            <span class="eqn-field ${idx === state.eqn.activeField ? "active" : ""}" data-eqn-idx="${idx}">
              <strong>${nm}=</strong>${Core.escapeHtml(state.eqn.fields[idx] || "0")}
            </span>
          `).join("")}
        </div>
        <div class="eqn-solutions">
          ${state.eqn.solutions.length ? state.eqn.solutions.map((s) => `<div>${Core.escapeHtml(s)}</div>`).join("") : `<div class="lcd-hint">Enter coefficients &amp; press EXE</div>`}
        </div>`;
      el.lcdOverlay.querySelectorAll("[data-eqn-type]").forEach((b) => {
        b.addEventListener("click", () => setEqnType(b.dataset.eqnType));
      });
      el.lcdOverlay.querySelectorAll("[data-eqn-idx]").forEach((f) => {
        f.addEventListener("click", () => { state.eqn.activeField = Number(f.dataset.eqnIdx); render(); });
      });
      const gBtn = el.lcdOverlay.querySelector("[data-eqn-graph]");
      if (gBtn) gBtn.addEventListener("click", () => sendEqnToGraph());
      return true;
    }

    if (state.app === "TABLE") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const t = state.table;
      const fields = [
        { label: "f(x)", val: t.fExpr },
        { label: "g(x)", val: t.gExpr || "—" },
        { label: "Start", val: t.start },
        { label: "End", val: t.end },
        { label: "Step", val: t.step },
      ];
      const slice = t.rows.slice(t.scroll, t.scroll + 4);
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title">
          <span>TABLE</span>
          <span class="eqn-tabs">
            <button type="button" class="eqn-tab" data-tbl-link="1">f/g mem</button>
            <button type="button" class="eqn-tab" data-tbl-export="1">Export CSV</button>
            <button type="button" class="eqn-tab" data-tbl-graph="1">→Graph</button>
          </span>
        </div>
        <div class="eqn-fields">
          ${fields.map((f, idx) => `
            <span class="eqn-field ${t.activeField === idx ? "active" : ""}" data-tbl-idx="${idx}">
              <strong>${f.label}:</strong>${Core.escapeHtml(f.val)}
            </span>
          `).join("")}
        </div>
        <table class="lcd-table">
          <thead><tr><th>x</th><th>f(x)</th>${t.gExpr ? "<th>g(x)</th>" : ""}</tr></thead>
          <tbody>
            ${slice.map((r) => `<tr><td>${Core.escapeHtml(r.x)}</td><td>${Core.escapeHtml(r.fx)}</td>${t.gExpr ? `<td>${Core.escapeHtml(r.gx)}</td>` : ""}</tr>`).join("")}
          </tbody>
        </table>`;
      el.lcdOverlay.querySelectorAll("[data-tbl-idx]").forEach((f) => {
        f.addEventListener("click", () => { state.table.activeField = Number(f.dataset.tblIdx); render(); });
      });
      const linkBtn = el.lcdOverlay.querySelector("[data-tbl-link]");
      if (linkBtn) {
        linkBtn.addEventListener("click", () => {
          t.fExpr = state.functions.f || "x^2";
          t.gExpr = state.functions.g || "";
          buildTable();
        });
      }
      const expBtn = el.lcdOverlay.querySelector("[data-tbl-export]");
      if (expBtn) {
        expBtn.addEventListener("click", () => exportTableUI());
      }
      const tblGBtn = el.lcdOverlay.querySelector("[data-tbl-graph]");
      if (tblGBtn && graphCtrl) {
        tblGBtn.addEventListener("click", () => {
          graphCtrl.sendFunctions([t.fExpr, t.gExpr].filter(Boolean), true);
        });
      }
      return true;
    }

    if (state.app === "STAT") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const stState = state.stat;
      const freqs = stState.useFreq && stState.freq.length === stState.data.length ? stState.freq : null;
      const tabs = [["1VAR", "1-Var"], ["2VAR", "2-Var"], ["REG", "Reg"], ["DIST", "Dist"], ["PLOT", "Plot"]];
      const headerHtml = `
        <div class="lcd-title">
          <span>STAT (${stState.mode}, n=${stState.data.length})</span>
          <span class="eqn-tabs">
            ${tabs.map(([m, l]) => `<button type="button" class="eqn-tab ${stState.mode === m ? "active" : ""}" data-stat-mode="${m}">${l}</button>`).join("")}
            <button type="button" class="eqn-tab ${stState.useFreq ? "active" : ""}" data-stat-freq="1">Freq:${stState.useFreq ? "On" : "Off"}</button>
            <button type="button" class="eqn-tab" data-stat-graph="1">→Graph</button>
          </span>
        </div>`;

      let bodyHtml = "";
      if (stState.mode === "1VAR") {
        const st = global.AppStatistics.stats1Var(stState.data, freqs);
        const colName = stState.activeCol === 2 && stState.useFreq ? "Freq" : "x";
        bodyHtml = `
          <div class="lcd-hint">Add ${colName}: [${Core.escapeHtml(stState.input || "_")}] + EXE (◀▶ col)</div>
          ${st ? `<div class="stat-summary">
            <span>n=${st.n}</span>
            <span>x̄=${Core.escapeHtml(formatPlainNumber(st.mean))}</span>
            <span>Σx=${Core.escapeHtml(formatPlainNumber(st.sum))}</span>
            <span>σx=${Core.escapeHtml(formatPlainNumber(st.sigma))}</span>
            <span>sx=${Core.escapeHtml(formatPlainNumber(st.s))}</span>
            <span>Q1/Med/Q3=${Core.escapeHtml(formatPlainNumber(st.q1))}/${Core.escapeHtml(formatPlainNumber(st.med))}/${Core.escapeHtml(formatPlainNumber(st.q3))}</span>
          </div>` : `<div class="lcd-hint">Type a number &amp; press EXE to add data. DEL removes last.</div>`}`;
      } else if (stState.mode === "2VAR") {
        const st2 = global.AppStatistics.stats2Var(stState.data, stState.yData, freqs);
        const colName = stState.activeCol === 1 ? "y" : stState.activeCol === 2 ? "Freq" : "x";
        bodyHtml = `
          <div class="lcd-hint">Add ${colName}: [${Core.escapeHtml(stState.input || "_")}] + EXE (x=${stState.data.length}, y=${stState.yData.length})</div>
          ${st2 ? `<div class="stat-summary">
            <span>x̄=${Core.escapeHtml(formatPlainNumber(st2.meanX))}</span>
            <span>ȳ=${Core.escapeHtml(formatPlainNumber(st2.meanY))}</span>
            <span>Σxy=${Core.escapeHtml(formatPlainNumber(st2.sumXY))}</span>
            <span>σx/σy=${Core.escapeHtml(formatPlainNumber(st2.sigmaX))}/${Core.escapeHtml(formatPlainNumber(st2.sigmaY))}</span>
          </div>` : `<div class="lcd-hint">Enter paired x and y values using ◀▶ columns.</div>`}`;
      } else if (stState.mode === "REG") {
        const regTypes = ["linear", "quadratic", "cubic", "logarithmic", "exponential", "power", "inverse"];
        let regInfo = "";
        try {
          const reg = global.AppStatistics.fitRegression(stState.regType, stState.data, stState.yData, freqs);
          const xPred = Core.evaluateReal(stState.predictXInput || "0", ctx()).value;
          const yHat = reg.predictY(xPred);
          regInfo = `
            <div class="stat-summary">
              <span>a=${Core.escapeHtml(formatPlainNumber(reg.a))}</span>
              <span>b=${Core.escapeHtml(formatPlainNumber(reg.b))}</span>
              ${reg.c !== undefined ? `<span>c=${Core.escapeHtml(formatPlainNumber(reg.c))}</span>` : ""}
              ${reg.d !== undefined ? `<span>d=${Core.escapeHtml(formatPlainNumber(reg.d))}</span>` : ""}
              <span>r=${Core.escapeHtml(formatPlainNumber(reg.r))}</span>
              <span>R²=${Core.escapeHtml(formatPlainNumber(reg.r2))}</span>
              <span>ŷ(${Core.escapeHtml(stState.predictXInput || "0")})=${Core.escapeHtml(formatPlainNumber(yHat))}</span>
            </div>`;
        } catch (e) {
          regInfo = `<div class="error">${Core.escapeHtml(e.message || "Need 2-var data")}</div>`;
        }
        bodyHtml = `
          <div class="eqn-tabs">
            ${regTypes.map((rt) => `<button type="button" class="eqn-tab ${stState.regType === rt ? "active" : ""}" data-reg-type="${rt}">${rt.slice(0, 4)}</button>`).join("")}
          </div>
          ${regInfo}`;
      } else if (stState.mode === "DIST") {
        const distMeta = {
          normPD: { lbl: "N-PD", params: ["x", "μ", "σ"] },
          normCD: { lbl: "N-CD", params: ["Lo", "Hi", "μ", "σ"] },
          invNorm: { lbl: "InvN", params: ["Area", "μ", "σ"] },
          binomPD: { lbl: "BinPD", params: ["k", "n", "p"] },
          binomCD: { lbl: "BinCD", params: ["k", "n", "p"] },
          poisPD: { lbl: "PoisPD", params: ["k", "λ"] },
          poisCD: { lbl: "PoisCD", params: ["k", "λ"] },
          tCD: { lbl: "t-CD", params: ["t", "df"] },
          chi2CD: { lbl: "χ²-CD", params: ["x", "df"] },
        };
        const meta = distMeta[stState.distType] || distMeta.normCD;
        let distOut = "";
        try {
          const vals = meta.params.map((_, i) => Core.evaluateReal(stState.distParams[i] || "0", ctx()).value);
          const D = global.AppStatistics;
          let ans;
          if (stState.distType === "normPD") ans = D.normalPdf(vals[0], vals[1], vals[2]);
          else if (stState.distType === "normCD") ans = D.normalCdf(vals[0], vals[1], vals[2], vals[3]);
          else if (stState.distType === "invNorm") ans = D.invNormal(vals[0], vals[1], vals[2]);
          else if (stState.distType === "binomPD") ans = D.binomialPd(vals[0], vals[1], vals[2]);
          else if (stState.distType === "binomCD") ans = D.binomialCd(vals[0], vals[1], vals[2]);
          else if (stState.distType === "poisPD") ans = D.poissonPd(vals[0], vals[1]);
          else if (stState.distType === "poisCD") ans = D.poissonCd(vals[0], vals[1]);
          else if (stState.distType === "tCD") ans = D.studentTCdf(vals[0], vals[1]);
          else ans = D.chiSquareCdf(vals[0], vals[1]);
          distOut = `<div class="eqn-solutions">p = ${Core.escapeHtml(formatPlainNumber(ans))}</div>`;
        } catch (e) {
          distOut = `<div class="error">${Core.escapeHtml(e.message || "Math ERROR")}</div>`;
        }
        bodyHtml = `
          <div class="eqn-tabs">
            ${Object.entries(distMeta).map(([k, v]) => `<button type="button" class="eqn-tab ${stState.distType === k ? "active" : ""}" data-dist-type="${k}">${v.lbl}</button>`).join("")}
          </div>
          <div class="eqn-fields">
            ${meta.params.map((nm, idx) => `<span class="eqn-field ${stState.distActiveParam === idx ? "active" : ""}" data-dist-p="${idx}"><strong>${nm}=</strong>${Core.escapeHtml(stState.distParams[idx] || "0")}</span>`).join("")}
          </div>
          ${distOut}`;
      } else if (stState.mode === "PLOT") {
        let reg = null;
        if (stState.plotKind === "scatter" && stState.data.length >= 2 && stState.yData.length === stState.data.length) {
          try { reg = global.AppStatistics.fitRegression(stState.regType, stState.data, stState.yData, freqs); } catch (_) {}
        }
        const svg = global.AppStatistics.renderStatPlotSvg(stState.plotKind, stState.data, stState.yData, reg);
        bodyHtml = `
          <div class="eqn-tabs">
            ${[["histogram", "Hist"], ["scatter", "Scatter"], ["boxplot", "Box"]].map(([k, l]) => `<button type="button" class="eqn-tab ${stState.plotKind === k ? "active" : ""}" data-plot-kind="${k}">${l}</button>`).join("")}
          </div>
          <div class="stat-plot-wrap">${svg}</div>`;
      }

      el.lcdOverlay.innerHTML = headerHtml + bodyHtml;
      el.lcdOverlay.querySelectorAll("[data-stat-mode]").forEach((b) => {
        b.addEventListener("click", () => { stState.mode = b.dataset.statMode; render(); });
      });
      el.lcdOverlay.querySelectorAll("[data-stat-freq]").forEach((b) => {
        b.addEventListener("click", () => { stState.useFreq = !stState.useFreq; render(); });
      });
      el.lcdOverlay.querySelectorAll("[data-reg-type]").forEach((b) => {
        b.addEventListener("click", () => { stState.regType = b.dataset.regType; render(); });
      });
      el.lcdOverlay.querySelectorAll("[data-dist-type]").forEach((b) => {
        b.addEventListener("click", () => { stState.distType = b.dataset.distType; stState.distActiveParam = 0; render(); });
      });
      el.lcdOverlay.querySelectorAll("[data-dist-p]").forEach((b) => {
        b.addEventListener("click", () => { stState.distActiveParam = Number(b.dataset.distP); render(); });
      });
      el.lcdOverlay.querySelectorAll("[data-plot-kind]").forEach((b) => {
        b.addEventListener("click", () => { stState.plotKind = b.dataset.plotKind; render(); });
      });
      const stGBtn = el.lcdOverlay.querySelector("[data-stat-graph]");
      if (stGBtn && graphCtrl) {
        stGBtn.addEventListener("click", () => {
          graphCtrl.graphState.showStatOverlay = true;
          if (el.graphPanel) el.graphPanel.classList.add("open");
          if (el.graphToggle) el.graphToggle.classList.add("active");
          graphCtrl.renderNow();
        });
      }
      return true;
    }

    if (state.app === "MATRIX") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const ms = state.matrix;
      const renderMatGrid = (m, interactive = false) => `
        <div class="mat-grid" style="grid-template-columns:repeat(${m.cols}, auto)">
          ${m.data.map((row, r) => row.map((v, c) => {
            const act = interactive && ms.editRow === r && ms.editCol === c;
            const txt = act && ms.editInput !== "" ? ms.editInput : formatPlainNumber(v);
            return `<span class="mat-cell ${act ? "active" : ""}" ${interactive ? `data-mc="${r},${c}"` : ""}>${Core.escapeHtml(txt)}</span>`;
          }).join("")).join("")}
        </div>`;
      if (ms.view === "EDIT") {
        const m = ms.mats[ms.editName];
        el.lcdOverlay.innerHTML = `
          <div class="lcd-title"><span>MATRIX EDIT: ${ms.editName} (${m.rows}×${m.cols})</span><span class="lcd-hint">Arrows • EXE set</span></div>
          <div class="eqn-tabs">
            ${["MatA", "MatB", "MatC", "MatD"].map((nm) => `<button type="button" class="eqn-tab ${ms.editName === nm ? "active" : ""}" data-mat-pick="${nm}">${nm}</button>`).join("")}
            <button type="button" class="eqn-tab" data-mat-view="CALC">Calc</button>
          </div>
          ${renderMatGrid(m, true)}`;
      } else {
        let resHtml = `<div class="lcd-hint">Enter expr (e.g. MatA×MatB, Det(MatA)) &amp; EXE</div>`;
        if (ms.error) resHtml = `<div class="error">${Core.escapeHtml(ms.error)}</div>`;
        else if (ms.result !== null) {
          resHtml = global.AppMatrix.isMatrix(ms.result)
            ? renderMatGrid(ms.result, false)
            : `<div class="eqn-solutions">= ${Core.escapeHtml(formatPlainNumber(ms.result))}</div>`;
        }
        el.lcdOverlay.innerHTML = `
          <div class="lcd-title"><span>MATRIX CALC</span><span class="lcd-hint">CATLG funcs • EXE</span></div>
          <div class="eqn-tabs">
            <button type="button" class="eqn-tab active" data-mat-view="CALC">Calc</button>
            <button type="button" class="eqn-tab" data-mat-view="EDIT">Edit</button>
          </div>
          <div class="eqn-field active" style="width:100%">${Core.escapeHtml(ms.expr || "_")}</div>
          ${resHtml}`;
      }
      el.lcdOverlay.querySelectorAll("[data-mat-view]").forEach((b) => {
        b.addEventListener("click", () => { ms.view = b.dataset.matView; render(); });
      });
      el.lcdOverlay.querySelectorAll("[data-mat-pick]").forEach((b) => {
        b.addEventListener("click", () => { ms.editName = b.dataset.matPick; ms.editRow = 0; ms.editCol = 0; ms.editInput = ""; render(); });
      });
      el.lcdOverlay.querySelectorAll("[data-mc]").forEach((cell) => {
        cell.addEventListener("click", () => {
          const [r, c] = cell.dataset.mc.split(",").map(Number);
          ms.editRow = r; ms.editCol = c; ms.editInput = ""; render();
        });
      });
      return true;
    }

    if (state.app === "VECTOR") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const vs = state.vector;
      if (vs.view === "EDIT") {
        const v = vs.vcts[vs.editName];
        el.lcdOverlay.innerHTML = `
          <div class="lcd-title"><span>VECTOR EDIT: ${vs.editName} (${v.dim}D)</span><span class="lcd-hint">◀▶ • EXE set</span></div>
          <div class="eqn-tabs">
            ${["VctA", "VctB", "VctC", "VctD"].map((nm) => `<button type="button" class="eqn-tab ${vs.editName === nm ? "active" : ""}" data-vct-pick="${nm}">${nm}</button>`).join("")}
            <button type="button" class="eqn-tab" data-vct-view="CALC">Calc</button>
          </div>
          <div class="eqn-fields">
            ${v.data.map((val, idx) => {
              const txt = vs.editIdx === idx && vs.editInput !== "" ? vs.editInput : formatPlainNumber(val);
              return `<span class="eqn-field ${vs.editIdx === idx ? "active" : ""}" data-vc="${idx}"><strong>${["x", "y", "z"][idx]}=</strong>${Core.escapeHtml(txt)}</span>`;
            }).join("")}
          </div>`;
      } else {
        let resHtml = `<div class="lcd-hint">Enter expr (Dot, Cross, Angle, UnitV) &amp; EXE</div>`;
        if (vs.error) resHtml = `<div class="error">${Core.escapeHtml(vs.error)}</div>`;
        else if (vs.result !== null) {
          resHtml = global.AppVector.isVector(vs.result)
            ? `<div class="eqn-solutions">[${vs.result.data.map((n) => Core.escapeHtml(formatPlainNumber(n))).join(", ")}]</div>`
            : `<div class="eqn-solutions">= ${Core.escapeHtml(formatPlainNumber(vs.result))}</div>`;
        }
        el.lcdOverlay.innerHTML = `
          <div class="lcd-title"><span>VECTOR CALC</span><span class="lcd-hint">CATLG funcs • EXE</span></div>
          <div class="eqn-tabs">
            <button type="button" class="eqn-tab active" data-vct-view="CALC">Calc</button>
            <button type="button" class="eqn-tab" data-vct-view="EDIT">Edit</button>
          </div>
          <div class="eqn-field active" style="width:100%">${Core.escapeHtml(vs.expr || "_")}</div>
          ${resHtml}`;
      }
      el.lcdOverlay.querySelectorAll("[data-vct-view]").forEach((b) => {
        b.addEventListener("click", () => { vs.view = b.dataset.vctView; render(); });
      });
      el.lcdOverlay.querySelectorAll("[data-vct-pick]").forEach((b) => {
        b.addEventListener("click", () => { vs.editName = b.dataset.vctPick; vs.editIdx = 0; vs.editInput = ""; render(); });
      });
      el.lcdOverlay.querySelectorAll("[data-vc]").forEach((cell) => {
        cell.addEventListener("click", () => { vs.editIdx = Number(cell.dataset.vc); vs.editInput = ""; render(); });
      });
      return true;
    }

    if (state.app === "INEQ") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const iq = state.ineq;
      const deg = iq.degree;
      const labels = deg === 2 ? ["a", "b", "c"] : deg === 3 ? ["a", "b", "c", "d"] : ["a", "b", "c", "d", "e"];
      const opDisp = iq.op === ">=" ? "≥" : iq.op === "<=" ? "≤" : iq.op;
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title"><span>INEQUALITY (deg ${deg}, P(x) ${opDisp} 0)</span><span class="lcd-hint">◀▶ • EXE solve</span></div>
        <div class="eqn-tabs">
          ${[2, 3, 4].map((d) => `<button type="button" class="eqn-tab ${iq.degree === d ? "active" : ""}" data-iq-deg="${d}">deg ${d}</button>`).join("")}
          ${[[">", ">"], ["<", "<"], [">=", "≥"], ["<=", "≤"]].map(([o, sym]) => `<button type="button" class="eqn-tab ${iq.op === o ? "active" : ""}" data-iq-op="${o}">${sym}0</button>`).join("")}
        </div>
        <div class="eqn-fields">
          ${labels.map((nm, idx) => `<span class="eqn-field ${iq.activeField === idx ? "active" : ""}" data-iq-idx="${idx}"><strong>${nm}=</strong>${Core.escapeHtml(iq.fields[idx] || "0")}</span>`).join("")}
        </div>
        <div class="eqn-solutions">
          ${iq.error ? `<div class="error">${Core.escapeHtml(iq.error)}</div>` : `<div>${Core.escapeHtml(iq.resultText)}</div>`}
        </div>`;
      el.lcdOverlay.querySelectorAll("[data-iq-deg]").forEach((b) => {
        b.addEventListener("click", () => {
          iq.degree = Number(b.dataset.iqDeg);
          iq.fields = iq.degree === 2 ? ["1", "-3", "2"] : iq.degree === 3 ? ["1", "-6", "11", "-6"] : ["1", "0", "-5", "0", "4"];
          iq.activeField = 0;
          solveIneqUI();
        });
      });
      el.lcdOverlay.querySelectorAll("[data-iq-op]").forEach((b) => {
        b.addEventListener("click", () => { iq.op = b.dataset.iqOp; solveIneqUI(); });
      });
      el.lcdOverlay.querySelectorAll("[data-iq-idx]").forEach((f) => {
        f.addEventListener("click", () => { iq.activeField = Number(f.dataset.iqIdx); render(); });
      });
      return true;
    }

    if (state.app === "SHEET") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const sh = state.sheet;
      const S = global.AppSpreadsheet;
      const curKey = S.cellKey(sh.activeCol, sh.activeRow);
      const curRaw = sh.input !== "" ? sh.input : (sh.cells[curKey] || "");
      const used = S.countNonEmpty(sh.cells);
      const startRow = Math.max(0, Math.min(sh.activeRow - 1, S.NUM_ROWS - 4));
      const rowIndices = [startRow, startRow + 1, startRow + 2, startRow + 3].filter((r) => r < S.NUM_ROWS);
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title">
          <span>SHEET ${curKey}=${Core.escapeHtml(curRaw || "_")} (${used}/170)</span>
          <span class="eqn-tabs">
            <button type="button" class="eqn-tab" data-sh-act="copy">Copy</button>
            <button type="button" class="eqn-tab" data-sh-act="paste">Paste</button>
            <button type="button" class="eqn-tab" data-sh-act="filld">Fill↓</button>
            <button type="button" class="eqn-tab" data-sh-act="fillr">Fill→</button>
          </span>
        </div>
        ${sh.error ? `<div class="error">${Core.escapeHtml(sh.error)}</div>` : ""}
        <table class="sheet-table">
          <thead><tr><th></th>${S.COLS.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
          <tbody>
            ${rowIndices.map((r) => `<tr><th>${r + 1}</th>${S.COLS.map((_, c) => {
              const k = S.cellKey(c, r);
              const isAct = c === sh.activeCol && r === sh.activeRow;
              const val = k in sh.values ? (typeof sh.values[k] === "number" ? formatPlainNumber(sh.values[k]) : String(sh.values[k])) : "";
              return `<td class="${isAct ? "active" : ""}" data-sh-cell="${c},${r}">${Core.escapeHtml(val)}</td>`;
            }).join("")}</tr>`).join("")}
          </tbody>
        </table>`;
      el.lcdOverlay.querySelectorAll("[data-sh-cell]").forEach((td) => {
        td.addEventListener("click", () => {
          const [c, r] = td.dataset.shCell.split(",").map(Number);
          sh.activeCol = c; sh.activeRow = r; sh.input = ""; render();
        });
      });
      el.lcdOverlay.querySelectorAll("[data-sh-act]").forEach((b) => {
        b.addEventListener("click", () => {
          const act = b.dataset.shAct;
          try {
            if (act === "copy") { S.copyCell(sh); showToast("Cell Copied"); }
            else if (act === "paste") { S.pasteCell(sh, ctx()); savePersistentState(); }
            else if (act === "filld") { S.fillDown(sh, sh.activeCol, sh.activeRow, 4, ctx()); savePersistentState(); }
            else if (act === "fillr") { S.fillRight(sh, sh.activeCol, sh.activeRow, 4, ctx()); savePersistentState(); }
          } catch (e) { sh.error = e.message || "Error"; }
          render();
        });
      });
      return true;
    }

    if (state.app === "MATHBOX") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const mb = state.mathbox;
      const M = global.AppMathBox;
      const res = mb.result;
      const tableRows = res.rows.slice(0, 4);
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title">
          <span>MATH BOX (${mb.mode === "dice" ? `${mb.count}×Dice` : `${mb.count}×Coin`}, N=${mb.trials || 1})</span>
          <span class="eqn-tabs">
            <button type="button" class="eqn-tab ${mb.mode === "dice" ? "active" : ""}" data-mb-mode="dice">Dice</button>
            <button type="button" class="eqn-tab ${mb.mode === "coin" ? "active" : ""}" data-mb-mode="coin">Coin</button>
            <button type="button" class="eqn-tab" data-mb-view="1">${mb.view === "CHART" ? "Table" : "Chart"}</button>
            <button type="button" class="eqn-tab" data-mb-run="1">Roll</button>
          </span>
        </div>
        ${mb.view === "CHART"
          ? `<div class="mathbox-plot-wrap">${M.renderBarChartSvg(res)}</div>`
          : `<table class="lcd-table">
              <thead><tr><th>Outcome</th><th>Freq</th><th>Prob</th></tr></thead>
              <tbody>
                ${tableRows.map((r) => `<tr><td>${Core.escapeHtml(r.label)}</td><td>${r.count}</td><td>${(r.prob * 100).toFixed(1)}%</td></tr>`).join("")}
              </tbody>
            </table>`}`;
      el.lcdOverlay.querySelectorAll("[data-mb-mode]").forEach((b) => {
        b.addEventListener("click", () => {
          mb.mode = b.dataset.mbMode;
          const n = Math.max(1, parseInt(mb.trials || "60", 10) || 60);
          mb.result = mb.mode === "dice" ? M.simulateDice(n, mb.count) : M.simulateCoin(n, mb.count);
          render();
        });
      });
      el.lcdOverlay.querySelector("[data-mb-view]").addEventListener("click", () => {
        mb.view = mb.view === "CHART" ? "TABLE" : "CHART";
        render();
      });
      el.lcdOverlay.querySelector("[data-mb-run]").addEventListener("click", () => {
        const n = Math.max(1, parseInt(mb.trials || "60", 10) || 60);
        mb.result = mb.mode === "dice" ? M.simulateDice(n, mb.count) : M.simulateCoin(n, mb.count);
        render();
      });
      return true;
    }

    if (state.app === "GRAPH") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const plots = graphCtrl ? graphCtrl.graphState.plots : [];
      const summary = graphCtrl ? graphCtrl.graphState.analysis.summary : "";
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title">
          <span>GRAPH (${plots.length} plots)</span>
          <span class="eqn-tabs">
            <button type="button" class="eqn-tab" data-gr-act="open">Plotter</button>
            <button type="button" class="eqn-tab" data-gr-act="fg">Use f/g</button>
            <button type="button" class="eqn-tab" data-gr-act="roots">Roots</button>
            <button type="button" class="eqn-tab" data-gr-act="extrema">Extrema</button>
            <button type="button" class="eqn-tab" data-gr-act="autofit">Auto Y</button>
          </span>
        </div>
        <div class="lcd-list">
          ${plots.map((p) => `<div class="lcd-row"><span>${Core.escapeHtml(p.type)}: ${Core.escapeHtml(p.expr)}</span><span class="lcd-meta">${p.visible ? "ON" : "OFF"}</span></div>`).join("")}
        </div>
        <div class="lcd-hint">${Core.escapeHtml(summary || "Use Graph Plotter drawer to edit curves, pan, zoom, and analyze.")}</div>`;
      el.lcdOverlay.querySelectorAll("[data-gr-act]").forEach((b) => {
        b.addEventListener("click", () => {
          if (!graphCtrl) return;
          const act = b.dataset.grAct;
          if (act === "open") {
            if (el.graphPanel) el.graphPanel.classList.add("open");
            if (el.graphToggle) el.graphToggle.classList.add("active");
            graphCtrl.renderNow();
          } else if (act === "fg") {
            graphCtrl.sendFunctions([state.functions.f, state.functions.g].filter(Boolean), true);
          } else if (act === "roots") graphCtrl.runAnalysis("roots");
          else if (act === "extrema") graphCtrl.runAnalysis("extrema");
          else if (act === "autofit") graphCtrl.autoFit();
          render();
        });
      });
      return true;
    }

    if (state.app === "AUTH") {
      el.lcdOverlay.hidden = false;
      el.screenMain.style.display = "none";
      const qrUrl = global.UiQRCode
        ? global.UiQRCode.encodeStateUrl({ sim: "fw991cw-verify", app: state.app, v: "1.0.0" }, getBaseOrigin())
        : "https://fw991cw.local/#verify";
      const qrSvg = global.UiQRCode ? global.UiQRCode.renderQRSvg(qrUrl, 76) : "";
      el.lcdOverlay.innerHTML = `
        <div class="lcd-title">
          <span>VERIFY SIM (Simulator)</span>
          <span class="eqn-tabs"><button type="button" class="eqn-tab" data-auth-qr="1">QR Share</button></span>
        </div>
        <div class="auth-sim-card">
          <div class="auth-sim-meta">
            <div><strong>fw991cw Educational Simulator</strong></div>
            <div>Not a CASIO Genuine Check</div>
            <div>Engine: BigInt + 28d Dec [OK]</div>
            <div>Self-Check: Modules Active</div>
          </div>
          <div class="auth-sim-qr">${qrSvg}</div>
        </div>
        <div class="lcd-hint">Press AC or HOME to return. Scan-style share is under ⌗ QR.</div>`;
      const qBtn = el.lcdOverlay.querySelector("[data-auth-qr]");
      if (qBtn) qBtn.addEventListener("click", () => handleAction("qrtoggle"));
      return true;
    }

    el.lcdOverlay.hidden = true;
    el.screenMain.style.display = "flex";
    return false;
  }

  function render() {
    const s = settingsStore.get();
    el.indShift.classList.toggle("active", state.shiftActive);
    el.indAlpha.classList.toggle("active", state.alphaActive);
    el.indHyp.classList.toggle("active", state.hypActive);
    el.indSto.classList.toggle("active", state.stoPending);
    el.indM.classList.toggle("active", state.memory !== 0);
    el.indApp.textContent = state.app;
    el.indMode.textContent = state.angleMode;
    if (el.indFmt) {
      el.indFmt.textContent = s.numberFormat === "FIX" ? `FIX${s.fixDigits}` : s.numberFormat === "SCI" ? `SCI${s.sciDigits}` : s.numberFormat;
    }

    if (state.app === "CMPLX") {
      el.indSd.textContent = state.complexPolar ? "r∠θ" : "a+bi";
      el.indSd.classList.toggle("active", state.complexPolar);
    } else if (state.app === "BASE-N") {
      el.indSd.textContent = baseLabel(state.baseN.base);
      el.indSd.classList.toggle("active", state.baseN.base !== 10);
    } else {
      const labelMap = { DEC: "DEC", FRAC: "a b/c", IMPR: "d/c", ENG: "ENG", DMS: "° ' \"" };
      el.indSd.textContent = labelMap[state.formatMode] || "DEC";
      el.indSd.classList.toggle("active", state.formatMode !== "DEC");
    }

    el.calculator.classList.toggle("shift-on", state.shiftActive);
    el.calculator.classList.toggle("alpha-on", state.alphaActive);
    el.calculator.classList.toggle("powered-off", state.poweredOff);

    if (!renderOverlay()) {
      el.exprDisplay.innerHTML = editor.toHtml(!state.justEvaluated);
      el.exprDisplay.scrollLeft = el.exprDisplay.scrollWidth;
      el.subDisplay.textContent = state.justEvaluated ? state.subText : "";

      el.resultDisplay.classList.remove("error");
      if (state.justEvaluated) {
        el.resultDisplay.classList.remove("preview");
        if (state.hasError) {
          el.resultDisplay.classList.add("error");
          el.resultDisplay.textContent = state.errorMessage || "Math ERROR";
        } else if (state.primeFactorsText) {
          el.resultDisplay.innerHTML = state.primeFactorsText;
        } else if (state.resultList && state.resultList.length) {
          el.resultDisplay.innerHTML = `<div class="result-list">${state.resultList
            .map((row) => `<div class="result-list-row"><span class="result-list-k">${Core.escapeHtml(row.k)}=</span><span>${Core.escapeHtml(row.v)}</span></div>`)
            .join("")}</div>`;
        } else if (state.app === "CMPLX") {
          el.resultDisplay.innerHTML = Core.formatComplex(state.lastComplexValue, s, state.complexPolar).html;
        } else {
          el.resultDisplay.innerHTML = formatDisplayValue(state.lastResultValue, state.lastExactValue);
        }
      } else {
        const preview = livePreview();
        el.resultDisplay.classList.add("preview");
        if (editor.isEmpty()) {
          el.resultDisplay.classList.remove("preview");
          el.resultDisplay.textContent = "0";
        } else if (preview === null) {
          el.resultDisplay.innerHTML = "&nbsp;";
        } else if (state.app === "CMPLX") {
          el.resultDisplay.textContent = "= " + Core.formatComplex(preview, s, state.complexPolar).plain;
        } else {
          el.resultDisplay.innerHTML = "= " + Core.formatNumber(preview.value, s).html;
        }
      }
    }

    renderVarsPanel();
  }

  function renderHistory() {
    el.historyList.innerHTML = "";
    if (state.history.length === 0) {
      const empty = document.createElement("li");
      empty.className = "history-empty";
      empty.textContent = "No calculations yet.";
      el.historyList.appendChild(empty);
      return;
    }
    for (const item of state.history) {
      const li = document.createElement("li");
      li.className = "history-item";
      const valHtml = item.complex
        ? Core.escapeHtml(Core.formatComplex(Core.ComplexValue.fromNumbers(item.complex.re, item.complex.im), settingsStore.get(), false).plain)
        : Core.formatNumber(item.value, settingsStore.get()).html;
      li.innerHTML = `<span class="h-expr">${Core.escapeHtml(item.expr)}</span><span class="h-eq">=</span><span class="h-val">${valHtml}</span>`;
      li.addEventListener("click", () => {
        wakeIfAsleep();
        if (state.justEvaluated) {
          editor.clear(false);
          state.justEvaluated = false;
          state.hasError = false;
        }
        if (item.snapshot) {
          editor.restoreState(item.snapshot);
        } else {
          const plain = item.complex
            ? Core.formatComplex(Core.ComplexValue.fromNumbers(item.complex.re, item.complex.im), settingsStore.get(), false).plain
            : formatPlainNumber(item.value);
          editor.insertText(plain);
        }
        syncExprSnapshot();
        render();
      });
      el.historyList.appendChild(li);
    }
  }

  function renderVarsPanel() {
    if (!el.varsList) return;
    const rows = [
      { name: "Ans", val: state.ans, readonly: true },
      { name: "PreAns", val: state.preAns, readonly: true },
      { name: "M", val: state.memory, readonly: false },
      ...VAR_NAMES.map((k) => ({ name: k, val: state.vars[k], readonly: false })),
    ];
    el.varsList.innerHTML = rows.map((r) => `
      <div class="var-row">
        <span class="var-name">${r.name}</span>
        <span class="var-val">${Core.escapeHtml(formatPlainNumber(r.val))}</span>
        <button type="button" class="var-act" data-var-insert="${r.name}">Insert</button>
        ${r.readonly ? "" : `<button type="button" class="var-act" data-var-sto="${r.name}">STO</button>`}
      </div>
    `).join("");

    el.varsList.querySelectorAll("[data-var-insert]").forEach((b) => {
      b.addEventListener("click", () => {
        wakeIfAsleep();
        if (state.overlay) state.overlay = null;
        startFreshIfNeeded(false);
        editor.insertToken(b.dataset.varInsert, b.dataset.varInsert);
        syncExprSnapshot();
        render();
      });
    });
    el.varsList.querySelectorAll("[data-var-sto]").forEach((b) => {
      b.addEventListener("click", () => storeToVariable(b.dataset.varSto));
    });
  }

  /* -------------------------------------------------------------------------
     App Workflows & Evaluation
     ------------------------------------------------------------------------- */

  function pushHistory(exprText, value, complex = null, snapshot = null) {
    if (!exprText || !exprText.trim()) return;
    state.history.unshift({
      expr: exprText,
      value,
      complex: complex ? { re: complex.re, im: complex.im } : null,
      snapshot,
    });
    if (state.history.length > 50) state.history.pop();
    state.historyCursor = -1;
    renderHistory();
    savePersistentState();
  }

  function doEquals(forceDecimal = false) {
    if (state.overlay === "HOME") {
      switchApp(HOME_APPS[state.overlayIndex].id);
      return;
    }
    if (state.overlay === "CATALOG") {
      selectCatalogItem(state.overlayIndex);
      return;
    }
    if (state.app === "SETTINGS") {
      activateSettingItem(state.settingsIndex);
      return;
    }
    if (state.app === "BASE-N") {
      evaluateBaseN();
      return;
    }
    if (state.app === "EQN") {
      advanceOrSolveEqn();
      return;
    }
    if (state.app === "TABLE") {
      buildTable();
      return;
    }
    if (state.app === "STAT") {
      commitStatInput();
      return;
    }

    const src = editor.toEngineString();
    const plainExpr = editor.toPlainText();
    const snap = editor.serializeState();
    state.primeFactorsText = null;
    state.resultList = null;
    state.errorPos = null;

    if (forceDecimal) {
      state.formatMode = "DEC";
      state.showFraction = false;
    }

    try {
      if (state.app === "CMPLX") {
        const z = Core.evaluateComplex(src, ctx());
        state.complexAns = z;
        state.lastComplexValue = z;
        state.preAns = state.ans;
        state.preAnsExact = state.ansExact;
        if (z.isReal()) {
          state.ans = z.re;
          state.ansExact = z.exactRe;
        }
        state.subText = "";
        state.hasError = false;
        pushHistory(plainExpr, z.isReal() ? z.re : z.abs(), z, snap);
      } else {
        const res = Core.evaluateReal(src, ctx());
        state.preAns = state.ans;
        state.preAnsExact = state.ansExact;
        state.ans = res.value;
        state.ansExact = res.exact;
        state.lastResultValue = res.value;
        state.lastExactValue = res.exact;

        if (res.polRec && "r" in res.polRec) {
          state.subText = `r=${formatPlainNumber(res.polRec.r)}, θ=${formatPlainNumber(res.polRec.theta)}`;
          state.resultList = [
            { k: "r", v: formatPlainNumber(res.polRec.r) },
            { k: "θ", v: formatPlainNumber(res.polRec.theta) },
          ];
        } else if (res.polRec && "x" in res.polRec) {
          state.subText = `x=${formatPlainNumber(res.polRec.x)}, y=${formatPlainNumber(res.polRec.y)}`;
          state.resultList = [
            { k: "x", v: formatPlainNumber(res.polRec.x) },
            { k: "y", v: formatPlainNumber(res.polRec.y) },
          ];
        } else {
          state.subText = "";
          state.resultList = null;
        }

        if (res.assignVars) {
          Object.assign(state.vars, res.assignVars);
          savePersistentState();
        }
        state.hasError = false;
        pushHistory(plainExpr, res.value, null, snap);
      }
    } catch (e) {
      state.hasError = true;
      state.subText = "";
      state.errorMessage = e && e.message ? e.message : "Math ERROR";
      state.errorPos = typeof e?.pos === "number" ? e.pos : null;
    }
    state.justEvaluated = true;
    render();
  }

  function getCurrentValue() {
    if (state.justEvaluated) {
      if (state.hasError) throw new Core.CalcError(state.errorMessage || "Math ERROR");
      return state.lastResultValue;
    }
    const src = editor.toEngineString();
    if (!src.trim()) return state.ans;
    return Core.evaluateReal(src, ctx()).value;
  }

  function storeToVariable(name) {
    try {
      const val = getCurrentValue();
      if (name === "M") state.memory = val;
      else state.vars[name] = val;
      state.stoPending = false;
      state.shiftActive = false;
      state.alphaActive = false;
      savePersistentState();
      showToast(`STO → ${name}`);
      render();
    } catch (e) {
      state.hasError = true;
      state.errorMessage = e.message || "Math ERROR";
      state.justEvaluated = true;
      state.stoPending = false;
      render();
    }
  }

  function activateSettingItem(idx) {
    const item = SETTINGS_MENU_SCHEMA[idx];
    if (!item) return;
    const s = settingsStore.get();
    if (item.type === "cycle") {
      const pos = item.options.indexOf(s[item.key]);
      const next = item.options[(pos + 1) % item.options.length];
      settingsStore.update({ [item.key]: next });
    } else if (item.type === "int") {
      const next = s[item.key] >= item.max ? item.min : s[item.key] + 1;
      settingsStore.update({ [item.key]: next });
    } else if (item.type === "bool") {
      settingsStore.update({ [item.key]: !s[item.key] });
    } else if (item.key === "resetMemory") {
      resetAllMemory("ALL");
      showToast("Memory Reset");
      state.app = "CALC";
    }
    state.angleMode = settingsStore.get().angleMode;
    render();
  }

  function switchApp(appId) {
    state.app = appId;
    state.overlay = null;
    if (appId === "SETTINGS") state.settingsIndex = 0;
    state.justEvaluated = false;
    state.hasError = false;
    state.shiftActive = false;
    state.alphaActive = false;
    state.hypActive = false;
    state.stoPending = false;
    if (appId === "EQN" && state.eqn.solutions.length === 0) solveEqn();
    if (appId === "TABLE" && state.table.rows.length === 0) buildTable();
    if (appId === "GRAPH" && graphCtrl) {
      [el.historyPanel, el.varsPanel, el.helpPanel].forEach((p) => p && p.classList.remove("open"));
      [el.historyToggle, el.varsToggle, el.helpToggle].forEach((b) => b && b.classList.remove("active"));
      if (el.graphPanel) el.graphPanel.classList.add("open");
      if (el.graphToggle) el.graphToggle.classList.add("active");
      graphCtrl.renderNow();
    }
    render();
  }

  function runSolve() {
    const sv = state.solveState;
    try {
      const raw = sv.expr.trim();
      const ast = Core.parseExpression(raw.includes("=") ? raw : `${raw}=0`, {
        allowEquation: true,
        autoBalance: true,
      });
      const lhsAst = ast.type === "Equation" ? ast.lhs : ast;
      const rhsAst = ast.type === "Equation" ? ast.rhs : { type: "Num", value: 0, raw: "0", pos: 0 };
      const guessVal = Core.evaluateReal(sv.guess || "0", ctx()).value;
      const vName = sv.targetVar || "x";
      const fn = (v) => {
        const localCtx = { ...ctx(), vars: { ...state.vars, [vName]: v } };
        const l = Core.evalRealNode(lhsAst, localCtx, null, 0).value;
        const r = Core.evalRealNode(rhsAst, localCtx, null, 0).value;
        return l - r;
      };
      const solved = Core.solveEquation(fn, guessVal);
      sv.result = solved.x;
      sv.residual = solved.residual;
      sv.error = "";
      state.vars[vName] = solved.x;
      state.ans = solved.x;
      state.lastResultValue = solved.x;
      savePersistentState();
    } catch (e) {
      sv.error = e && e.message ? e.message : "Can't Solve";
      sv.result = null;
      sv.residual = null;
    }
    render();
  }

  function selectCatalogItem(idx) {
    const items = buildCatalogItems(state.app, Core.PHYS_CONSTS, Core.UNIT_CONVERSIONS, state.catalogCat);
    const item = items[idx];
    if (!item) return;
    state.overlay = null;

    if (item.action === "primefact") {
      handleAction("primefact");
      return;
    }
    if (item.action === "opensolve") {
      const cur = editor.toEngineString().trim();
      if (cur && cur.includes("=")) state.solveState.expr = cur;
      state.overlay = "SOLVE";
      render();
      return;
    }
    if (item.action === "openfunc") {
      state.overlay = "FUNC";
      render();
      return;
    }
    if (item.action === "sendtograph") {
      const cur = editor.toEngineString().trim();
      const expr = cur || state.functions.f || "x^2";
      if (graphCtrl) graphCtrl.sendFunctions([expr], true);
      render();
      return;
    }
    if (item.action === "openqr") {
      openQrDrawer();
      render();
      return;
    }
    if (item.conversionId) {
      try {
        const val = getCurrentValue();
        const conv = Core.convertUnit(val, item.conversionId);
        state.lastResultValue = conv;
        state.lastExactValue = null;
        state.ans = conv;
        state.justEvaluated = true;
        state.hasError = false;
        state.subText = item.label;
      } catch (e) {
        state.hasError = true;
        state.errorMessage = e.message || "Math ERROR";
        state.justEvaluated = true;
      }
      render();
      return;
    }

    if (state.app === "TABLE") {
      insertIntoTableField(item.insert);
    } else if (state.app === "BASE-N") {
      state.baseN.expr = state.baseN.expr === "0" ? item.insert.trimStart() : state.baseN.expr + item.insert;
    } else if (state.app === "MATRIX" && state.matrix.view === "CALC") {
      state.matrix.expr += item.insert;
    } else if (state.app === "VECTOR" && state.vector.view === "CALC") {
      state.vector.expr += item.insert;
    } else {
      startFreshIfNeeded(false);
      if (item.template) {
        editor.insertTemplate(item.template);
      } else if (ATOMIC_TOKENS.includes(item.insert)) {
        editor.insertToken(item.insert, item.insert);
      } else {
        editor.insertText(item.insert);
      }
      syncExprSnapshot();
    }
    render();
  }

  function solveIneqUI() {
    const iq = state.ineq;
    try {
      const coeffs = iq.fields.map((s) => Core.evaluateReal(s || "0", ctx()).value);
      const res = global.AppInequality.solvePolynomialInequality(coeffs, iq.op, settingsStore.get());
      iq.resultText = res.text;
      iq.error = "";
    } catch (e) {
      iq.error = e.message || "Math ERROR";
    }
    render();
  }

  function evaluateMatrixUI() {
    const ms = state.matrix;
    try {
      const res = global.AppMatrix.evaluateMatrixExpr(ms.expr, ms.mats, ctx());
      ms.result = res;
      ms.error = "";
      if (global.AppMatrix.isMatrix(res)) ms.mats.MatAns = global.AppMatrix.cloneMatrix(res);
    } catch (e) {
      ms.error = e.message || "Math ERROR";
      ms.result = null;
    }
    render();
  }

  function evaluateVectorUI() {
    const vs = state.vector;
    try {
      const res = global.AppVector.evaluateVectorExpr(vs.expr, vs.vcts, ctx());
      vs.result = res;
      vs.error = "";
      if (global.AppVector.isVector(res)) vs.vcts.VctAns = global.AppVector.cloneVector(res);
    } catch (e) {
      vs.error = e.message || "Math ERROR";
      vs.result = null;
    }
    render();
  }

  /* ---- BASE-N helpers ---- */
  function evaluateBaseN() {
    const raw = state.baseN.expr.trim() || "0";
    try {
      state.baseN.value = Core.evaluateBaseN(raw, state.baseN.base, { ...state.vars, Ans: state.ans, M: state.memory });
      state.baseN.error = "";
    } catch (e) {
      state.baseN.error = e.message || "Syntax ERROR";
    }
    render();
  }

  function inputBaseNChar(ch) {
    const validByBase = {
      2: /^[01]$/,
      8: /^[0-7]$/,
      10: /^[0-9-]$/,
      16: /^[0-9A-Fa-f]$/,
    };
    if (!validByBase[state.baseN.base].test(ch)) return;
    const upper = ch.toUpperCase();
    if (state.baseN.expr === "0" && upper !== "-") state.baseN.expr = upper;
    else state.baseN.expr += upper;
    // Live-convert single literals immediately while allowing full expressions on EXE
    try {
      const v = Core.evaluateBaseN(state.baseN.expr, state.baseN.base, { ...state.vars, Ans: state.ans, M: state.memory });
      state.baseN.value = v;
      state.baseN.error = "";
    } catch (_) {}
    render();
  }

  const Solvers = {
    solveQuadratic: (a, b, c) => global.AppEquation.solveQuadratic(a, b, c, settingsStore.get()),
    solveCubic: (a, b, c, d) => global.AppEquation.solveCubic(a, b, c, d, settingsStore.get()),
    solveLinear: (matrix) => global.AppEquation.solveLinear(matrix, settingsStore.get()),
    stats1Var: (data, freqs) => global.AppStatistics.stats1Var(data, freqs),
  };

  function eqnFieldNames(type) {
    if (type === "quad") return ["a", "b", "c"];
    if (type === "cubic") return ["a", "b", "c", "d"];
    if (type === "quartic") return ["a", "b", "c", "d", "e"];
    if (type === "lin2") return ["a₁", "b₁", "c₁", "a₂", "b₂", "c₂"];
    if (type === "lin3") return ["a₁", "b₁", "c₁", "d₁", "a₂", "b₂", "c₂", "d₂", "a₃", "b₃", "c₃", "d₃"];
    if (type === "lin4") {
      return [
        "a₁", "b₁", "c₁", "d₁", "e₁",
        "a₂", "b₂", "c₂", "d₂", "e₂",
        "a₃", "b₃", "c₃", "d₃", "e₃",
        "a₄", "b₄", "c₄", "d₄", "e₄",
      ];
    }
    return [];
  }

  function setEqnType(type) {
    state.eqn.type = type;
    if (type === "solver") {
      render();
      return;
    }
    const defaults = {
      quad: ["1", "-3", "2"],
      cubic: ["1", "-6", "11", "-6"],
      quartic: ["1", "0", "-5", "0", "4"],
      lin2: ["1", "1", "5", "2", "-1", "1"],
      lin3: ["1", "1", "1", "6", "0", "2", "5", "-4", "2", "5", "-1", "27"],
      lin4: [
        "1", "0", "0", "0", "1",
        "0", "2", "0", "0", "4",
        "0", "0", "3", "0", "9",
        "0", "0", "0", "4", "16",
      ],
    };
    state.eqn.fields = defaults[type].slice();
    state.eqn.activeField = 0;
    solveEqn();
    render();
  }

  function solveEqn() {
    if (state.eqn.type === "solver") {
      runSolve();
      return;
    }
    const vals = state.eqn.fields.map((s) => {
      try { return Core.evaluateReal(s || "0", ctx()).value; }
      catch (_) { return NaN; }
    });
    if (vals.some((v) => !Number.isFinite(v))) {
      state.eqn.solutions = ["Syntax ERROR"];
      return;
    }
    const s = settingsStore.get();
    if (state.eqn.type === "quad") state.eqn.solutions = global.AppEquation.solveQuadratic(vals[0], vals[1], vals[2], s);
    else if (state.eqn.type === "cubic") state.eqn.solutions = global.AppEquation.solveCubic(vals[0], vals[1], vals[2], vals[3], s);
    else if (state.eqn.type === "quartic") state.eqn.solutions = global.AppEquation.solveQuartic(vals[0], vals[1], vals[2], vals[3], vals[4], s);
    else if (state.eqn.type === "lin2") state.eqn.solutions = global.AppEquation.solveLinear([vals.slice(0, 3), vals.slice(3, 6)], s);
    else if (state.eqn.type === "lin3") state.eqn.solutions = global.AppEquation.solveLinear([vals.slice(0, 4), vals.slice(4, 8), vals.slice(8, 12)], s);
    else state.eqn.solutions = global.AppEquation.solveLinear([vals.slice(0, 5), vals.slice(5, 10), vals.slice(10, 15), vals.slice(15, 20)], s);
  }

  function sendEqnToGraph() {
    if (!graphCtrl) return;
    let expr = "x^2";
    if (state.eqn.type === "solver") {
      const raw = (state.solveState.expr || "x^2-2=0").trim();
      if (raw.includes("=")) {
        const parts = raw.split("=");
        expr = `(${parts[0]})-(${parts.slice(1).join("=")})`;
      } else {
        expr = raw;
      }
    } else if (state.eqn.type === "quad") {
      const [a, b, c] = state.eqn.fields;
      expr = `(${a || 0})*x^2+(${b || 0})*x+(${c || 0})`;
    } else if (state.eqn.type === "cubic") {
      const [a, b, c, d] = state.eqn.fields;
      expr = `(${a || 0})*x^3+(${b || 0})*x^2+(${c || 0})*x+(${d || 0})`;
    } else if (state.eqn.type === "quartic") {
      const [a, b, c, d, e] = state.eqn.fields;
      expr = `(${a || 0})*x^4+(${b || 0})*x^3+(${c || 0})*x^2+(${d || 0})*x+(${e || 0})`;
    } else if (state.eqn.type === "lin2") {
      const [a1, b1, c1, a2, b2, c2] = state.eqn.fields.map((v) => v || "0");
      const e1 = `((${c1})-(${a1})*x)/(${b1})`;
      const e2 = `((${c2})-(${a2})*x)/(${b2})`;
      graphCtrl.sendFunctions([e1, e2], true);
      return;
    }
    graphCtrl.sendFunctions([expr], true);
  }

  function advanceOrSolveEqn() {
    solveEqn();
    if (state.eqn.type !== "solver") {
      const len = eqnFieldNames(state.eqn.type).length;
      state.eqn.activeField = (state.eqn.activeField + 1) % len;
    }
    render();
  }

  /* ---- TABLE helpers ---- */
  function buildTable() {
    global.AppTable.buildTable(state.table, ctx(), settingsStore.get());
    render();
  }

  function exportTableUI() {
    const csv = global.AppTable.exportTableCSV(state.table);
    state.lastTableCSV = csv;
    if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(csv).catch(() => {});
    }
    showToast("CSV Exported");
    return csv;
  }

  function insertIntoTableField(str) {
    const keys = ["fExpr", "gExpr", "start", "end", "step"];
    const key = keys[state.table.activeField] || "fExpr";
    state.table[key] += str;
  }

  /* ---- STAT helpers ---- */
  function commitStatInput() {
    const raw = state.stat.input.trim();
    if (!raw) return;
    try {
      const v = Core.evaluateReal(raw, ctx()).value;
      if (state.stat.activeCol === 1) state.stat.yData.push(v);
      else if (state.stat.activeCol === 2) state.stat.freq.push(v);
      else state.stat.data.push(v);
      state.stat.input = "";
      savePersistentState();
    } catch (_) {
      showToast("Invalid number");
    }
    render();
  }

  /* -------------------------------------------------------------------------
     Unified Action Dispatch
     ------------------------------------------------------------------------- */

  const MODES = ["DEG", "RAD", "GRAD"];

  function trigAction(base) {
    const hyp = state.hypActive;
    const shift = state.shiftActive;
    let fn;
    if (hyp && shift) fn = "a" + base + "h";
    else if (hyp) fn = base + "h";
    else if (shift) fn = "a" + base;
    else fn = base;
    editor.insertToken(fn + "(", fn + "(");
    syncExprSnapshot();
  }

  function isOperatorClass(action) {
    return ["add", "sub", "mul", "div", "pow", "pow2", "recip", "percent", "fact"].includes(action);
  }

  function toggleDrawer(panelEl, toggleBtn) {
    const willOpen = !panelEl.classList.contains("open");
    [el.historyPanel, el.varsPanel, el.graphPanel, el.qrPanel, el.helpPanel].forEach((p) => p && p.classList.remove("open"));
    [el.historyToggle, el.varsToggle, el.graphToggle, el.qrToggle, el.helpToggle].forEach((b) => b && b.classList.remove("active"));
    if (willOpen) {
      panelEl.classList.add("open");
      if (toggleBtn) toggleBtn.classList.add("active");
      if (panelEl === el.graphPanel && graphCtrl) graphCtrl.renderNow();
      if (panelEl === el.qrPanel) refreshQrPanel();
    }
  }

  function getBaseOrigin() {
    if (typeof global.location !== "undefined" && global.location.href && !String(global.location.href).startsWith("about:")) {
      return String(global.location.href).split("#")[0];
    }
    return "https://fw991cw.local/";
  }

  function buildQrPayload() {
    const payload = {
      app: state.app,
      angle: state.angleMode,
      expr: editor.toEngineString(),
      f: state.functions.f,
      g: state.functions.g,
    };
    if (state.app === "TABLE") {
      payload.tbl = {
        f: state.table.fExpr,
        g: state.table.gExpr,
        s: state.table.start,
        e: state.table.end,
        st: state.table.step,
      };
    } else if (state.app === "STAT") {
      payload.stat = {
        m: state.stat.mode,
        x: state.stat.data.slice(0, 40),
        y: state.stat.yData.slice(0, 40),
        r: state.stat.regType,
      };
    } else if (state.app === "GRAPH" || (el.graphPanel && el.graphPanel.classList.contains("open"))) {
      if (graphCtrl) {
        payload.plots = graphCtrl.graphState.plots.map((p) => ({ t: p.type, e: p.expr, v: p.visible }));
        payload.win = { ...graphCtrl.graphState.window };
      }
    }
    return payload;
  }

  function refreshQrPanel() {
    if (!global.UiQRCode || !el.qrSvgWrap) return "";
    const url = global.UiQRCode.encodeStateUrl(buildQrPayload(), getBaseOrigin());
    el.qrSvgWrap.innerHTML = global.UiQRCode.renderQRSvg(url, 180);
    if (el.qrUrlText) el.qrUrlText.value = url;
    return url;
  }

  function openQrDrawer() {
    if (!el.qrPanel) return;
    if (!el.qrPanel.classList.contains("open")) toggleDrawer(el.qrPanel, el.qrToggle);
    else refreshQrPanel();
  }

  function applyQrPayload(data) {
    if (!data || typeof data !== "object") return false;
    if (data.angle && MODES.includes(data.angle)) {
      state.angleMode = data.angle;
      settingsStore.update({ angleMode: data.angle });
    }
    if (typeof data.f === "string") state.functions.f = data.f;
    if (typeof data.g === "string") state.functions.g = data.g;
    if (data.tbl && typeof data.tbl === "object") {
      if (typeof data.tbl.f === "string") state.table.fExpr = data.tbl.f;
      if (typeof data.tbl.g === "string") state.table.gExpr = data.tbl.g;
      if (typeof data.tbl.s === "string") state.table.start = data.tbl.s;
      if (typeof data.tbl.e === "string") state.table.end = data.tbl.e;
      if (typeof data.tbl.st === "string") state.table.step = data.tbl.st;
      buildTable();
    }
    if (data.stat && typeof data.stat === "object") {
      if (typeof data.stat.m === "string") state.stat.mode = data.stat.m;
      if (typeof data.stat.r === "string") state.stat.regType = data.stat.r;
      if (Array.isArray(data.stat.x)) state.stat.data = data.stat.x.slice();
      if (Array.isArray(data.stat.y)) state.stat.yData = data.stat.y.slice();
    }
    if (Array.isArray(data.plots) && graphCtrl) {
      graphCtrl.graphState.plots = [];
      graphCtrl.graphState.nextPlotId = 1;
      for (const p of data.plots) {
        graphCtrl.addPlot(p.e || "x", p.t || "cartesian");
        const added = graphCtrl.graphState.plots[graphCtrl.graphState.plots.length - 1];
        if (added && p.v === false) added.visible = false;
      }
      if (data.win && typeof data.win === "object") {
        Object.assign(graphCtrl.graphState.window, data.win);
      }
      if (el.graphPanel) el.graphPanel.classList.add("open");
      if (el.graphToggle) el.graphToggle.classList.add("active");
      graphCtrl.renderNow();
    }
    if (typeof data.expr === "string" && data.expr.trim()) {
      editor.clear(false);
      editor.insertText(data.expr);
      syncExprSnapshot();
      state.justEvaluated = false;
    }
    if (typeof data.app === "string") {
      switchApp(data.app);
    } else {
      render();
    }
    return true;
  }

  function loadFromQrHash(hashOverride = null) {
    if (!global.UiQRCode) return false;
    const rawHash = hashOverride !== null ? hashOverride : (typeof global.location !== "undefined" ? global.location.hash : "");
    const decoded = global.UiQRCode.decodeUrlHash(rawHash);
    if (!decoded) return false;
    return applyQrPayload(decoded);
  }

  function handleAction(action, payload) {
    if (action !== "power" && wakeIfAsleep()) {
      if (action === "ac") return;
    }
    if (action === "power") {
      state.poweredOff = !state.poweredOff;
      resetIdleTimer();
      render();
      return;
    }

    if (state.stoPending && action !== "shift" && action !== "alpha" && action !== "ac") {
      const stoActionMap = { recip: "A", pow2: "B", sqrt: "C", pow: "D", log: "E", hyp: "F", sin: "x", cos: "y", varx: "x", mplus: "M" };
      if (action in stoActionMap) {
        storeToVariable(stoActionMap[action]);
        return;
      }
    }

    // Overlays
    if (state.overlay === "HOME") {
      if (action === "digit" && /^[1-9]$/.test(payload)) {
        switchApp(HOME_APPS[Number(payload) - 1].id);
        return;
      }
      if (action === "left") {
        state.overlayIndex = (state.overlayIndex + HOME_APPS.length - 1) % HOME_APPS.length;
        render();
        return;
      }
      if (action === "right") {
        state.overlayIndex = (state.overlayIndex + 1) % HOME_APPS.length;
        render();
        return;
      }
      if (action === "up") {
        state.overlayIndex = (state.overlayIndex + HOME_APPS.length - 3) % HOME_APPS.length;
        render();
        return;
      }
      if (action === "down") {
        state.overlayIndex = (state.overlayIndex + 3) % HOME_APPS.length;
        render();
        return;
      }
      if (action === "equals") {
        switchApp(HOME_APPS[state.overlayIndex].id);
        return;
      }
      if (action === "ac" || action === "home") {
        state.overlay = null;
        render();
        return;
      }
    }

    if (state.overlay === "CATALOG") {
      const items = buildCatalogItems(state.app, Core.PHYS_CONSTS, Core.UNIT_CONVERSIONS, state.catalogCat);
      if (action === "left") {
        const ti = CAT_TABS.indexOf(state.catalogCat);
        state.catalogCat = CAT_TABS[(ti + CAT_TABS.length - 1) % CAT_TABS.length];
        state.overlayIndex = 0;
        render();
        return;
      }
      if (action === "right") {
        const ti = CAT_TABS.indexOf(state.catalogCat);
        state.catalogCat = CAT_TABS[(ti + 1) % CAT_TABS.length];
        state.overlayIndex = 0;
        render();
        return;
      }
      if (action === "up" && items.length) {
        state.overlayIndex = (state.overlayIndex + items.length - 1) % items.length;
        render();
        return;
      }
      if (action === "down" && items.length) {
        state.overlayIndex = (state.overlayIndex + 1) % items.length;
        render();
        return;
      }
      if (action === "equals") {
        selectCatalogItem(state.overlayIndex);
        return;
      }
      if (action === "ac" || action === "catalog") {
        state.overlay = null;
        render();
        return;
      }
    }

    if (state.overlay === "SOLVE") {
      const sv = state.solveState;
      const solveVars = ["x", "y", "A", "B", "C", "D", "E", "F"];
      if (action === "left") { sv.activeField = (sv.activeField + 2) % 3; render(); return; }
      if (action === "right") { sv.activeField = (sv.activeField + 1) % 3; render(); return; }
      if (action === "up" || action === "down") {
        if (sv.activeField === 1) {
          const vi = solveVars.indexOf(sv.targetVar);
          sv.targetVar = solveVars[(vi + (action === "down" ? 1 : solveVars.length - 1)) % solveVars.length];
          render();
          return;
        }
      }
      if (action === "del") {
        if (sv.activeField === 0) sv.expr = sv.expr.slice(0, -1);
        else if (sv.activeField === 2) sv.guess = sv.guess.slice(0, -1);
        render();
        return;
      }
      if (action === "digit" || action === "dot" || action === "sub" || action === "add" || action === "mul" || action === "div" || action === "pow" || action === "varx") {
        const ch = action === "digit" ? payload : action === "dot" ? "." : action === "sub" ? "-" : action === "add" ? "+" : action === "mul" ? "*" : action === "div" ? "/" : action === "pow" ? "^" : "x";
        if (sv.activeField === 0) sv.expr += ch;
        else if (sv.activeField === 2) sv.guess += ch;
        render();
        return;
      }
      if (action === "equals") { runSolve(); return; }
      if (action === "ac") { state.overlay = null; render(); return; }
      return;
    }

    if (state.overlay === "FUNC") {
      const key = state.funcState.activeField === 0 ? "f" : "g";
      if (action === "up" || action === "down") {
        state.funcState.activeField = state.funcState.activeField === 0 ? 1 : 0;
        render();
        return;
      }
      if (action === "del") {
        state.functions[key] = state.functions[key].slice(0, -1);
        savePersistentState();
        render();
        return;
      }
      if (action === "digit" || action === "dot" || action === "sub" || action === "add" || action === "mul" || action === "div" || action === "pow" || action === "varx") {
        const ch = action === "digit" ? payload : action === "dot" ? "." : action === "sub" ? "-" : action === "add" ? "+" : action === "mul" ? "*" : action === "div" ? "/" : action === "pow" ? "^" : "x";
        state.functions[key] += ch;
        savePersistentState();
        render();
        return;
      }
      if (action === "equals") {
        state.overlay = null;
        startFreshIfNeeded(false);
        editor.insertToken(`${key}(`, `${key}(`);
        syncExprSnapshot();
        render();
        return;
      }
      if (action === "ac") { state.overlay = null; render(); return; }
      return;
    }

    if (state.overlay === "VARS") {
      const names = ["A", "B", "C", "D", "E", "F", "x", "y", "M", "Ans", "PreAns"];
      if (action === "up") { state.overlayIndex = (state.overlayIndex + names.length - 1) % names.length; render(); return; }
      if (action === "down") { state.overlayIndex = (state.overlayIndex + 1) % names.length; render(); return; }
      if (action === "equals") {
        const nm = names[state.overlayIndex];
        state.overlay = null;
        startFreshIfNeeded(false);
        editor.insertToken(nm, nm);
        syncExprSnapshot();
        render();
        return;
      }
      if (action === "ac" || action === "vars") { state.overlay = null; render(); return; }
      return;
    }

    if (state.app === "SETTINGS" && !["shift", "alpha", "home", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
      if (action === "up") {
        state.settingsIndex = (state.settingsIndex + SETTINGS_MENU_SCHEMA.length - 1) % SETTINGS_MENU_SCHEMA.length;
        render();
        return;
      }
      if (action === "down") {
        state.settingsIndex = (state.settingsIndex + 1) % SETTINGS_MENU_SCHEMA.length;
        render();
        return;
      }
      if (action === "equals" || action === "right") {
        activateSettingItem(state.settingsIndex);
        return;
      }
    }

    // App-specific routing
    if (state.app === "BASE-N" && !["shift", "alpha", "home", "catalog", "ac", "del", "sd", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
      if (action === "digit") { inputBaseNChar(payload); return; }
      if (state.baseN.base === 16 && ["recip", "pow2", "sqrt", "pow", "log", "hyp"].includes(action)) {
        const hexMap = { recip: "A", pow2: "B", sqrt: "C", pow: "D", log: "E", hyp: "F" };
        inputBaseNChar(hexMap[action]);
        return;
      }
      if (action === "add" || action === "sub" || action === "mul" || action === "div" || action === "lparen" || action === "rparen") {
        const opMap = { add: "+", sub: "-", mul: "*", div: "/", lparen: "(", rparen: ")" };
        if (state.baseN.expr === "0" && action === "sub") state.baseN.expr = "-";
        else state.baseN.expr += opMap[action];
        render();
        return;
      }
      if (action === "equals") { evaluateBaseN(); return; }
    }

    if (state.app === "MATRIX" && !["shift", "alpha", "home", "catalog", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
      const ms = state.matrix;
      if (ms.view === "EDIT") {
        const m = ms.mats[ms.editName];
        if (action === "left") { ms.editCol = (ms.editCol + m.cols - 1) % m.cols; ms.editInput = ""; render(); return; }
        if (action === "right") { ms.editCol = (ms.editCol + 1) % m.cols; ms.editInput = ""; render(); return; }
        if (action === "up") { ms.editRow = (ms.editRow + m.rows - 1) % m.rows; ms.editInput = ""; render(); return; }
        if (action === "down") { ms.editRow = (ms.editRow + 1) % m.rows; ms.editInput = ""; render(); return; }
        if (action === "del") { ms.editInput = ms.editInput.slice(0, -1); render(); return; }
        if (action === "digit" || action === "dot" || action === "sub") {
          ms.editInput += action === "digit" ? payload : action === "dot" ? "." : "-";
          render();
          return;
        }
        if (action === "equals") {
          if (ms.editInput !== "") {
            try { m.data[ms.editRow][ms.editCol] = Core.evaluateReal(ms.editInput, ctx()).value; } catch (_) {}
            ms.editInput = "";
          }
          ms.editCol = (ms.editCol + 1) % m.cols;
          if (ms.editCol === 0) ms.editRow = (ms.editRow + 1) % m.rows;
          render();
          return;
        }
      } else {
        if (action === "del") { ms.expr = ms.expr.slice(0, -1); render(); return; }
        if (action === "equals") { evaluateMatrixUI(); return; }
        const opMap = { add: "+", sub: "-", mul: "×", div: "÷", lparen: "(", rparen: ")", pow: "^", recip: "^(-1)" };
        if (action === "digit" || action === "dot") { ms.expr += action === "digit" ? payload : "."; render(); return; }
        if (action in opMap) { ms.expr += opMap[action]; render(); return; }
      }
    }

    if (state.app === "VECTOR" && !["shift", "alpha", "home", "catalog", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
      const vs = state.vector;
      if (vs.view === "EDIT") {
        const v = vs.vcts[vs.editName];
        if (action === "left") { vs.editIdx = (vs.editIdx + v.dim - 1) % v.dim; vs.editInput = ""; render(); return; }
        if (action === "right") { vs.editIdx = (vs.editIdx + 1) % v.dim; vs.editInput = ""; render(); return; }
        if (action === "del") { vs.editInput = vs.editInput.slice(0, -1); render(); return; }
        if (action === "digit" || action === "dot" || action === "sub") {
          vs.editInput += action === "digit" ? payload : action === "dot" ? "." : "-";
          render();
          return;
        }
        if (action === "equals") {
          if (vs.editInput !== "") {
            try { v.data[vs.editIdx] = Core.evaluateReal(vs.editInput, ctx()).value; } catch (_) {}
            vs.editInput = "";
          }
          vs.editIdx = (vs.editIdx + 1) % v.dim;
          render();
          return;
        }
      } else {
        if (action === "del") { vs.expr = vs.expr.slice(0, -1); render(); return; }
        if (action === "equals") { evaluateVectorUI(); return; }
        const opMap = { add: "+", sub: "-", mul: "×", div: "÷", lparen: "(", rparen: ")" };
        if (action === "digit" || action === "dot") { vs.expr += action === "digit" ? payload : "."; render(); return; }
        if (action in opMap) { vs.expr += opMap[action]; render(); return; }
      }
    }

    if (state.app === "INEQ" && !["shift", "alpha", "home", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
      const iq = state.ineq;
      const len = iq.fields.length;
      if (action === "left") { iq.activeField = (iq.activeField + len - 1) % len; render(); return; }
      if (action === "right") { iq.activeField = (iq.activeField + 1) % len; render(); return; }
      if (action === "del") { iq.fields[iq.activeField] = (iq.fields[iq.activeField] || "").slice(0, -1); render(); return; }
      if (action === "digit" || action === "dot" || action === "sub") {
        iq.fields[iq.activeField] = (iq.fields[iq.activeField] || "") + (action === "digit" ? payload : action === "dot" ? "." : "-");
        render();
        return;
      }
      if (action === "equals") { solveIneqUI(); return; }
    }

    if (state.app === "EQN" && !["shift", "alpha", "home", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
      if (state.eqn.type === "solver") {
        const sv = state.solveState;
        const solveVars = ["x", "y", "A", "B", "C", "D", "E", "F"];
        if (action === "left") { sv.activeField = (sv.activeField + 2) % 3; render(); return; }
        if (action === "right") { sv.activeField = (sv.activeField + 1) % 3; render(); return; }
        if ((action === "up" || action === "down") && sv.activeField === 1) {
          const vi = solveVars.indexOf(sv.targetVar);
          sv.targetVar = solveVars[(vi + (action === "down" ? 1 : solveVars.length - 1)) % solveVars.length];
          render();
          return;
        }
        if (action === "del") {
          if (sv.activeField === 0) sv.expr = sv.expr.slice(0, -1);
          else if (sv.activeField === 2) sv.guess = sv.guess.slice(0, -1);
          render();
          return;
        }
        if (action === "equals") { runSolve(); return; }
      }
      const names = eqnFieldNames(state.eqn.type);
      if (action === "left") { state.eqn.activeField = (state.eqn.activeField + names.length - 1) % names.length; render(); return; }
      if (action === "right") { state.eqn.activeField = (state.eqn.activeField + 1) % names.length; render(); return; }
      if (action === "del") {
        const idx = state.eqn.activeField;
        state.eqn.fields[idx] = (state.eqn.fields[idx] || "").slice(0, -1);
        render();
        return;
      }
      if (action === "digit" || action === "dot" || action === "sub") {
        const ch = action === "digit" ? payload : action === "dot" ? "." : "-";
        const idx = state.eqn.activeField;
        state.eqn.fields[idx] = (state.eqn.fields[idx] || "") + ch;
        render();
        return;
      }
      if (action === "equals") { advanceOrSolveEqn(); return; }
    }

    if (state.app === "TABLE" && !["shift", "alpha", "home", "catalog", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
      const keys = ["fExpr", "gExpr", "start", "end", "step"];
      if (action === "up") { state.table.scroll = Math.max(0, state.table.scroll - 1); render(); return; }
      if (action === "down") { state.table.scroll = Math.min(Math.max(0, state.table.rows.length - 4), state.table.scroll + 1); render(); return; }
      if (action === "left") { state.table.activeField = (state.table.activeField + 4) % 5; render(); return; }
      if (action === "right") { state.table.activeField = (state.table.activeField + 1) % 5; render(); return; }
      if (action === "del") {
        const k = keys[state.table.activeField];
        state.table[k] = state.table[k].slice(0, -1);
        render();
        return;
      }
      if (action === "equals") { buildTable(); return; }
    }

    if (state.app === "RATIO" && !["shift", "alpha", "home", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
      const rt = state.ratio;
      if (action === "left") { rt.activeField = (rt.activeField + 3) % 4; render(); return; }
      if (action === "right") { rt.activeField = (rt.activeField + 1) % 4; render(); return; }
      if (action === "del") {
        rt.fields[rt.activeField] = (rt.fields[rt.activeField] || "").slice(0, -1);
        render();
        return;
      }
      if (action === "digit" || action === "dot" || action === "sub" || action === "varx") {
        const ch = action === "digit" ? payload : action === "dot" ? "." : action === "sub" ? "-" : "x";
        if (ch === "x") rt.fields[rt.activeField] = "x";
        else rt.fields[rt.activeField] = (rt.fields[rt.activeField] === "x" ? "" : rt.fields[rt.activeField]) + ch;
        render();
        return;
      }
      if (action === "equals") {
        if (global.AppRatio) global.AppRatio.solveRatioState(rt, ctx());
        render();
        return;
      }
    }

    if (state.app === "SHEET" && !["shift", "alpha", "home", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
      const sh = state.sheet;
      const S = global.AppSpreadsheet;
      if (action === "left") { sh.activeCol = (sh.activeCol + S.NUM_COLS - 1) % S.NUM_COLS; sh.input = ""; render(); return; }
      if (action === "right") { sh.activeCol = (sh.activeCol + 1) % S.NUM_COLS; sh.input = ""; render(); return; }
      if (action === "up") { sh.activeRow = (sh.activeRow + S.NUM_ROWS - 1) % S.NUM_ROWS; sh.input = ""; render(); return; }
      if (action === "down") { sh.activeRow = (sh.activeRow + 1) % S.NUM_ROWS; sh.input = ""; render(); return; }
      if (action === "del") {
        if (sh.input.length > 0) sh.input = sh.input.slice(0, -1);
        else { S.setCell(sh, sh.activeCol, sh.activeRow, ""); S.recalculate(sh, ctx()); savePersistentState(); }
        render();
        return;
      }
      if (action === "digit" || action === "dot" || action === "sub") {
        sh.input += action === "digit" ? payload : action === "dot" ? "." : "-";
        render();
        return;
      }
      if (action === "equals") {
        try {
          if (sh.input !== "") {
            S.setCell(sh, sh.activeCol, sh.activeRow, sh.input);
            sh.input = "";
            S.recalculate(sh, ctx());
            savePersistentState();
          } else {
            S.recalculate(sh, ctx());
          }
          sh.activeRow = (sh.activeRow + 1) % S.NUM_ROWS;
        } catch (e) {
          sh.error = e.message || "Error";
        }
        render();
        return;
      }
    }

    if (state.app === "MATHBOX" && !["shift", "alpha", "home", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
      const mb = state.mathbox;
      const M = global.AppMathBox;
      if (action === "digit") { mb.trials = mb.trials === "0" ? payload : mb.trials + payload; render(); return; }
      if (action === "del") { mb.trials = mb.trials.length > 1 ? mb.trials.slice(0, -1) : "1"; render(); return; }
      if (action === "left" || action === "right") { mb.view = mb.view === "CHART" ? "TABLE" : "CHART"; render(); return; }
      if (action === "equals") {
        const n = Math.max(1, parseInt(mb.trials || "60", 10) || 60);
        mb.result = mb.mode === "dice" ? M.simulateDice(n, mb.count) : M.simulateCoin(n, mb.count);
        render();
        return;
      }
    }

    if (state.app === "STAT" && !["shift", "alpha", "home", "ac", "historytoggle", "varstoggle", "helptoggle"].includes(action)) {
      const stState = state.stat;
      if (stState.mode === "DIST") {
        if (action === "left") { stState.distActiveParam = (stState.distActiveParam + 3) % 4; render(); return; }
        if (action === "right") { stState.distActiveParam = (stState.distActiveParam + 1) % 4; render(); return; }
        if (action === "del") {
          stState.distParams[stState.distActiveParam] = (stState.distParams[stState.distActiveParam] || "").slice(0, -1);
          render();
          return;
        }
        if (action === "digit" || action === "dot" || action === "sub") {
          stState.distParams[stState.distActiveParam] = (stState.distParams[stState.distActiveParam] || "") + (action === "digit" ? payload : action === "dot" ? "." : "-");
          render();
          return;
        }
        if (action === "equals") { render(); return; }
      }
      if (stState.mode === "REG") {
        if (action === "del") { stState.predictXInput = stState.predictXInput.slice(0, -1); render(); return; }
        if (action === "digit" || action === "dot" || action === "sub") {
          stState.predictXInput += action === "digit" ? payload : action === "dot" ? "." : "-";
          render();
          return;
        }
        if (action === "equals") { render(); return; }
      }
      if (action === "left" || action === "right") {
        const cols = stState.mode === "2VAR" ? (stState.useFreq ? [0, 1, 2] : [0, 1]) : (stState.useFreq ? [0, 2] : [0]);
        const ci = Math.max(0, cols.indexOf(stState.activeCol));
        stState.activeCol = cols[(ci + (action === "right" ? 1 : cols.length - 1)) % cols.length];
        render();
        return;
      }
      if (action === "digit" || action === "dot" || action === "sub") {
        stState.input += action === "digit" ? payload : action === "dot" ? "." : "-";
        render();
        return;
      }
      if (action === "del") {
        if (stState.input.length > 0) stState.input = stState.input.slice(0, -1);
        else if (stState.activeCol === 1) stState.yData.pop();
        else if (stState.activeCol === 2) stState.freq.pop();
        else stState.data.pop();
        render();
        return;
      }
      if (action === "equals") { commitStatInput(); return; }
    }

    // Standard global & CALC/CMPLX actions
    switch (action) {
      case "shift":
        state.shiftActive = !state.shiftActive;
        if (state.shiftActive) state.alphaActive = false;
        render();
        return;
      case "alpha":
        state.alphaActive = !state.alphaActive;
        if (state.alphaActive) state.shiftActive = false;
        render();
        return;
      case "home":
        if (state.shiftActive) {
          state.shiftActive = false;
          switchApp("SETTINGS");
          return;
        }
        state.overlay = state.overlay === "HOME" ? null : "HOME";
        state.overlayIndex = Math.max(0, HOME_APPS.findIndex((a) => a.id === state.app));
        state.shiftActive = false;
        state.alphaActive = false;
        render();
        return;
      case "catalog":
        if (state.shiftActive) {
          state.overlay = "CATALOG";
          state.catalogCat = "CONST";
          state.overlayIndex = 0;
        } else {
          state.overlay = state.overlay === "CATALOG" ? null : "CATALOG";
          state.catalogCat = "ALL";
          state.overlayIndex = 0;
        }
        state.shiftActive = false;
        state.alphaActive = false;
        render();
        return;
      case "hyp":
        state.hypActive = !state.hypActive;
        state.shiftActive = false;
        render();
        return;
      case "mode":
        if (state.shiftActive) {
          state.formatMode = "ENG";
          state.showFraction = false;
          state.shiftActive = false;
        } else {
          const idx = MODES.indexOf(state.angleMode);
          state.angleMode = MODES[(idx + 1) % MODES.length];
          settingsStore.update({ angleMode: state.angleMode });
        }
        render();
        return;
      case "eng":
        state.formatMode = "ENG";
        state.showFraction = false;
        state.shiftActive = false;
        render();
        return;
      case "undo":
        if (editor.undo()) {
          state.justEvaluated = false;
          state.hasError = false;
          syncExprSnapshot();
          showToast("UNDO");
        }
        state.shiftActive = false;
        render();
        return;
      case "primefact": {
        try {
          const v = getCurrentValue();
          if (!Number.isInteger(v) || v <= 1) throw new Core.CalcError(Core.ERROR_TYPES.MATH);
          const pf = Core.formatPrimeFactors(Core.primeFactorize(v));
          state.primeFactorsText = pf.html;
          state.justEvaluated = true;
          state.hasError = false;
        } catch (e) {
          state.hasError = true;
          state.errorMessage = e.message || "Math ERROR";
          state.justEvaluated = true;
        }
        state.shiftActive = false;
        render();
        return;
      }
      case "mplus":
        if (state.shiftActive) {
          state.stoPending = !state.stoPending;
          state.shiftActive = false;
          render();
          return;
        }
        try {
          const v = getCurrentValue();
          state.memory += v;
          showToast("M+");
          savePersistentState();
        } catch (e) {
          state.hasError = true;
          state.errorMessage = e.message || "Math ERROR";
          state.justEvaluated = true;
        }
        render();
        return;
      case "mminus":
        if (state.shiftActive) {
          state.shiftActive = false;
          state.overlay = "VARS";
          state.overlayIndex = 0;
          render();
          return;
        }
        try {
          state.memory -= getCurrentValue();
          savePersistentState();
          showToast("M−");
        } catch (e) {
          state.hasError = true;
          state.errorMessage = e.message || "Math ERROR";
          state.justEvaluated = true;
        }
        render();
        return;
      case "mclear":
        state.memory = 0;
        state.shiftActive = false;
        savePersistentState();
        showToast("M Cleared");
        render();
        return;
      case "left":
        if (state.justEvaluated) {
          const jumpPos = state.hasError ? state.errorPos : null;
          state.justEvaluated = false;
          state.hasError = false;
          state.primeFactorsText = null;
          if (jumpPos !== null) editor.jumpToEnginePos(jumpPos);
          else if (state.shiftActive) editor.moveHome();
          else editor.moveEnd();
        } else {
          if (state.shiftActive) editor.moveHome();
          else editor.moveLeft();
        }
        syncExprSnapshot();
        state.shiftActive = false;
        render();
        return;
      case "right":
        if (state.justEvaluated) {
          const jumpPos = state.hasError ? state.errorPos : null;
          state.justEvaluated = false;
          state.hasError = false;
          state.primeFactorsText = null;
          if (jumpPos !== null) editor.jumpToEnginePos(jumpPos);
          else if (state.shiftActive) editor.moveEnd();
          else editor.moveHome();
        } else {
          if (state.shiftActive) editor.moveEnd();
          else editor.moveRight();
        }
        syncExprSnapshot();
        state.shiftActive = false;
        render();
        return;
      case "up":
        if (!state.justEvaluated && editor.moveUp()) {
          syncExprSnapshot();
          render();
          return;
        }
        if (state.history.length > 0) {
          state.historyCursor = Math.min(state.history.length - 1, state.historyCursor + 1);
          const item = state.history[state.historyCursor];
          if (item.snapshot) editor.restoreState(item.snapshot);
          else editor.loadFromString(item.expr, ATOMIC_TOKENS);
          syncExprSnapshot();
          state.justEvaluated = false;
          state.hasError = false;
          state.primeFactorsText = null;
          render();
        }
        return;
      case "down":
        if (!state.justEvaluated && editor.moveDown()) {
          syncExprSnapshot();
          render();
          return;
        }
        if (state.historyCursor > 0) {
          state.historyCursor -= 1;
          const item = state.history[state.historyCursor];
          if (item.snapshot) editor.restoreState(item.snapshot);
          else editor.loadFromString(item.expr, ATOMIC_TOKENS);
          syncExprSnapshot();
          state.justEvaluated = false;
          state.hasError = false;
          state.primeFactorsText = null;
          render();
        } else if (state.historyCursor === 0) {
          state.historyCursor = -1;
          editor.clear(false);
          syncExprSnapshot();
          render();
        }
        return;
      case "del":
        if (state.shiftActive) {
          handleAction("undo");
          return;
        }
        if (state.app === "BASE-N") {
          state.baseN.expr = state.baseN.expr.length > 1 ? state.baseN.expr.slice(0, -1) : "0";
          evaluateBaseN();
          return;
        }
        if (state.justEvaluated) {
          if (state.hasError && state.errorPos !== null) {
            state.justEvaluated = false;
            state.hasError = false;
            editor.jumpToEnginePos(state.errorPos);
          } else {
            editor.clear(true);
            state.subText = "";
            state.justEvaluated = false;
            state.hasError = false;
          }
        } else {
          editor.deleteBackward();
        }
        syncExprSnapshot();
        state.primeFactorsText = null;
        state.shiftActive = false;
        render();
        return;
      case "ac":
        state.overlay = null;
        if (state.app === "SETTINGS") state.app = "CALC";
        editor.clear(true);
        syncExprSnapshot();
        state.subText = "";
        state.primeFactorsText = null;
        state.justEvaluated = false;
        state.hasError = false;
        state.errorPos = null;
        state.shiftActive = false;
        state.alphaActive = false;
        state.hypActive = false;
        state.stoPending = false;
        state.historyCursor = -1;
        if (state.app === "BASE-N") { state.baseN.expr = "0"; state.baseN.value = 0; state.baseN.error = ""; }
        if (state.app === "STAT") {
          if (state.stat.input) state.stat.input = "";
          else { state.stat.data = []; state.stat.yData = []; state.stat.freq = []; }
        }
        if (state.app === "TABLE") {
          const keys = ["fExpr", "gExpr", "start", "end", "step"];
          state.table[keys[state.table.activeField]] = "";
        }
        render();
        return;
      case "sd":
        state.primeFactorsText = null;
        if (state.app === "CMPLX") {
          state.complexPolar = !state.complexPolar;
        } else if (state.app === "BASE-N") {
          const order = [10, 16, 2, 8];
          state.baseN.base = order[(order.indexOf(state.baseN.base) + 1) % order.length];
          state.baseN.expr = Core.formatInt32(state.baseN.value, state.baseN.base);
        } else if (state.shiftActive) {
          state.formatMode = "DMS";
          state.showFraction = false;
        } else {
          const idx = FORMAT_MODES.indexOf(state.formatMode);
          state.formatMode = FORMAT_MODES[(idx + 1) % FORMAT_MODES.length];
          state.showFraction = state.formatMode === "FRAC" || state.formatMode === "IMPR";
        }
        state.shiftActive = false;
        render();
        return;
      case "historytoggle":
        toggleDrawer(el.historyPanel, el.historyToggle);
        return;
      case "varstoggle":
        toggleDrawer(el.varsPanel, el.varsToggle);
        return;
      case "graphtoggle":
        toggleDrawer(el.graphPanel, el.graphToggle);
        return;
      case "qrtoggle":
        toggleDrawer(el.qrPanel, el.qrToggle);
        return;
      case "helptoggle":
        toggleDrawer(el.helpPanel, el.helpToggle);
        return;
      case "equals":
        doEquals(state.shiftActive);
        state.shiftActive = false;
        state.alphaActive = false;
        state.hypActive = false;
        return;
    }

    // Insertion actions
    const insertPayload = payload;
    if (state.app === "TABLE") {
      if (action === "digit") insertIntoTableField(insertPayload);
      else if (action === "ans" || action === "varx") insertIntoTableField("x");
      else if (action === "sin" || action === "cos" || action === "tan") {
        const fn = (state.shiftActive ? "a" : "") + action + (state.hypActive ? "h" : "") + "(";
        insertIntoTableField(fn);
      } else if (insertPayload) {
        insertIntoTableField(insertPayload);
      }
      state.shiftActive = false;
      state.alphaActive = false;
      render();
      return;
    }

    startFreshIfNeeded(isOperatorClass(action));

    switch (action) {
      case "digit":
        editor.insertChar(insertPayload);
        break;
      case "frac":
        if (state.shiftActive) {
          const cur = settingsStore.get().fractionMode;
          settingsStore.update({ fractionMode: cur === "MIXED" ? "IMPROPER" : "MIXED" });
          showToast(settingsStore.get().fractionMode);
        } else {
          editor.insertTemplate("frac");
        }
        break;
      case "vars":
        state.overlay = state.overlay === "VARS" ? null : "VARS";
        state.overlayIndex = 0;
        state.shiftActive = false;
        render();
        return;
      case "varx":
        if (state.shiftActive) {
          state.shiftActive = false;
          state.overlay = "FUNC";
          render();
          return;
        }
        editor.insertChar("x");
        break;
      case "integ":
        editor.insertTemplate(state.shiftActive ? "deriv" : "integ");
        break;
      case "sum":
        if (state.shiftActive) { handleAction("primefact"); return; }
        editor.insertTemplate("sum");
        break;
      case "sin":
        trigAction("sin");
        break;
      case "cos":
        trigAction("cos");
        break;
      case "tan":
        trigAction("tan");
        break;
      case "mrecall":
        editor.insertToken("M", "M");
        break;
      case "ans":
        editor.insertToken(state.shiftActive ? "PreAns" : "Ans", state.shiftActive ? "PreAns" : "Ans");
        break;
      case "tenpow": {
        const curText = editor.toEngineString();
        const needsOne = curText === "" || /[+\-×÷*/^(,]$/.test(curText);
        if (state.shiftActive) editor.insertChar("π");
        else editor.insertToken(needsOne ? "1×10^" : "×10^", needsOne ? "1×10^" : "×10^");
        break;
      }
      default:
        if (insertPayload) {
          if (ATOMIC_TOKENS.includes(insertPayload)) editor.insertToken(insertPayload, insertPayload);
          else editor.insertText(insertPayload);
        }
    }

    syncExprSnapshot();
    state.shiftActive = false;
    state.alphaActive = false;
    if (["sin", "cos", "tan"].includes(action)) state.hypActive = false;
    render();
  }

  /* -------------------------------------------------------------------------
     DOM Wiring & Tactile Keyboard Integration
     ------------------------------------------------------------------------- */

  function flashKeyButton(btn) {
    if (!btn) return;
    btn.classList.add("key-pressed");
    clearTimeout(btn._pressTimer);
    btn._pressTimer = setTimeout(() => btn.classList.remove("key-pressed"), 130);
  }

  function flashAction(action, digit) {
    const btn = [...document.querySelectorAll(".key")].find(
      (b) => b.dataset.action === action && (digit === undefined || b.dataset.digit === digit)
    );
    flashKeyButton(btn);
  }

  document.querySelectorAll(".key").forEach((btn) => {
    const action = btn.dataset.action;
    const insertText = btn.dataset.insert;
    const shiftInsert = btn.dataset.shiftInsert;
    const alphaInsert = btn.dataset.alphaInsert;
    const shiftAction = btn.dataset.shiftAction;

    btn.addEventListener("click", () => {
      btn.blur();
      if (wakeIfAsleep() && action === "ac") return;

      if (state.stoPending && alphaInsert !== undefined && /^[A-Fxy]$/.test(alphaInsert)) {
        storeToVariable(alphaInsert);
        return;
      }

      if (state.alphaActive && alphaInsert !== undefined && !["shift", "alpha", "ac", "del", "home", "catalog"].includes(action)) {
        if (state.app === "TABLE") {
          insertIntoTableField(alphaInsert);
          state.alphaActive = false;
          render();
          return;
        }
        startFreshIfNeeded(false);
        editor.insertText(alphaInsert);
        syncExprSnapshot();
        state.alphaActive = false;
        render();
        return;
      }

      if (action === "digit") {
        handleAction("digit", btn.dataset.digit);
        return;
      }

      if (action === "tenpow" && !state.shiftActive) {
        handleAction("tenpow");
        return;
      }

      if (insertText !== undefined) {
        if (state.app === "BASE-N" && state.baseN.base === 16 && ["recip", "pow2", "sqrt", "pow", "log"].includes(action)) {
          handleAction(action);
          return;
        }
        const text = state.shiftActive && shiftInsert !== undefined ? shiftInsert : insertText;
        if (state.app === "TABLE") {
          insertIntoTableField(text);
          state.shiftActive = false;
          render();
          return;
        }
        const treatAsOp =
          (!state.shiftActive && isOperatorClass(action)) ||
          (state.shiftActive && ["^3", "ˣ√(", " mod "].includes(shiftInsert));
        startFreshIfNeeded(treatAsOp);

        // Use structured 2D templates for roots/powers/abs in CALC/CMPLX when appropriate
        if (text === "sqrt(") editor.insertTemplate("sqrt");
        else if (text === "ˣ√(") editor.insertTemplate("nroot");
        else if (text === "^2") editor.insertTemplate("pow2");
        else if (text === "^3") editor.insertTemplate("pow3");
        else if (text === "^(-1)") editor.insertTemplate("recip");
        else if (text === "^") editor.insertTemplate("pow");
        else if (ATOMIC_TOKENS.includes(text)) editor.insertToken(text, text);
        else editor.insertText(text);

        syncExprSnapshot();
        state.shiftActive = false;
        render();
        return;
      }

      handleAction(action, state.shiftActive && shiftAction ? shiftAction : undefined);
    });
  });

  if (el.powerBtn) el.powerBtn.addEventListener("click", () => handleAction("power"));
  el.indApp.addEventListener("click", () => handleAction("home"));
  el.indMode.addEventListener("click", () => handleAction("mode"));
  el.indSd.addEventListener("click", () => handleAction("sd"));
  el.resultDisplay.addEventListener("click", () => copyCurrentResult());

  el.historyToggle.addEventListener("click", () => handleAction("historytoggle"));
  if (el.varsToggle) el.varsToggle.addEventListener("click", () => handleAction("varstoggle"));
  if (el.graphToggle) el.graphToggle.addEventListener("click", () => handleAction("graphtoggle"));
  if (el.qrToggle) el.qrToggle.addEventListener("click", () => handleAction("qrtoggle"));
  if (el.qrRefreshBtn) el.qrRefreshBtn.addEventListener("click", () => refreshQrPanel());
  if (el.qrCopyBtn) {
    el.qrCopyBtn.addEventListener("click", () => {
      const url = el.qrUrlText ? el.qrUrlText.value : refreshQrPanel();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => showToast("QR URL COPIED")).catch(() => {});
      } else {
        showToast("QR URL READY");
      }
    });
  }
  if (el.qrOpenHashBtn) {
    el.qrOpenHashBtn.addEventListener("click", () => {
      const url = el.qrUrlText ? el.qrUrlText.value : refreshQrPanel();
      const idx = url.indexOf("#");
      if (idx !== -1) loadFromQrHash(url.slice(idx));
    });
  }
  if (el.helpToggle) el.helpToggle.addEventListener("click", () => handleAction("helptoggle"));

  el.clearHistory.addEventListener("click", (e) => {
    e.stopPropagation();
    state.history = [];
    state.historyCursor = -1;
    savePersistentState();
    renderHistory();
  });

  if (el.clearVars) {
    el.clearVars.addEventListener("click", (e) => {
      e.stopPropagation();
      resetAllMemory("VARS");
      render();
      showToast("Vars Reset");
    });
  }

  document.querySelectorAll("[data-close-drawer]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.closeDrawer);
      if (target) target.classList.remove("open");
      [el.historyToggle, el.varsToggle, el.graphToggle, el.qrToggle, el.helpToggle].forEach((b) => b && b.classList.remove("active"));
    });
  });

  function copyCurrentResult() {
    const txt = el.resultDisplay.textContent.replace(/^=\s*/, "").trim();
    if (!txt || txt === "Math ERROR" || txt === "Syntax ERROR") return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => showToast("COPIED")).catch(() => {});
    } else {
      showToast("COPIED");
    }
  }

  function pasteText(raw) {
    if (!raw) return;
    const clean = raw
      .trim()
      .replace(/\*/g, "×")
      .replace(/\//g, "÷")
      .replace(/\bpi\b/gi, "π")
      .replace(/\s+/g, "");
    if (!clean) return;
    startFreshIfNeeded(false);
    editor.insertText(clean);
    syncExprSnapshot();
    render();
  }

  document.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;

    if (wakeIfAsleep() && e.key === "Escape") return;

    if (e.ctrlKey || e.metaKey) {
      const lk = e.key.toLowerCase();
      if (lk === "c") copyCurrentResult();
      else if (lk === "v" && navigator.clipboard && navigator.clipboard.readText) {
        e.preventDefault();
        navigator.clipboard.readText().then(pasteText).catch(() => {});
      } else if (lk === "z") {
        e.preventDefault();
        handleAction("undo");
      }
      return;
    }
    if (e.altKey) return;

    const k = e.key;

    if (k === "F1" || k === "?") { e.preventDefault(); handleAction("helptoggle"); return; }
    if (k === "F2") { e.preventDefault(); flashAction("shift"); handleAction("shift"); return; }
    if (k === "F3") { e.preventDefault(); flashAction("catalog"); handleAction("catalog"); return; }
    if (k === "F4") { e.preventDefault(); flashAction("home"); handleAction("home"); return; }
    if (k === "\\") { e.preventDefault(); flashAction("alpha"); handleAction("alpha"); return; }

    if (/^[0-9]$/.test(k)) {
      flashAction("digit", k);
      handleAction("digit", k);
      return;
    }

    if ((state.alphaActive || (state.app === "BASE-N" && state.baseN.base === 16)) && /^[a-fA-Fxyi]$/.test(k)) {
      if (state.app === "BASE-N" && state.baseN.base === 16 && /^[a-fA-F]$/.test(k)) {
        const hexBtns = { A: "recip", B: "pow2", C: "sqrt", D: "pow", E: "log", F: "hyp" };
        flashAction(hexBtns[k.toUpperCase()]);
        inputBaseNChar(k.toUpperCase());
        return;
      }
      if (state.alphaActive) {
        const ch = /^[a-fA-F]$/.test(k) ? k.toUpperCase() : k.toLowerCase();
        startFreshIfNeeded(false);
        editor.insertText(ch);
        syncExprSnapshot();
        state.alphaActive = false;
        render();
        return;
      }
    }

    const typingLiteralEq =
      k === "=" &&
      (state.overlay === "SOLVE" ||
        state.app === "SHEET" ||
        (state.app === "EQN" && state.eqn.type === "solver"));
    if (k === "Enter" || (k === "=" && !typingLiteralEq)) {
      e.preventDefault();
      flashAction("equals");
      handleAction("equals");
      return;
    }
    if (k === "Backspace") { e.preventDefault(); flashAction("del"); handleAction("del"); return; }
    if (k === "Escape") {
      if (el.helpPanel.classList.contains("open") || el.historyPanel.classList.contains("open") || el.varsPanel.classList.contains("open")) {
        [el.historyPanel, el.varsPanel, el.helpPanel].forEach((p) => p && p.classList.remove("open"));
        [el.historyToggle, el.varsToggle, el.graphToggle, el.qrToggle, el.helpToggle].forEach((b) => b && b.classList.remove("active"));
        return;
      }
      flashAction("ac");
      handleAction("ac");
      return;
    }
    if (k === "Delete") { flashAction("ac"); handleAction("ac"); return; }

    if (k === "ArrowLeft") { e.preventDefault(); flashAction("left"); if (e.shiftKey) state.shiftActive = true; handleAction("left"); return; }
    if (k === "ArrowRight") { e.preventDefault(); flashAction("right"); if (e.shiftKey) state.shiftActive = true; handleAction("right"); return; }
    if (k === "Home") { e.preventDefault(); flashAction("left"); state.shiftActive = true; handleAction("left"); return; }
    if (k === "End") { e.preventDefault(); flashAction("right"); state.shiftActive = true; handleAction("right"); return; }
    if (k === "ArrowUp") { e.preventDefault(); flashAction("up"); handleAction("up"); return; }
    if (k === "ArrowDown") { e.preventDefault(); flashAction("down"); handleAction("down"); return; }

    if (state.stoPending && /^[a-fA-FxyM]$/.test(k)) {
      const target = /^[a-fA-FM]$/.test(k) ? k.toUpperCase() : k.toLowerCase();
      storeToVariable(target);
      return;
    }

    if (state.overlay === "SOLVE" || state.overlay === "FUNC") {
      const targetObj = state.overlay === "SOLVE" ? state.solveState : null;
      if (k.length === 1 && /^[a-zA-Z0-9.=+\-*/^(),]$/.test(k)) {
        if (targetObj) {
          if (targetObj.activeField === 0) targetObj.expr += k;
          else if (targetObj.activeField === 2) targetObj.guess += k;
        } else {
          const fnKey = state.funcState.activeField === 0 ? "f" : "g";
          state.functions[fnKey] += k;
          savePersistentState();
        }
        render();
        return;
      }
    }

    if (state.overlay) {
      if (/^[a-fA-F]$/.test(k) && state.overlay === "HOME") {
        const idx = HOME_APPS.findIndex((a) => a.num === k.toUpperCase());
        if (idx >= 0) switchApp(HOME_APPS[idx].id);
      }
      return;
    }

    if (k === "." || k === "-") {
      if (state.app === "MATRIX" || state.app === "VECTOR") {
        const tgt = state.app === "MATRIX" ? state.matrix : state.vector;
        if (tgt.view === "EDIT") tgt.editInput += k;
        else tgt.expr += k;
        render();
        return;
      }
      if (state.app === "INEQ") { handleAction(k === "." ? "dot" : "sub"); return; }
    }

    if (state.app === "BASE-N" && !state.overlay) {
      if (["+", "-", "*", "/", "(", ")", " ", "#"].includes(k)) {
        state.baseN.expr = state.baseN.expr === "0" && k === "-" ? "-" : state.baseN.expr + k;
        render();
        return;
      }
      if (/^[a-zA-Z]$/.test(k) && (state.baseN.base !== 16 || !/^[a-fA-F]$/.test(k))) {
        state.baseN.expr = state.baseN.expr === "0" ? k.toUpperCase() : state.baseN.expr + k.toUpperCase();
        render();
        return;
      }
    }

    if (state.app === "SHEET" && !state.overlay) {
      if (k.length === 1 && /^[a-zA-Z0-9.=+\-*/^():$,]$/.test(k)) {
        state.sheet.input += k;
        render();
        return;
      }
    }

    if (state.app === "EQN" && state.eqn.type === "solver" && !state.overlay) {
      if (k.length === 1 && /^[a-zA-Z0-9.=+\-*/^(),]$/.test(k)) {
        const sv = state.solveState;
        if (sv.activeField === 0) sv.expr += k;
        else if (sv.activeField === 2) sv.guess += k;
        render();
        return;
      }
    }

    if ((state.app === "MATRIX" || state.app === "VECTOR") && !state.overlay) {
      const tgt = state.app === "MATRIX" ? state.matrix : state.vector;
      if (tgt.view === "CALC" && k.length === 1 && /^[a-zA-Z0-9.+\-*/^(),]$/.test(k)) {
        tgt.expr += k;
        render();
        return;
      }
    }

    if (k === ".") { flashAction("dot"); if (state.app === "EQN" || state.app === "STAT") { handleAction("dot"); } else if (state.app === "TABLE") { insertIntoTableField("."); render(); } else if (state.app !== "BASE-N") { startFreshIfNeeded(false); editor.insertChar("."); syncExprSnapshot(); state.shiftActive = false; render(); } return; }
    if (k === "-") { flashAction("sub"); if (state.app === "EQN" || state.app === "STAT" || state.app === "BASE-N") { handleAction("sub"); } else if (state.app === "TABLE") { insertIntoTableField("-"); render(); } else { startFreshIfNeeded(true); editor.insertChar("-"); syncExprSnapshot(); state.shiftActive = false; render(); } return; }

    if (k === "f" || k === "`") { flashAction("sd"); handleAction("sd"); return; }
    if (k === "m") { flashAction("mode"); handleAction("mode"); return; }
    if (k === "u") { handleAction("undo"); return; }

    if (!["CALC", "CMPLX", "TABLE"].includes(state.app)) return;

    if (k === "+") { flashAction("add"); if (state.app === "TABLE") { insertIntoTableField("+"); render(); } else { startFreshIfNeeded(true); editor.insertChar("+"); syncExprSnapshot(); state.shiftActive = false; render(); } return; }
    if (k === "*") { flashAction("mul"); if (state.app === "TABLE") { insertIntoTableField("×"); render(); } else { startFreshIfNeeded(true); editor.insertChar("×"); syncExprSnapshot(); state.shiftActive = false; render(); } return; }
    if (k === "/") { e.preventDefault(); flashAction("div"); if (state.app === "TABLE") { insertIntoTableField("÷"); render(); } else { startFreshIfNeeded(true); editor.insertChar("÷"); syncExprSnapshot(); state.shiftActive = false; render(); } return; }
    if (k === "^") { flashAction("pow"); if (state.app === "TABLE") { insertIntoTableField("^"); render(); } else { startFreshIfNeeded(true); editor.insertTemplate("pow"); syncExprSnapshot(); state.shiftActive = false; render(); } return; }
    if (k === "(") { flashAction("lparen"); if (state.app === "TABLE") { insertIntoTableField("("); render(); } else { startFreshIfNeeded(false); editor.insertChar("("); syncExprSnapshot(); state.shiftActive = false; render(); } return; }
    if (k === ")") {
      flashAction("rparen");
      if (state.app === "TABLE") {
        insertIntoTableField(")");
        render();
        return;
      }
      startFreshIfNeeded(false);
      const info = editor.activeRowInfo();
      let exitPow = false;
      if (info && info.parentNode && info.parentNode.kind === "pow" && info.row.items[0]?.ch === "(") {
        let depth = 0;
        for (const item of info.row.items) {
          if (item.kind === "char" && item.ch === "(") depth++;
          else if (item.kind === "char" && item.ch === ")") depth--;
          else if (item.kind === "token" && item.text.endsWith("(")) depth++;
        }
        if (depth === 1) exitPow = true;
      }
      editor.insertChar(")");
      if (exitPow) editor.moveRight();
      syncExprSnapshot();
      state.shiftActive = false;
      render();
      return;
    }
    if (k === ",") { startFreshIfNeeded(false); editor.insertChar(","); syncExprSnapshot(); state.shiftActive = false; render(); return; }
    if (k === "%") { flashAction("percent"); startFreshIfNeeded(true); editor.insertChar("%"); syncExprSnapshot(); state.shiftActive = false; render(); return; }
    if (k === "!") { flashAction("fact"); startFreshIfNeeded(true); editor.insertChar("!"); syncExprSnapshot(); state.shiftActive = false; render(); return; }

    const insertShortcut = (action, str, isOp = false, tpl = null) => {
      flashAction(action);
      if (state.app === "TABLE") { insertIntoTableField(str); render(); return; }
      startFreshIfNeeded(isOp);
      if (tpl) editor.insertTemplate(tpl);
      else if (ATOMIC_TOKENS.includes(str)) editor.insertToken(str, str);
      else editor.insertText(str);
      syncExprSnapshot();
      state.shiftActive = false;
      render();
    };

    switch (k) {
      case "s": flashAction("sin"); handleAction("sin"); return;
      case "S": flashAction("sin"); state.shiftActive = true; handleAction("sin"); return;
      case "c": flashAction("cos"); handleAction("cos"); return;
      case "C": flashAction("cos"); state.shiftActive = true; handleAction("cos"); return;
      case "t": flashAction("tan"); handleAction("tan"); return;
      case "T": flashAction("tan"); state.shiftActive = true; handleAction("tan"); return;
      case "h": flashAction("hyp"); handleAction("hyp"); return;
      case "l": insertShortcut("log", "log("); return;
      case "L": insertShortcut("log", "10^("); return;
      case "n": insertShortcut("ln", "ln("); return;
      case "N": insertShortcut("ln", "exp("); return;
      case "r": insertShortcut("sqrt", "sqrt(", false, "sqrt"); return;
      case "R": insertShortcut("sqrt", "cbrt("); return;
      case "q": insertShortcut("pow2", "^2", true, "pow2"); return;
      case "Q": insertShortcut("pow2", "^3", true, "pow3"); return;
      case "i":
        if (state.app === "CMPLX") insertShortcut("tan", "i");
        else insertShortcut("recip", "^(-1)", true, "recip");
        return;
      case "I": insertShortcut("recip", "^(-1)", true, "recip"); return;
      case "p": insertShortcut("const-pi", "π"); return;
      case "P": insertShortcut("rparen", "nPr("); return;
      case "e": insertShortcut("const-e", "e"); return;
      case "E": flashAction("tenpow"); handleAction("tenpow"); return;
      case "a": flashAction("ans"); handleAction("ans"); return;
      case "A": insertShortcut("recip", "abs("); return;
      case "x": insertShortcut("varx", "x"); return;
      case "y": insertShortcut("cos", "y"); return;
      case "M": flashAction("mplus"); handleAction("mplus"); return;
    }
  });

  document.addEventListener("paste", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const text = e.clipboardData && e.clipboardData.getData("text");
    if (text) {
      e.preventDefault();
      pasteText(text);
    }
  });

  /* Compatibility shims for CalcEngine / ComplexEngine / Solvers */
  const CalcEngineCompat = {
    evaluate: (src, c) => Core.evaluateReal(src, c || ctx()).value,
    evaluateRich: (src, c) => Core.evaluateReal(src, c || ctx()),
    tokenize: Core.tokenize,
    PHYS_CONSTS: Core.PHYS_CONSTS,
  };
  const ComplexEngineCompat = {
    evaluate: (src, c) => Core.evaluateComplex(src, c || ctx()),
    format: (z, polar, angleMode) => Core.formatComplex(z, { angleMode }, polar).plain,
    abs: (z) => z.abs(),
    argRad: (z) => z.argRad(),
  };

  /* Initial boot */
  loadPersistentState();
  loadFromQrHash();
  if (typeof global.addEventListener === "function") {
    global.addEventListener("hashchange", () => loadFromQrHash());
  }
  renderHistory();
  render();
  resetIdleTimer();

  global.CalcEngine = CalcEngineCompat;
  global.ComplexEngine = ComplexEngineCompat;
  global.Solvers = Solvers;
  global.state = state;
  global.editor = editor;
  global.settingsStore = settingsStore;
  global.ctx = ctx;
  global.handleAction = handleAction;
  global.graphCtrl = graphCtrl;
  global.loadFromQrHash = loadFromQrHash;
  global.formatNumber = (x) => Core.formatNumber(x, settingsStore.get()).html;
})(typeof globalThis !== "undefined" ? globalThis : window);
