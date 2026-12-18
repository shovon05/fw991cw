# PLAN.md — fx-991CW Full-Fidelity Recreation + Graphing

> Owner: shovon05 · Repo: `fw991cw`
> This file is the single source of truth for HOW the project is built.
> `FEATURE_CHECKLIST.md` is the single source of truth for WHAT is done.
> Update both continuously. Never mark anything done that is not working end to end.

---

## 1. Goal

Turn this repository into a software recreation of the Casio fx-991CW (ClassWiz CW)
scientific calculator in which **every feature is genuinely functional**, plus a
complete **on-screen graph plotting** module (the physical calculator cannot plot
on its own screen; this project must).

Non-goals / legal note: do not copy Casio logos, product photos, manuals, or other
trademarked assets. This is an original educational simulator. Behavior and
feature set may mirror the real device; artwork and branding must be original.

## 2. Ground rules (apply to every phase)

1. **No stubs.** No placeholders, no "coming soon", no hard-coded or fake results.
   If something cannot be done exactly, implement the closest correct behavior and
   record the difference in `DIFFERENCES.md`.
2. **Exact where the real device is exact.** Fractions, roots and pi expressions
   must stay exact until the user asks for a decimal (S<>D toggle).
3. **Engine and UI are separate.** The calculation engine must run with zero UI
   code so it can be unit-tested headlessly.
4. **Test everything.** Each feature gets automated tests with known reference
   values plus edge cases. A feature is not done until its test exists and passes.
5. **Run the app.** After each phase, launch the app/preview and exercise the
   features manually. "It compiles" is not a finish line.
6. **Continue the existing stack.** Do not switch frameworks unless the existing
   code is unusable; if so, write the reason in this file first.
7. **Small, logical commits** with clear messages. Keep lint/format passing.
8. **Make decisions yourself.** Do not stop to ask questions; choose sensibly and
   document the choice in section 12 (Decision Log).

## 3. Step 0 — Recon (must be completed before any feature code)

Fill this section in after reading the whole repo:

- Detected language / framework / build tool: Vanilla HTML5, CSS3, and modern JavaScript (ES2024/ES2025); zero frameworks, zero runtime dependencies, zero build step (static site).
- Package manager / test runner / linter: `npm` (`package.json`), `node tests/engine.test.js` (`npm test`) with `jsdom` `^24.1.0`, `eslint` `^10.17.0` (`npm run lint`, added in Phase 0).
- Existing UI components or code worth keeping:
  - `index.html`: 5-column CW keypad layout with `data-action` / `data-insert` / `data-shift-insert` / `data-alpha-insert` attributes, LCD screen structure (`screen-indicators`, `screenMain`, `lcdOverlay`, `lcdToast`), and side drawers (History, Variables & Memory, Keyboard Shortcuts). Note: top bezel currently contains trademarked `"CASIO"` / `"CLASSWIZ"` text which must be replaced with original simulator branding per Section 1.
  - `style.css`: Matte hardware styling, monochrome LCD scanlines, tactile key styling, SHIFT/ALPHA legend highlighting, `.frac` stacked fraction CSS, responsive drawer rules, `prefers-reduced-motion`.
  - `script.js`: Baseline `CalcEngine`, `ComplexEngine`, `Solvers`, formatting functions, `ATOMIC_TOKENS`, `CATALOG_ITEMS`, keyboard shortcuts, clipboard paste/copy, and `localStorage` persistence (useful baseline reference, though monolithic and needing separation into `/engine`, `/apps`, `/graph`, `/ui`).
