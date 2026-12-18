# FEATURE_CHECKLIST.md — fx-991CW Recreation

How to use this file:
- Status values: `TODO`, `IN PROGRESS`, `DONE`.
- Mark `DONE` only when the feature works end to end through the real UI AND has a passing automated test.
- Fill in the **Module** (file/folder) and **Test** (test name/file) columns when you finish an item.
- Keep this file updated continuously; it is the progress record that lets any session resume.

Progress summary (update as you go): `0 / 167 done`

---

## A. Display, interface and settings

| ID | Feature | Status | Module | Test |
|---|---|---|---|---|
| A1 | High-resolution dot-matrix display with 4-gradation look (current input position darker) | TODO | | |
| A2 | Natural Textbook Display (fractions, roots, powers, integrals, sigma, matrices) | TODO | | |
| A3 | 2D expression editor with structured cursor movement | TODO | | |
| A4 | Icon-based HOME menu with cursor navigation | TODO | | |
| A5 | List display for results where applicable | TODO | | |
| A6 | On-screen keypad with SHIFT and ALPHA layers | TODO | | |
| A7 | Physical keyboard mapping | TODO | | |
| A8 | Fast typing (rapid key input, no dropped keys) | TODO | | |
| A9 | Number format: Fix | TODO | | |
| A10 | Number format: Sci | TODO | | |
| A11 | Number format: Norm 1 / Norm 2 | TODO | | |
| A12 | Engineering notation | TODO | | |
| A13 | Engineering symbols (k, M, G, m, u, n, p...) | TODO | | |
| A14 | Angle unit: Degree / Radian / Gradian | TODO | | |
| A15 | Improper / mixed fraction display setting | TODO | | |
| A16 | Digit separator setting | TODO | | |
| A17 | 10 + 2 digit display behavior (10 mantissa digits, 2 exponent digits) | TODO | | |
| A18 | Fraction <-> decimal conversion | TODO | | |
| A19 | Exact <-> decimal toggle (S<>D) | TODO | | |
| A20 | Sexagesimal (DMS) <-> decimal conversion | TODO | | |
| A21 | Auto power-off simulation | TODO | | |
| A22 | Memory protection (state persisted across reloads) | TODO | | |
| A23 | Reset function (clears variables, settings, data) | TODO | | |
| A24 | Responsive layout (desktop + mobile) and keyboard accessibility | TODO | | |

## B. Basic calculation

| ID | Feature | Status | Module | Test |
|---|---|---|---|---|
| B1 | Basic arithmetic with correct operator precedence | TODO | | |
| B2 | Implicit multiplication (2π, 3(4+1), 2sin30) | TODO | | |
| B3 | Bracket calculation (deep nesting) | TODO | | |
| B4 | Fraction calculation (exact, arbitrary size) | TODO | | |
| B5 | Degree-minute-second calculation | TODO | | |
| B6 | Reciprocal | TODO | | |
| B7 | Percent calculation | TODO | | |
| B8 | Ratio calculation (a:b = c:x) | TODO | | |
| B9 | Factorial | TODO | | |
| B10 | π constant and calculation with π | TODO | | |
| B11 | Calculation with √ and π (exact symbolic results) | TODO | | |
| B12 | Rounding function (Rnd) | TODO | | |
| B13 | Negative sign handling | TODO | | |
| B14 | Answer memory (Ans) | TODO | | |
| B15 | Continuous calculation using previous answer | TODO | | |
| B16 | Replay function (history up/down, edit, recalc) | TODO | | |
| B17 | Multi-replay function | TODO | | |
| B18 | UNDO | TODO | | |
| B19 | Error types: Math / Syntax / Stack / Argument ERROR with cursor jump | TODO | | |

## C. Functions

