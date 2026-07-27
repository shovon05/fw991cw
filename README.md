# fx-991CW Web — a Casio scientific calculator, in your browser

A functional, dependency-free clone of the Casio fx-991CW scientific calculator that runs entirely
client-side and deploys as a static site on GitHub Pages. No install, no build step, no backend —
open the page and calculate.

**Live demo:** `https://shovon05.github.io/fw991cw/` (once you enable GitHub Pages — see below)

---

## Features

- **Real expression engine** — a hand-written tokenizer + recursive-descent parser (not `eval()`),
  correctly handling operator precedence, right-associative exponents, and implicit multiplication
  (`2(3+4)`, `2sin(30)`).
- **Trigonometry** in DEG / RAD / GRAD, with SHIFT for inverse (`sin⁻¹`) and HYP for hyperbolic
  (`sinh`) — and both together for inverse-hyperbolic (`sinh⁻¹`), just like the real key.
- **Logs, roots, powers** — `log`, `ln`, `10ˣ`, `eˣ`, `√`, `∛`, `x²`, `x³`, `xʸ`, `x⁻¹`.
- **Factorial** for integers and non-integers (via a Lanczos gamma approximation), `%`, and constants
  `π` / `e`.
- **Memory** — `M+`, `M-`, `MR`, `MC`, and SHIFT+`M+` to overwrite (store) instead of accumulate.
- **Fraction ⇔ Decimal toggle (S⇔D)** — results that are rational are shown as a stacked natural
  fraction, found via a continued-fraction approximation, exactly like the real display mode.
- **Calculation history** — a slide-out panel of past results; click one to reuse it.
- **Full keyboard support** — type expressions directly, `Enter`/`=` to evaluate, arrow keys to move
  the cursor, `Backspace`/`Escape` to edit/clear.
- **Cursor-based editing** — a blinking caret you can move with ◀ / ▶ (or SHIFT+◀/▶ to jump
  Home/End), so you can fix a typo in the middle of a long expression without retyping it.
- **Live answer preview** — the display shows a faint "= …" preview of the current expression as
  you type, before you press `=`.
- Zero external requests: no CDN fonts, no analytics, no frameworks. Works fully offline once loaded.

---

## Try it locally

This is a static site — any of these work:

```bash
# Option 1: just open it
open index.html          # macOS
xdg-open index.html      # Linux
start index.html         # Windows

# Option 2: a tiny local server (recommended, avoids browser file:// quirks)
python3 -m http.server 8000
# then visit http://localhost:8000
```

---

## Deploying to GitHub Pages

1. Push these files to the root of your repository (`shovon05/fw991cw`):

   ```bash
   git init
   git add .
   git commit -m "fx-991CW web clone"
   git branch -M main
   git remote add origin https://github.com/shovon05/fw991cw.git
   git push -u origin main
   ```

2. On GitHub, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Pick branch **main**, folder **/ (root)**, then **Save**.
5. GitHub will publish it at `https://shovon05.github.io/fw991cw/` within a minute or two.

No build step, no `gh-pages` branch, no Actions workflow needed — it's plain HTML/CSS/JS.

---

## Project structure

```
fw991cw/
├── index.html            # markup: screen + 45-key keypad
├── style.css             # chassis, LCD screen, keypad, responsive rules
├── script.js             # math engine (tokenizer/parser/evaluator) + UI logic
├── tests/
│   └── engine.test.js    # headless functional tests (jsdom), click-driven
├── package.json          # only used for the optional dev test suite
├── LICENSE
└── README.md
```

---

## Running the test suite

The engine and UI are covered by a headless test suite that loads the real `index.html` /
`script.js` into a jsdom document and drives it through actual button clicks — the same way a
user would, rather than calling internal functions directly.

```bash
npm install
npm test
```

```
PASS  12 + 30 = 42
PASS  continues with Ans: (prev) × 2 = 84
PASS  -3² respects precedence = -9
PASS  implicit multiplication 2(3+4) = 14
PASS  division by zero raises Math ERROR
PASS  √81 = 9
PASS  4⁻¹ = 0.25
PASS  5! = 120
PASS  π ≈ 3.14159...
PASS  sin(30°) = 0.5
PASS  SHIFT+sin = sin⁻¹(0.5) = 30
PASS  HYP+sin = sinh(0) = 0
PASS  M+ stores 5, MR + 1 = 6
PASS  100 + 10% = 100.1
PASS  S⇔D renders 1/4 as a stacked fraction

15/15 tests passed
```

This is dev-only tooling — `npm install`/`npm test` are never required to use or deploy the
calculator itself.

---

## How the engine works

Expressions are evaluated in three stages, all in `script.js`:

1. **Tokenize** — the input string (after normalizing `×`, `÷`, `−`, `π`) is scanned into a flat
   list of tokens: numbers, identifiers (`sin`, `pi`, `Ans`, `M`, …), and symbols (`+ - * / ^ ( ) ! %`).
2. **Parse** — a recursive-descent parser turns tokens into a value, following standard precedence:
   `expression → term → unary → power → postfix → primary`. Notably:
   - Unary minus binds *looser* than exponentiation, so `-3^2` is `-9`, matching standard convention.
   - Exponents are right-associative and their own exponent can start with a unary minus
     (`2^-3 = 0.125`) without needing parentheses.
   - Implicit multiplication is handled inside `term()`: if the next token can start a new factor
     (a number, `(`, a function, or a constant) without an explicit `*`/`/` in between, the parser
     inserts the multiplication itself.
3. **Evaluate** — the parser evaluates directly as it descends (no separate AST step), converting
   degrees/radians as needed for trig functions, and raising a `Math ERROR` for domain violations
   (e.g. `asin(2)`, `sqrt(-1)`, `log(0)`, division by zero) — the same message the real calculator
   shows.

Unclosed parentheses are auto-balanced right before evaluation (typing `sin(30` and pressing `=`
just works, as on the real device).

The UI layer is a simple **linear text editor with a cursor**: pressing keys inserts text at the
caret position rather than building a 2D expression tree. SHIFT and HYP are one-shot modifiers —
they apply to the very next key you press, then clear themselves, exactly like the physical keys.

---

## Known limitations (by design)

Being upfront about scope, rather than pretending this is pixel-for-pixel identical to the
firmware of a real fx-991CW:

- **No true 2D "Natural Display."** The real calculator lets you navigate up/down into a fraction's
  numerator or a square root's radicand with the arrow keys. This clone uses linear (left-to-right)
  text entry with a movable cursor, which covers the same calculations but not the same on-screen
  layout while typing.
- **`%` is simplified.** It's implemented as a postfix "divide by 100" operator rather than the
  real device's context-sensitive behavior (where `100 + 10%` and `100 × 10%` can mean different
  things depending on what precedes it). The common case (`100 + 10% = 100.1`) works as expected.
- **ALPHA is a visual toggle only.** The real key is used to store/recall named variables (A–F, X,
  Y). This clone doesn't implement variable storage beyond the single memory register (`M`).
- **No statistics/regression mode, base-N mode, matrices, vectors, equation solver, or complex
  numbers.** This clone focuses on everyday scientific-calculator arithmetic, trig, logs, and
  memory — the features people reach for most.

If you want to extend it, `script.js` is a single self-contained module with the parser, formatting,
and UI logic clearly separated — a good jumping-off point for adding any of the above.

---

## License

MIT — see [LICENSE](./LICENSE). This is an independent, fan-made project and is not affiliated
with or endorsed by CASIO Computer Co., Ltd. "CASIO" and "fx-991CW" are trademarks of their
respective owner, referenced here for descriptive purposes only.