- Existing tests: `tests/engine.test.js` — 45 headless `jsdom` tests (45/45 passing after `npm install`) covering basic arithmetic, operator precedence, implicit multiplication, basic trig/modes, memory/vars, S<>D fraction/ENG/DMS/simple surds, basic `integ`/`deriv`/`sum`, basic `CMPLX`/`BASE-N`/`EQN`/`TABLE`/`STAT`, and keyboard shortcuts.
- How to run the app locally: Open `index.html` directly in a browser (`open index.html`), or serve statically with `python3 -m http.server 8000` (or `npx serve`) and visit `http://localhost:8000`.
- Gaps / problems found in the current code:
  1. **Monolithic coupling**: All logic (`CalcEngine`, `ComplexEngine`, `Solvers`, formatting, state, DOM rendering, keyboard handling) lives in a single 2,750-line `script.js`; engine code calls UI formatting helpers (`formatPlainNumber`).
  2. **Lack of exact arithmetic**: No `BigInt` arbitrary-precision rationals, no true symbolic `sqrt`/`pi` AST algebra/simplification, no 15+-digit internal high-precision decimal engine, and no exact complex numbers (`toFraction` and `toExactSymbolic` only guess from IEEE-754 floats).
  3. **Flat string editor instead of 2D AST**: No structured 2D expression tree (stacked fractions, radicals, powers, integrals, sigma, matrices), no cursor jump to error position, no `Stack ERROR` or `Argument ERROR`, no UNDO or multi-replay.
  4. **Missing settings & display modes**: Missing `Fix`, `Sci`, `Norm 1`/`Norm 2`, engineering SI symbols (`k`, `M`, `G`, `m`, `µ`, `n`, `p`, ...), improper/mixed setting, digit separator, auto power-off simulation, full Memory Reset, and strict 10+2 display rules.
  5. **Incomplete functions & tools (B–D)**: Missing Ratio (`a:b=c:x`), `Rnd`, prime factorization display, adaptive Gauss-Kronrod integration (currently fixed n=128 Simpson), dedicated `x` key, full CODATA constants & unit conversions, `f(x)`/`g(x)` function memory, SOLVE (Newton + bracketing), and context-sensitive CATALOG.
  6. **Incomplete Advanced Calculate (E)**: Base-N lacks arithmetic (`+ - * /`), logical operators (`AND`, `OR`, `XOR`, `XNOR`, `NOT`, `NEG`), and full 32-bit two's-complement support; Matrix, Vector, and Inequality modes are completely absent.
  7. **Incomplete / missing Apps (F–J)**: Equation lacks 4-unknown linear systems, degree-4 polynomials, exact root output, and Solver app; Table lacks `f(x)`/`g(x)` memory link and export; Statistics lacks frequency column, 2-var stats, all 7 regressions + correlation/prediction, distributions (Normal, Binomial, Poisson, etc.), and plots; Spreadsheet and Math Box apps are completely absent.
  8. **Missing Graph & Connectivity (K–L)**: No graphing module, no QR code generation/web-view reproduction, no Authenticity check screen.
  9. **Branding**: `index.html` uses trademarked `"CASIO"` / `"CLASSWIZ"` labels in the bezel; must be replaced with original simulator branding.

## 4. Target architecture

Adapt folder names to the detected stack, but keep these layers separate:

```
/engine            pure calculation logic (no UI)
  /numbers         exact rational, big-decimal, symbolic sqrt/pi terms, complex
  /parser          tokenizer, parser -> AST (implicit multiplication, precedence)
  /evaluator       AST evaluation, function library, error types
  /format          number formatting (Fix/Sci/Norm/Eng, fractions, DMS, exact/decimal)
  /settings        angle unit, number format, display options, persistence
/apps              one module per calculator app
  calculate/  statistics/  table/  equation/  spreadsheet/  mathbox/
/graph             plotting module (own renderer, analysis tools, export, QR)
/ui                display, 2D expression editor, keypad, home menu, themes
/tests             unit + integration tests (mirror the folder layout above)
/docs              extra docs (DIFFERENCES.md, key map, screenshots)
```

## 5. Engine design

### 5.1 Number system
- **Exact rational** arithmetic using arbitrary-size integers (fractions never
  lose precision).
- **Symbolic terms** for sqrt and pi expressions (e.g. `2√3`, `3π/4`, `√2/2`),
  with simplification (extract perfect squares, reduce fractions).
- **High-precision decimal** evaluation with at least 15 internal significant
  digits; the display shows 10 digits + 2-digit exponent like the real device.