| ID | Feature | Status | Module | Test |
|---|---|---|---|---|
| C1 | Absolute value | TODO | | |
| C2 | Square and square root | TODO | | |
| C3 | Power (x^y) and x-th root | TODO | | |
| C4 | Cube root | TODO | | |
| C5 | Trig: sin, cos, tan | TODO | | |
| C6 | Inverse trig: sin⁻¹, cos⁻¹, tan⁻¹ | TODO | | |
| C7 | Hyperbolic: sinh, cosh, tanh | TODO | | |
| C8 | Inverse hyperbolic: sinh⁻¹, cosh⁻¹, tanh⁻¹ | TODO | | |
| C9 | Exponential: 10^x and e^x | TODO | | |
| C10 | Logarithms: log (base 10) and ln | TODO | | |
| C11 | Base-specified logarithm (log with any base) | TODO | | |
| C12 | Transcendental constant e | TODO | | |
| C13 | Coordinate conversion Pol / Rec | TODO | | |
| C14 | Permutation nPr | TODO | | |
| C15 | Combination nCr | TODO | | |
| C16 | Prime factorization (display like 2³ × 3 × 5) | TODO | | |
| C17 | Random number Ran# | TODO | | |
| C18 | Random integer RanInt# | TODO | | |
| C19 | Summation (Σ) | TODO | | |
| C20 | Differentiation d/dx at a point | TODO | | |
| C21 | Definite integral (accurate adaptive numerical integration) | TODO | | |
| C22 | Independent key for variable x | TODO | | |
| C23 | Scientific constants (complete list, correct values) | TODO | | |
| C24 | Metric / unit conversion (all categories, correct factors) | TODO | | |

## D. Memory and helper tools

| ID | Feature | Status | Module | Test |
|---|---|---|---|---|
| D1 | 9 variables (store and recall) usable in every app | TODO | | |
| D2 | Variable list screen | TODO | | |
| D3 | Function memory f(x) and g(x) | TODO | | |
| D4 | Call f(x)/g(x) from Table and Spreadsheet | TODO | | |
| D5 | SOLVE function (any variable in an entered equation) | TODO | | |
| D6 | CATALOG menu (context-sensitive commands, functions, symbols) | TODO | | |

## E. Advanced calculation (Calculate app)

