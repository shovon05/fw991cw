# 🧮 fw991cw

> A full-fidelity, offline-capable web software recreation of the **fx-991CW** scientific calculator — featuring exact rational/symbolic math, 2D Natural Textbook Display, all 15 HOME apps, an interactive on-screen Graph Plotter, and offline QR sharing.

[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla%20UMD-yellow.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Tests](https://img.shields.io/badge/Tests-45%2B47%20Passing-brightgreen.svg)](package.json)
[![Lint](https://img.shields.io/badge/ESLint-0%20Errors-brightgreen.svg)](eslint.config.mjs)

---

## Overview

**fw991cw** separates a pure mathematical computation engine (`engine/`, `apps/`, `graph/`) from a modular browser UI (`ui/`, `index.html`, `style.css`) with zero build steps and zero external CDN dependencies:

- **Exact & High-Precision Engine**: `BigInt` exact rationals, 28-digit `BigDecimal`, symbolic surd/$\pi$ exact forms (`ExactValue`), 32-bit two's complement Base-N logic, exact rectangular/polar complex arithmetic, Gauss-Kronrod G7-K15 integration, Richardson-extrapolated derivatives, and Newton+bracketing `SOLVE`.
- **Natural Textbook Display & 2D Editor (`ui/editor2d.js`)**: Structured 2D cursor navigation inside fractions, roots, exponents, absolute value, derivatives, integrals, and $\sum$, plus full UNDO/REDO history and error cursor jump.
- **15 HOME Applications**:
  1. **Calculate (`CALC`)** — Real arithmetic, exact fractions/surds/$\pi$, SI scientific constants (30), unit conversions (36), prime factorization, `Pol`/`Rec`, combinatorics, stored `f(x)`/`g(x)`, `SOLVE`.
  2. **Complex (`CMPLX`)** — Exact rectangular $(a+bi)$ and polar $(r\angle\theta)$, `arg`, `conj`, `Re`, `Im`, $e^{i\theta}$, complex roots.
  3. **Base-N (`BASE-N`)** — 32-bit signed `DEC`, `HEX`, `BIN`, `OCT` arithmetic + `AND`, `OR`, `XOR`, `XNOR`, `NOT`, `NEG`, and base prefixes (`d#`, `h#`, `b#`, `o#`).
  4. **Equation (`EQN`)** — Exact/complex polynomial solver (degrees 2–4), exact rational linear systems ($2\times 2$ to $4\times 4$), numerical `Solver`, and `"→Graph"`.
  5. **Table (`TABLE`)** — Tabulate $f(x)$ and $g(x)$, link stored `f/g` memory, export CSV, and `"→Graph"`.
  6. **Statistics (`STAT`)** — Weighted `Freq` 1-var and 2-var stats, 7 regressions (linear, quadratic, cubic, logarithmic, exponential, power, inverse) with $r$/$R^2$/predictions, Normal/Binomial/Poisson/$t$/$\chi^2$ distributions, SVG histograms/scatter/boxplots, and `"→Graph"`.
  7. **Matrix (`MATRIX`)** — Up to $4\times 4$ `MatA–MatD` & `MatAns`, arithmetic, transpose, exact `Determinant`, `Inverse`, `Identity`.
  8. **Vector (`VECTOR`)** — 2D/3D `VctA–VctD` & `VctAns`, `Dot`, `Cross`, `Abs`, `Angle`, `UnitV`.
  9. **Inequality (`INEQ`)** — Polynomial inequalities degrees 2–4 (`<`, `≤`, `>`, `≥`) with interval solutions.
  10. **Ratio (`RATIO`)** — Solve $a:b = c:d$ proportions for `x`.
  11. **Spreadsheet (`SHEET`)** — $5\times 45$ grid (170-item cap), `$A$1`/relative formulas, circular detection, fill down/right, `Sum`/`Mean`/`Min`/`Max` ranges, `f(x)`/`g(x)`, copy/paste.
  12. **Math Box (`MATHBOX`)** — Adjustable dice roll and coin toss probability simulations with frequency tables and bar charts.
  13. **Graph (`GRAPH`, extension beyond hardware)** — Offline canvas + SVG plotter supporting $y=f(x)$, parametric $x(t),y(t)$, polar $r(\theta)$, implicit $f(x,y)=g$, inequalities, piecewise `{cond: expr}`, stat scatter/regression overlays, asymptote discontinuity splitting, pan/zoom/trace, roots/extrema/y-int/intersections/tangent/integral shading, PNG & SVG export.
  14. **Settings (`SETTINGS`)** — Angle unit (`DEG`/`RAD`/`GRAD`), `Fix`/`Sci`/`Norm1`/`Norm2`, SI ENG symbols, digit separators, Mixed/Improper fractions, Decimal mark, complex display, `f(x)`/`g(x)` display, auto power-off, memory reset.
  15. **Verify Sim (`AUTH`)** — Clearly labeled educational simulation of the verification screen.
- **Offline QR Web Share**: Generates a scannable ISO/IEC 18004 QR SVG encoding `#qr=<payload>` that reproduces the expression, table, statistics, or graph upon opening the URL.

See [docs/DIFFERENCES.md](docs/DIFFERENCES.md) for intentional deviations from Casio hardware.

---

## 🚀 How to Run

No build step is required. Open `index.html` directly or serve locally with any static HTTP server:

```bash
python3 -m http.server 8000
# Open http://localhost:8000
```

Simulate standby power with the `⏻` button or test QR sharing via the `⌗` button.

---

## 🧪 One-Command Test & Lint

```bash
npm install
npm test
npm run lint
```

`npm test` runs in one command across:
- `tests/engine.test.js` (45 UI & engine integration checks)
- `tests/engine/*.test.js` (unit tests with reference values for rationals, 28-digit decimals, exact surds, complex numbers, Base-N, Gauss-Kronrod integration, derivatives, SOLVE, formatter, and settings)
- `tests/ui/*.test.js` (Editor2D 2D tree navigation, Natural Textbook Display, HOME menu, Settings, power standby)
- `tests/apps/*.test.js` (end-to-end UI tests for Calculate scientific/tools, Complex/Base-N/Matrix/Vector/Inequality, Equation/Table, Statistics/Distributions/Plots, Spreadsheet/Math Box, QR URL round-trip, Verify Sim, and all 15 HOME apps)
- `tests/graph/*.test.js` (asymptote splitting, piecewise/polar/parametric/implicit/inequality sampling, root/extrema/intersection/tangent/integral analysis, cross-app links, SVG/PNG export)

---

## ⌨️ Complete Keyboard Map

| Key | Calculator Action | Notes |
|---|---|---|
| `0–9`, `.` | Digits & decimal | Works in expressions, tables, cells |
| `+`, `-`, `*`, `/`, `^` | Operators ($+$, $-$, $\times$, $\div$, $x^y$) | Continues from `Ans` when starting expression |
| `(`, `)`, `,`, `%`, `!`, `=` | Grouping, separator, postfix, equation `=` | `=` evaluates in CALC; types literal `=` in SOLVE/SHEET |
| `Enter` | **EXE** | Evaluates expression / commits cell / advances solver |
| `Backspace` | **DEL** | Smart atomic token delete |
| `Escape` / `Delete` | **AC** | Closes overlay or clears screen |
| `←` `→` `↑` `↓` `Home` `End` | Cursor / 2D Navigation / History | Moves inside fractions, roots, matrices, menus |
| `s` / `S` | `sin(` / `sin⁻¹(` | `c`/`C` (`cos`), `t`/`T` (`tan`), `h` (`HYP`) |
| `l` / `L` | `log(` / `10^(` | `n`/`N` (`ln(` / `exp(`) |
| `r` / `R` | `√(` / `∛(` | `q`/`Q` (`x²` / `x³`) |
| `i` / `I` | `x⁻¹` (or `i` in `CMPLX`) | `P` (`nPr(`) |
| `p`, `e`, `E` | `π`, `e`, `×10^` | Constants & scientific exponent |
| `a`, `A`, `M` | `Ans`, `abs(`, `M+` | `x`, `y` insert variables `x`, `y` |
| `m`, `f` / `` ` `` | Angle Mode / `FORMAT` (`S⇔D`) | Cycles `DEG/RAD/GRAD` and display formats |
| `F2`, `\`, `F3`, `F4` | `SHIFT`, `ALPHA`, `CATALOG`, `HOME` | Modifiers & menus |
| `Ctrl/⌘+C`, `Ctrl/⌘+V` | Copy result / Paste expression | System clipboard integration |
| `?` / `F1` | Keyboard Shortcuts drawer | Toggle quick reference |

---

## 📁 Project Structure

```text
fw991cw/
├── index.html             # Calculator shell, LCD, keypad, side drawers
├── style.css              # Hardware chassis, 4-level LCD, 2D display, responsive layout
├── engine/                # Pure calculation kernel (Rational, BigDecimal, ExactValue, Complex, Base-N, Parser, Numerical, Formatter, Settings)
├── apps/                  # App logic modules (ratio, matrix, vector, inequality, equation, table, statistics, spreadsheet, mathbox)
├── graph/                 # Pure graph sampler, numerical analyzer, canvas/SVG renderer
├── ui/                    # Editor2D, menus registry, graph drawer controller, QR encoder, main UI controller
├── docs/DIFFERENCES.md    # Deviations & enhancements vs real hardware
├── tests/                 # One-command full unit + JSDOM UI + graph test suite
├── FEATURE_CHECKLIST.md   # 167-item tracked feature matrix
├── PLAN.md                # Architecture & implementation plan
└── package.json           # Scripts: npm test, npm run lint
```

---

## ⚠️ Disclaimer

Independent open-source educational simulator. Not affiliated with, sponsored by, or endorsed by CASIO Computer Co., Ltd.
"CASIO", "fx-991CW", and "CLASSWIZ" are trademarks of their respective owners, referenced strictly for descriptive purposes.
