(function (global) {
  "use strict";

  // App registry for the icon-based HOME menu (preserves 1..6 compatibility + full suite)
  const HOME_APPS = [
    {
      id: "CALC",
      num: "1",
      title: "Calculate",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/></svg>',
    },
    {
      id: "CMPLX",
      num: "2",
      title: "Complex",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 18h16M7 20V4"/><path d="M7 18l9-9" stroke-dasharray="2 2"/><circle cx="16" cy="9" r="2"/></svg>',
    },
    {
      id: "BASE-N",
      num: "3",
      title: "Base-N",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 7h4v10H5zM13 7l3 0 0 10M13 17h6"/></svg>',
    },
    {
      id: "EQN",
      num: "4",
      title: "Equation",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 17c4-10 12-10 16 0"/><path d="M3 12h18"/></svg>',
    },
    {
      id: "TABLE",
      num: "5",
      title: "Table",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/></svg>',
    },
    {
      id: "STAT",
      num: "6",
      title: "Statistics",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h16M7 20v-6M12 20V8M17 20v-10"/></svg>',
    },
    {
      id: "MATRIX",
      num: "7",
      title: "Matrix",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 4H4v16h3M17 4h3v16h-3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/><circle cx="15" cy="15" r="1"/></svg>',
    },
    {
      id: "VECTOR",
      num: "8",
      title: "Vector",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 19L19 5M19 5h-6M19 5v6"/></svg>',
    },
    {
      id: "INEQ",
      num: "9",
      title: "Inequality",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 6L7 12l10 6M7 19h10"/></svg>',
    },
    {
      id: "RATIO",
      num: "A",
      title: "Ratio",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="1.5"/><circle cx="12" cy="16" r="1.5"/><path d="M4 12h4M16 12h4"/></svg>',
    },
    {
      id: "SHEET",
      num: "B",
      title: "Spreadsheet",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 9h18M3 14h18M9 4v16M15 4v16"/></svg>',
    },
    {
      id: "MATHBOX",
      num: "C",
      title: "Math Box",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="9" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="9" cy="15" r="1.2"/><circle cx="15" cy="15" r="1.2"/></svg>',
    },
    {
      id: "GRAPH",
      num: "D",
      title: "Graph",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12h18M12 3v18"/><path d="M4 17c3-10 5-10 8 0s5 10 8 0"/></svg>',
    },
    {
      id: "SETTINGS",
      num: "E",
      title: "Settings",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>',
    },
    {
      id: "AUTH",
      num: "F",
      title: "Verify Sim",
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l8 4v5c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V7l8-4z"/><path d="M9 12l2 2 4-4"/></svg>',
    },
  ];

  function buildCatalogItems(app, physConsts, unitConversions, category = "ALL") {
    const baseFuncs = [
      { label: "∫(expr, a, b)", template: "integ", insert: "integ(", hint: "Definite integral", cat: "FUNC" },
      { label: "d/dx(expr, a)", template: "deriv", insert: "deriv(", hint: "Derivative at x=a", cat: "FUNC" },
      { label: "Σ(expr, a, b)", template: "sum", insert: "sum(", hint: "Summation over x", cat: "FUNC" },
      { label: "f(x) memory", insert: "f(", hint: "Call stored f(x)", cat: "FUNC" },
      { label: "g(x) memory", insert: "g(", hint: "Call stored g(x)", cat: "FUNC" },
      { label: "logₐ(b)", insert: "log(", hint: "log(base, val)", cat: "FUNC" },
      { label: "nCr(n, r)", insert: "nCr(", hint: "Combinations", cat: "FUNC" },
      { label: "nPr(n, r)", insert: "nPr(", hint: "Permutations", cat: "FUNC" },
      { label: "gcd(a, b)", insert: "gcd(", hint: "Greatest common divisor", cat: "FUNC" },
      { label: "lcm(a, b)", insert: "lcm(", hint: "Least common multiple", cat: "FUNC" },
      { label: "mod(a, b)", insert: "mod(", hint: "Euclidean remainder", cat: "FUNC" },
      { label: "Pol(x, y)", insert: "Pol(", hint: "Rect → Polar", cat: "FUNC" },
      { label: "Rec(r, θ)", insert: "Rec(", hint: "Polar → Rect", cat: "FUNC" },
      { label: "Rnd(x)", insert: "Rnd(", hint: "Round to display format", cat: "FUNC" },
      { label: "round(x, d)", insert: "round(", hint: "Round to d decimals", cat: "FUNC" },
      { label: "floor(x)", insert: "floor(", hint: "Floor integer", cat: "FUNC" },
      { label: "ceil(x)", insert: "ceil(", hint: "Ceiling integer", cat: "FUNC" },
      { label: "Ran#", insert: "Ran#", hint: "Random [0, 1)", cat: "FUNC" },
      { label: "RanInt#(a, b)", insert: "RanInt(", hint: "Random integer", cat: "FUNC" },
      { label: "Prime Factor", action: "primefact", hint: "Factorize result", cat: "TOOLS" },
      { label: "SOLVE (eq)", action: "opensolve", hint: "Numerical equation solver", cat: "TOOLS" },
      { label: "Define f(x)/g(x)", action: "openfunc", hint: "Edit function memory", cat: "TOOLS" },
      { label: "Plot in Graph", action: "sendtograph", hint: "Send expr/f(x) to Graph", cat: "TOOLS" },
      { label: "QR Code View", action: "openqr", hint: "Generate shareable QR URL", cat: "TOOLS" },
    ];

    const cmplxItems = [
      { label: "i (imag unit)", insert: "i", hint: "√(-1)", cat: "FUNC" },
      { label: "∠ (polar angle)", insert: "∠", hint: "r∠θ entry", cat: "FUNC" },
      { label: "arg(z)", insert: "arg(", hint: "Argument angle", cat: "FUNC" },
      { label: "conj(z)", insert: "conj(", hint: "Complex conjugate", cat: "FUNC" },
      { label: "Re(z)", insert: "Re(", hint: "Real part", cat: "FUNC" },
      { label: "Im(z)", insert: "Im(", hint: "Imaginary part", cat: "FUNC" },
      { label: "abs(z)", insert: "abs(", hint: "Modulus |z|", cat: "FUNC" },
    ];

    const baseNItems = [
      { label: "AND", insert: " AND ", hint: "Bitwise AND", cat: "FUNC" },
      { label: "OR", insert: " OR ", hint: "Bitwise OR", cat: "FUNC" },
      { label: "XOR", insert: " XOR ", hint: "Bitwise XOR", cat: "FUNC" },
      { label: "XNOR", insert: " XNOR ", hint: "Bitwise XNOR", cat: "FUNC" },
      { label: "NOT", insert: "NOT ", hint: "Bitwise NOT", cat: "FUNC" },
      { label: "NEG", insert: "NEG ", hint: "Two's complement", cat: "FUNC" },
      { label: "d# (Dec)", insert: "d#", hint: "Decimal prefix", cat: "FUNC" },
      { label: "h# (Hex)", insert: "h#", hint: "Hex prefix", cat: "FUNC" },
      { label: "b# (Bin)", insert: "b#", hint: "Binary prefix", cat: "FUNC" },
      { label: "o# (Oct)", insert: "o#", hint: "Octal prefix", cat: "FUNC" },
    ];

    const constItems = (physConsts || []).map((c) => ({
      label: `${c.symbol} (${c.name})`,
      insert: String(c.value).replace(/e([+-]?\d+)/i, "×10^$1"),
      hint: c.unit,
      cat: "CONST",
    }));

    const convItems = (unitConversions || []).map((u) => ({
      label: `${u.from} → ${u.to}`,
      conversionId: u.id,
      hint: u.cat,
      cat: "CONV",
    }));

    const matrixItems = [
      { label: "MatA", insert: "MatA", hint: "Matrix A", cat: "FUNC" },
      { label: "MatB", insert: "MatB", hint: "Matrix B", cat: "FUNC" },
      { label: "MatC", insert: "MatC", hint: "Matrix C", cat: "FUNC" },
      { label: "MatD", insert: "MatD", hint: "Matrix D", cat: "FUNC" },
      { label: "MatAns", insert: "MatAns", hint: "Last matrix", cat: "FUNC" },
      { label: "Det(Mat)", insert: "Det(", hint: "Determinant", cat: "FUNC" },
      { label: "Trn(Mat)", insert: "Trn(", hint: "Transpose", cat: "FUNC" },
      { label: "Identity(n)", insert: "Identity(", hint: "Identity matrix", cat: "FUNC" },
    ];

    const vectorItems = [
      { label: "VctA", insert: "VctA", hint: "Vector A", cat: "FUNC" },
      { label: "VctB", insert: "VctB", hint: "Vector B", cat: "FUNC" },
      { label: "VctC", insert: "VctC", hint: "Vector C", cat: "FUNC" },
      { label: "VctD", insert: "VctD", hint: "Vector D", cat: "FUNC" },
      { label: "VctAns", insert: "VctAns", hint: "Last vector", cat: "FUNC" },
      { label: "Dot(u, v)", insert: "Dot(", hint: "Dot product", cat: "FUNC" },
      { label: "Cross(u, v)", insert: "Cross(", hint: "Cross product", cat: "FUNC" },
      { label: "Angle(u, v)", insert: "Angle(", hint: "Angle between vectors", cat: "FUNC" },
      { label: "UnitV(u)", insert: "UnitV(", hint: "Unit vector", cat: "FUNC" },
      { label: "Abs(u)", insert: "Abs(", hint: "Vector norm", cat: "FUNC" },
    ];

    let all;
    if (app === "BASE-N") all = [...baseNItems, ...baseFuncs.slice(0, 3)];
    else if (app === "MATRIX") all = matrixItems;
    else if (app === "VECTOR") all = vectorItems;
    else if (app === "CMPLX") all = [...cmplxItems, ...baseFuncs, ...constItems];
    else all = [...baseFuncs, ...cmplxItems.slice(2), ...constItems, ...convItems];

    if (!category || category === "ALL") return all;
    return all.filter((item) => item.cat === category);
  }

  const SETTINGS_MENU_SCHEMA = [
    { key: "angleMode", label: "Angle Unit", type: "cycle", options: ["DEG", "RAD", "GRAD"] },
    { key: "numberFormat", label: "Number Format", type: "cycle", options: ["NORM1", "NORM2", "FIX", "SCI"] },
    { key: "fixDigits", label: "Fix Digits", type: "int", min: 0, max: 9 },
    { key: "sciDigits", label: "Sci Digits", type: "int", min: 1, max: 10 },
    { key: "engSymbol", label: "ENG Symbol", type: "bool" },
    { key: "fractionMode", label: "Fraction Result", type: "cycle", options: ["MIXED", "IMPROPER"] },
    { key: "complexFormat", label: "Complex Result", type: "cycle", options: ["RECT", "POLAR"] },
    { key: "digitSeparator", label: "Digit Separator", type: "bool" },
    { key: "autoPowerOffMinutes", label: "Auto Power Off", type: "cycle", options: [10, 60, 0] },
    { key: "resetMemory", label: "Reset All Memory", type: "action" },
  ];

  const api = {
    HOME_APPS,
    buildCatalogItems,
    SETTINGS_MENU_SCHEMA,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.UiMenus = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