- **Complex numbers** (rectangular and polar), both exact and decimal.
- Integer-only domains for Base-N with correct two's-complement behavior.

### 5.2 Parser and evaluator
- Tokenizer + parser producing an AST; correct operator precedence and
  associativity; implicit multiplication (`2π`, `3(4+1)`, `2sin30`).
- Function library: trig/inverse trig/hyperbolic/inverse hyperbolic, logs
  (ln, log, log base b), powers/roots, abs, factorial, nPr, nCr, Pol/Rec, Rnd,
  Ran#, RanInt#, sigma, d/dx, definite integral, prime factorization, GCD/LCM
  if supported, percent, ratio solving.
- Variables A–F, x, y, M, Ans, function memory f(x)/g(x).
- Real-device style errors: `Math ERROR`, `Syntax ERROR`, `Stack ERROR`,
  `Argument ERROR`, with the cursor jumping to the error position.

### 5.3 Numerical methods (must be accurate)
- Integration: adaptive Gauss-Kronrod (or equivalent) with error control.
- Differentiation: high-order central differences with step control.
- SOLVE: Newton with bracketing fallback and user initial guess.
- Polynomial roots up to degree 4 (closed form / robust numeric, complex roots).
- Linear systems up to 4 unknowns (exact rational when possible).
- Regression: linear, quadratic, cubic, logarithmic, exponential, power, inverse.

### 5.4 Formatting
Fix / Sci / Norm1 / Norm2, engineering notation and symbols, digit separator,
improper vs mixed fractions, fraction<->decimal, DMS<->decimal, exact<->decimal.

## 6. Display and editor design

- Custom **2D expression editor**: expressions are a tree of nodes
  (fraction, radical, power, subscript, integral, sigma, matrix, bracket).
  The cursor moves through the structure with arrow keys exactly like a
  textbook-style calculator. Insert, delete, replay and edit history.
- Dot-matrix style display with a 4-level shade (current input position darker).
- Icon-based HOME menu with arrow-key navigation.
- SHIFT / ALPHA key layers, full physical-keyboard mapping, on-screen keypad.
- Responsive for desktop and mobile; keyboard accessible.
- Persisted state (variables, settings, spreadsheet, stat data) with a Reset
  action that simulates Memory Reset.

## 7. App modules

| App | Scope |
|---|---|
| Calculate | all general calculation, base-n, complex, matrix, vector, inequality, constants, unit conversion, SOLVE, CATALOG, variables |
| Statistics | list editor, 1-var and 2-var stats, regressions, distributions, stat plots |
| Table | value tables for f(x) and g(x), start/end/step |
| Equation / Func | simultaneous equations (2–4), polynomial equations (2–4), Solver |
| Spreadsheet | 5 columns x 45 rows (max 170 items), formulas, recursion, ranges |
| Math Box | dice roll and coin toss simulations with frequency tables and charts |
| Graph (extra) | everything in section 8 |

## 8. Graph module design

- Own renderer (Canvas/WebGL or the platform equivalent) reusing the engine's
  parser/evaluator so graph and calculator never disagree.
- Plot types: `y=f(x)`, multiple simultaneous functions, parametric, polar,
  implicit equations, inequality shading, piecewise functions, statistical plots
  (scatter, histogram, box plot) with regression overlay.
- Interaction: pan, zoom (wheel / pinch / buttons), auto-fit, manual window
  (Xmin/Xmax/Ymin/Ymax/scale), grid and axes toggles, reset.
- Trace mode with live coordinates.
- Analysis: roots, local min/max, y-intercept, intersections, value at x,
  derivative with tangent line, definite integral with shaded area.
- Robustness: adaptive sampling, discontinuity/asymptote detection (no false
  connecting lines), domain errors handled, steep functions handled.
- Integration: send functions from Calculate/Table/Equation/Statistics to the
  graph and back.
- Export: PNG and SVG; QR-code generation for the current expression/data that
  opens a web view reproducing the graph.
