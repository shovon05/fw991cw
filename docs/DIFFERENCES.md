# Differences Between fw991cw Simulator and Casio fx-991CW Hardware

This document lists intentional and technical differences between the **fw991cw** web software simulator and the physical Casio fx-991CW ClassWiz hardware calculator.

## 1. Branding and Trademark Compliance
- **Bezel & Metadata**: Replaces `"CASIO"`, `"fx-991CW"`, and `"CLASSWIZ"` hardware trademarks with `"fw991cw"`, `"SCI-SIM"`, and `"NATURAL-VPAM"` on the calculator chassis.

## 2. Numerical Precision & Exact Symbolic Engine
- **Internal Floating-Point + Exact Layer**: The real fx-991CW uses proprietary 23-digit BCD floating-point internally (displaying 10 mantissa + 2 exponent digits, rounding at display). This simulator pairs a **28-digit `BigDecimal`** decimal engine, IEEE-754 transcendental math, **`BigInt` arbitrary-precision `Rational`** arithmetic, and **`ExactValue`** symbolic surds (`a√b`, conjugate rationalization, `π` multiples, and exact 15° trigonometric multiples).
- **Default Result Format**: Initial evaluation displays decimal (`DEC`) results with one-click `FORMAT / S⇔D` toggling to stacked exact fractions/surds/π, improper fractions, Engineering notation (with SI unit prefixes), and Sexagesimal (`DMS`).

## 3. Graph Plotting Module (Extension Beyond Real Device)
- Physical fx-991CW hardware does **not** have an on-board graphing screen (it uses QR codes to plot externally via ClassPad/CASIO servers).
- **fw991cw** adds a complete **offline on-screen Graph Plotter** (`graph/` + `ui/graph_ui.js`):
  - Plots `y = f(x)`, parametric `x(t), y(t)`, polar `r(θ)`, implicit equations (`f(x, y) = g(x, y)` via Marching Squares), inequality shading, piecewise `{cond: expr; ...}` functions, and live Statistics scatter/regression overlays.
  - Features interactive pan/zoom/trace, asymptote discontinuity splitting, root/extrema/y-intercept/intersection/derivative-tangent/definite-integral shading, cross-app `"→Graph"` links from Equation/Table/Statistics, and PNG/SVG export.

## 4. Connectivity: Offline QR Share & Verification Simulator
- **Self-Contained QR Hash (`L1`, `L2`)**: Instead of posting to CASIO's proprietary cloud (`wes.casio.com`), the QR button encodes the calculator/graph/table/statistics state as a compressed JSON payload in a `#qr=<base64url>` hash rendered into an offline ISO/IEC 18004 SVG QR code (`ui/qrcode.js`). Opening that URL in any browser restores the exact state without any server.
- **Verification Simulator (`L3`)**: The Authenticity app (`AUTH` / `Verify Sim`) renders a clearly labeled *"fw991cw Educational Simulator — Not a CASIO Genuine Check"* screen displaying module checks and an offline QR code rather than contacting CASIO servers.

## 5. Additional Practical Differences
- **CSV Table Export & Clipboard**: Table values can be copied directly to clipboard as CSV, and expressions/results copy/paste via system clipboard shortcuts.
- **Deterministic Math Box Seed (`J1–J4`)**: Includes an optional deterministic PRNG interface alongside standard random dice/coin simulations for reproducible classroom testing.
- **Side Drawers**: Variables (`x`), History (`⏱`), Graph (`📈`), QR (`⌗`), and Keyboard Shortcuts (`?`) appear in interactive companion panels beside the calculator.