| ID | Feature | Status | Module | Test |
|---|---|---|---|---|
| E1 | Base-N: Bin / Oct / Dec / Hex conversion and arithmetic | TODO | | |
| E2 | Base-N negative numbers (two's complement) | TODO | | |
| E3 | Logical operators: AND, OR, XOR, XNOR, NOT, NEG | TODO | | |
| E4 | Complex numbers: arithmetic (a+bi) | TODO | | |
| E5 | Complex numbers: polar form and conversion | TODO | | |
| E6 | Complex numbers: conjugate, abs, arg, Re, Im, powers/roots | TODO | | |
| E7 | Matrix: define and edit matrices | TODO | | |
| E8 | Matrix: add, subtract, multiply, scalar multiply | TODO | | |
| E9 | Matrix: determinant, transpose, inverse, identity | TODO | | |
| E10 | Vector: define and edit vectors | TODO | | |
| E11 | Vector: add, subtract, scalar multiply | TODO | | |
| E12 | Vector: dot product, cross product, norm, angle, unit vector | TODO | | |
| E13 | Inequality calculations (solution ranges) | TODO | | |

## F. Equation / Func app

| ID | Feature | Status | Module | Test |
|---|---|---|---|---|
| F1 | Simultaneous equations (2 unknowns) | TODO | | |
| F2 | Simultaneous equations (3 unknowns) | TODO | | |
| F3 | Simultaneous equations (4 unknowns) | TODO | | |
| F4 | Polynomial equation: degree 2 | TODO | | |
| F5 | Polynomial equation: degree 3 | TODO | | |
| F6 | Polynomial equation: degree 4 | TODO | | |
| F7 | Complex roots shown correctly | TODO | | |
| F8 | Solver app (solve for any variable) | TODO | | |
| F9 | Exact answers shown where possible | TODO | | |

## G. Table app

| ID | Feature | Status | Module | Test |
|---|---|---|---|---|
| G1 | Table from a single function f(x) | TODO | | |
| G2 | Table from two functions f(x) and g(x) | TODO | | |
| G3 | Start / end / step configuration | TODO | | |
| G4 | Link with stored function memory | TODO | | |
| G5 | Table export | TODO | | |

## H. Statistics app

| ID | Feature | Status | Module | Test |
|---|---|---|---|---|
| H1 | List-based STAT data editor | TODO | | |
| H2 | Frequency column support | TODO | | |
| H3 | 1-variable statistics (mean, sums, σ, s, min, max, quartiles, median) | TODO | | |
| H4 | 2-variable statistics | TODO | | |
| H5 | Regression: linear | TODO | | |
| H6 | Regression: quadratic | TODO | | |
| H7 | Regression: cubic | TODO | | |
| H8 | Regression: logarithmic | TODO | | |
| H9 | Regression: exponential | TODO | | |
| H10 | Regression: power | TODO | | |
| H11 | Regression: inverse | TODO | | |
| H12 | Correlation coefficient and prediction of x / y | TODO | | |
| H13 | Normal distribution (pdf, cdf, inverse) | TODO | | |
| H14 | Binomial distribution | TODO | | |
| H15 | Poisson distribution | TODO | | |
| H16 | Other distributions available on the real device | TODO | | |
| H17 | Statistical plots: histogram, scatter, box plot | TODO | | |

## I. Spreadsheet app

| ID | Feature | Status | Module | Test |
|---|---|---|---|---|
| I1 | Grid of 5 columns x 45 rows | TODO | | |
| I2 | Maximum 170 data items enforced | TODO | | |
| I3 | Cell formulas referencing other cells | TODO | | |
| I4 | Recursive formulas | TODO | | |
| I5 | Fill-down / fill-right | TODO | | |
| I6 | Statistic functions over ranges | TODO | | |
| I7 | Call stored f(x) / g(x) from cells | TODO | | |
| I8 | Copy / paste of cells | TODO | | |

## J. Math Box app

| ID | Feature | Status | Module | Test |
|---|---|---|---|---|
| J1 | Dice roll simulation (adjustable trials) | TODO | | |
| J2 | Coin toss simulation (adjustable trials) | TODO | | |
| J3 | Frequency and probability tables | TODO | | |
| J4 | Result bar chart | TODO | | |

## K. Graph plotting (extra feature beyond the real device)

| ID | Feature | Status | Module | Test |
|---|---|---|---|---|
| K1 | Plot y = f(x) using the shared engine parser | TODO | | |
| K2 | Multiple simultaneous functions with distinct colors | TODO | | |
| K3 | Parametric curves | TODO | | |
| K4 | Polar curves | TODO | | |
| K5 | Implicit equations (e.g. x² + y² = 25) | TODO | | |
| K6 | Inequality region shading | TODO | | |
| K7 | Piecewise functions | TODO | | |
| K8 | Statistical plot overlay (scatter + regression curve) | TODO | | |
| K9 | Pan | TODO | | |
| K10 | Zoom (wheel, pinch, buttons) | TODO | | |
| K11 | Auto-fit window | TODO | | |
| K12 | Manual window settings (Xmin, Xmax, Ymin, Ymax, scale) | TODO | | |
| K13 | Grid and axes toggles, reset view | TODO | | |
| K14 | Trace mode with live (x, y) coordinates | TODO | | |
| K15 | Find roots / zeros | TODO | | |
| K16 | Find local minimum / maximum | TODO | | |
| K17 | Find y-intercept | TODO | | |
| K18 | Find intersection of two curves | TODO | | |
| K19 | Value at x | TODO | | |
| K20 | Derivative at a point with tangent line | TODO | | |
| K21 | Definite integral with shaded area | TODO | | |
| K22 | Discontinuity / asymptote handling (no false connecting lines) | TODO | | |
| K23 | Domain-error handling and steep-function sampling | TODO | | |
| K24 | Send functions from Calculate / Table / Equation / Statistics to Graph | TODO | | |
| K25 | Export graph as PNG | TODO | | |
| K26 | Export graph as SVG | TODO | | |
| K27 | Smooth performance (target 60 fps pan/zoom) | TODO | | |

## L. Connectivity and extras

| ID | Feature | Status | Module | Test |
|---|---|---|---|---|
| L1 | QR code generation for the current expression/data | TODO | | |
| L2 | QR code opens a web view reproducing the graph/data | TODO | | |
| L3 | Authenticity check screen (clearly labeled simulation) | TODO | | |

## M. Quality and documentation

| ID | Item | Status | Module | Test |
|---|---|---|---|---|
| M1 | Engine unit tests with reference values for all numerical features | TODO | | |
| M2 | Integration tests per app (key sequences -> display output) | TODO | | |
| M3 | Graph tests (sampling, asymptotes, root/intersection accuracy, export) | TODO | | |
| M4 | One-command test run documented in README | TODO | | |
| M5 | Lint and format passing | TODO | | |
| M6 | README: features, key map, how to run, how to test | TODO | | |
| M7 | DIFFERENCES.md listing any deviation from the real fx-991CW | TODO | | |
| M8 | Final manual run-through of every app in the running application | TODO | | |