- Performance target: smooth pan/zoom (aim for 60 fps on a normal laptop).

## 9. Phases

Each phase ends only when its exit criteria pass. Tick items in
`FEATURE_CHECKLIST.md` as you go.

| # | Phase | Exit criteria |
|---|---|---|
| 0 | Recon + setup | Section 3 filled, app runs, test runner works, lint passes |
| 1 | Engine core | number system, parser, evaluator, errors, formatting, settings; unit tests green |
| 2 | Editor + display + keypad | textbook display, cursor, SHIFT/ALPHA, HOME menu, replay/undo/Ans |
| 3 | Calculate app (basic + scientific) | all basic and function-library items in checklist sections A–D work |
| 4 | Calculate app (advanced) | base-n, complex, matrix, vector, inequality, constants, conversions, SOLVE, CATALOG, variables |
| 5 | Equation + Table | simultaneous, polynomial, Solver, Table with f/g |
| 6 | Statistics | editor, 1-var, 2-var, all regressions, distributions, plots |
| 7 | Spreadsheet + Math Box | formulas, ranges, recursion, limits; dice/coin with charts |
| 8 | Graph module | everything in section 8 |
| 9 | QR, authenticity check, polish, docs | QR flow works, README/key map/screenshots done, all tests green |

## 10. Testing strategy

- **Unit tests** for every engine function with reference values:
  trig/log identities, known integrals and derivatives, regression datasets with
  published results, matrix inverse/determinant checks, complex root checks,
  base-n conversions, fraction/DMS conversions, prime factorizations.
- **Edge cases:** divide by zero, domain errors, overflow/underflow, huge
  factorials, negative base with fractional power, empty data sets.
- **Integration tests** per app: simulate key sequences and assert on the
  display output.
- **Graph tests:** sampling correctness, asymptote handling, root/intersection
  accuracy, export output sanity.
- **Manual run-through** at the end of every phase in the actual running app.
- Keep the whole suite runnable with one command (documented in README).

## 11. Definition of done (per feature)

A feature is DONE only if all are true:
1. Works end to end through the real UI (not just in the engine).
2. Has at least one automated test (more for numerical features) that passes.
3. Handles its error and edge cases with the proper error type.
4. Is ticked in `FEATURE_CHECKLIST.md` with the module path and test name filled in.

## 12. Decision log

Record every non-obvious decision here (date, decision, reason).

| Date | Decision | Reason |
|---|---|---|
| 2026-12-18 | Use zero-build UMD vanilla JS modules (`engine/`, `apps/`, `graph/`, `ui/`) loaded in dependency order via `<script>` tags in `index.html` and `require()` in Node.js tests. | Preserves the repo's zero-build static site stack (`file://` and GitHub Pages compatible, since ES modules fail over `file://`) while cleanly separating engine from UI for headless Node unit testing. |
| 2026-12-18 | Add ESLint v10 (`eslint.config.mjs`, `npm run lint`) as a devDependency. | Satisfies Phase 0 and M5 lint requirements without adding runtime dependencies or a build step. |
| 2026-12-18 | Replace trademarked `"CASIO"` / `"CLASSWIZ"` bezel text with original simulator branding (`fw991cw` / `SCI-SIM`) in Phase 2 UI refactor. | Complies with PLAN.md §1 non-goals/legal note to avoid copying Casio trademarks while keeping behavior/layout faithful. |
| 2026-12-18 | Compute exact symbolic values (`ExactValue`, `Rational`) at evaluation time while keeping initial display format `DEC` with 1-click `FORMAT / S⇔D` toggle to stacked fractions/surds/π. | Preserves full exactness with zero precision loss while keeping backward compatibility with the existing 45-test suite (`sin(30°) = 0.5`). |

## 13. Resume protocol (if the session stops midway)

1. Read this file and `FEATURE_CHECKLIST.md`.
2. Find the first unchecked item in the current phase.
3. Run the test suite to confirm the repo is green before continuing.
4. Continue from that item. Do not redo finished, tested work.
