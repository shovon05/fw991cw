# 🧮 fw991cw

> A modern, browser-based scientific calculator recreating the workflow and capabilities of the **Casio fx-991CW ClassWiz** scientific calculator.

[![GitHub Pages](https://img.shields.io/badge/Demo-Live-success)](https://shovon05.github.io/fw991cw/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES2025-yellow.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![HTML5](https://img.shields.io/badge/HTML5-E34F26.svg?logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6.svg?logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![Tests](https://img.shields.io/badge/Tests-45%2F45%20Passing-brightgreen.svg)](tests/engine.test.js)

---

## 🌐 Live Demo

Try the fully functional web calculator directly in your browser:

👉 **[https://shovon05.github.io/fw991cw/](https://shovon05.github.io/fw991cw/)**

---

## Overview

**fw991cw** is an open-source, highly responsive scientific calculator built from scratch in vanilla **HTML5, CSS3, and modern JavaScript (ES2025)**. It meticulously mirrors both the hardware layout and the mathematical workflow of the Casio fx-991CW ClassWiz series:

- **No backend, no framework, no CDN dependencies**: Runs 100% offline-first inside any modern browser.
- **Custom Tokenizer & Recursive-Descent Parser**: Evaluates mathematical expressions accurately with proper operator precedence, right-associative powers, and implicit multiplication without relying on `eval()`.
- **First-Class Keyboard Integration**: Full physical keyboard support with tactile visual feedback, smart atomic deletion, history replay, and clipboard copy/paste.
- **Multiple Application Modes (HOME Menu)**: Supports standard calculations, complex numbers ($a+bi$ and $r\angle\theta$), Base-N arithmetic, polynomial and linear equation solving, function table generation, and 1-variable statistics.
- **Exact & Format Display**: Cycle between standard decimal, stacked proper fraction, improper fraction, engineering notation ($10^{3k}$), sexagesimal degrees/minutes/seconds ($d^\circ m' s''$), and exact surds/$\pi$ multiples.

---

## Key Features

### 1. Mathematics & Expression Engine
- **Full Operator Precedence**: Correct evaluation of $-3^2 = -9$, $(-3)^2 = 9$, $2^3 = 8$.
- **Right-Associative Powers**: $2^{3^2} = 2^9 = 512$.
- **Implicit Multiplication**: $2(3+4) = 14$, $2\sin(30^\circ) = 1$, $3\pi$, $2\sqrt{2}$.
- **Numerical Calculus**:
  - Definite integration: $\int(f(x), a, b)$ via composite Simpson's rule.
  - Derivative at a point: $\frac{d}{dx}(f(x), a)$ via 4-point central difference approximation.
  - Summation: $\sum(f(x), a, b)$.
- **Combinatorics & Number Theory**: $n\text{Cr}$, $n\text{Pr}$, $\gcd(a, b)$, $\text{lcm}(a, b)$, Euclidean remainder $a \bmod b$, integer/non-integer factorial ($x!$ with Lanczos Gamma extension).
- **Coordinate Conversions**: Rectangular to polar $\text{Pol}(x, y) \to (r, \theta)$ and polar to rectangular $\text{Rec}(r, \theta) \to (x, y)$.

### 2. Multi-App Mode System (HOME Menu)
Press **HOME** (or `F4`) to switch between specialized calculation modules:
1. **CALC (Calculate)**: Core scientific computation with live expression preview and cursor navigation.
2. **CMPLX (Complex Numbers)**: Arithmetic with $i = \sqrt{-1}$, powers, rectangular ($a+bi$) and polar ($r\angle\theta$) conversions, Euler's formula $e^{i\pi}+1 = 0$, modulus, argument, and complex conjugates.
3. **BASE-N**: Dec, Hex, Bin, and Octal conversions and operations with simultaneous radix display.
4. **EQN (Equation Solver)**: Quadratic ($ax^2+bx+c=0$), cubic ($ax^3+bx^2+cx+d=0$), and simultaneous linear systems ($2\times 2$ and $3\times 3$).
5. **TABLE**: Tabulates function values $f(x)$ and optional $g(x)$ across user-defined Start, End, and Step intervals.
6. **STAT (Statistics)**: 1-variable statistical analysis ($n$, mean $\bar{x}$, $\sum x$, population standard deviation $\sigma_x$, sample standard deviation $s_x$, median, quartiles $Q_1 / Q_3$, and min/max).

### 3. Display & Format Cycling (FORMAT / S⇔D)
Click the **FORMAT** key (or press `f`) to cycle through display representations:
- **DEC**: Standard floating-point / scientific notation.
- **a b/c**: Stacked mixed fraction (or exact radicals such as $\frac{\sqrt{2}}{2}$ and $\pi$ multiples).
- **d/c**: Improper fraction.
- **ENG**: Engineering notation with powers of 10 divisible by 3.
- **DMS**: Sexagesimal format ($12^\circ 30' 0''$).

### 4. Variables & Memory
- Standard accumulator memory: **M+**, **M−**, **MR**, **MC**.
- Variables: **A**, **B**, **C**, **D**, **E**, **F**, **x**, **y**, **Ans**, and **PreAns**.
- Slide-out companion panels for visual variable inspection, value insertion, and calculation history recall.

---

## ⌨️ Complete Keyboard Shortcuts

Physical keyboard input is fully integrated with tactile button feedback:

| Key | Calculator Action | Note |
|---|---|---|
| `0` – `9`, `.` | Digits & decimal point | Standard entry |
| `+`, `-`, `*`, `/`, `^` | Operators ($+$, $-$, $\times$, $\div$, $x^y$) | Automatic Ans continuation |
| `Enter`, `=` | **EXE** (Evaluate) | Executes current expression |
| `Backspace` | **DEL** | Smart deletion (deletes function tokens like `sin(` in 1 press) |
| `Escape`, `Delete` | **AC** (All Clear) | Clears expression or closes open menus |
| `←` / `→` | Cursor navigation | Move insert position |
| `Home` / `End` | Cursor to start / end | Quick navigation |
| `↑` / `↓` | History recall / Menu navigation | Replay past calculations |
| `s` / `S` | $\sin$ / $\sin^{-1}$ | Lowercase = direct, Uppercase = SHIFT variant |
| `c` / `C` | $\cos$ / $\cos^{-1}$ | Cosine & arccosine |
| `t` / `T` | $\tan$ / $\tan^{-1}$ | Tangent & arctangent |
| `h` | **hyp** | Toggles hyperbolic modifier ($\sinh$, $\cosh$, $\tanh$) |
| `l` / `L` | $\log_{10}$ / $10^x$ | Common logarithm & power of 10 |
| `n` / `N` | $\ln$ / $e^x$ | Natural logarithm & exponential |
| `r` / `R` | $\sqrt{\phantom{x}}$ / $\sqrt[3]{\phantom{x}}$ | Square root & cube root |
| `q` / `Q` | $x^2$ / $x^3$ | Square & cube power |
| `i` / `I` | $x^{-1}$ (or imaginary unit $i$ in CMPLX) | Reciprocal / imaginary constant |
| `p` / `e` | $\pi$ / Euler's $e$ | Mathematical constants |
| `E` | $\times 10^x$ | Scientific exponent entry |
| `a` | **Ans** | Last evaluated result |
| `m` | **MODE** | Cycles angle unit (DEG $\to$ RAD $\to$ GRAD) |
| `f` or `` ` `` | **FORMAT** (S⇔D) | Cycles Decimal / Fraction / ENG / DMS formats |
| `\` | **ALPHA** | Activates letter variable layer |
| `F2` | **SHIFT** | Toggles secondary function layer |
| `F3` | **CATALOG** | Opens function and physical constants catalog |
| `F4` | **HOME** | Opens application switcher |
| `Ctrl+C` / `⌘+C` | Copy Result | Copies current numeric result to clipboard |
| `Ctrl+V` / `⌘+V` | Paste Expression | Pastes and sanitizes clipboard text into calculator |
| `?` or `F1` | Help | Toggles keyboard shortcut cheat sheet drawer |

---

## 🛠️ Technology Stack

| Component | Technology | Role |
|---|---|---|
| **Structure** | HTML5 Semantic Markup | Calculator chassis, LCD screen, and 5-column CW keypad layout |
| **Styling** | Vanilla CSS3 (Custom Properties) | Mature matte chassis aesthetics, tactile squircle keys, LCD scanline grid |
| **Engine** | Modern Vanilla JavaScript (ES2025) | Custom lexer, recursive-descent parser, math engines & state management |
| **Testing** | Node.js + jsdom | Headless functional and end-to-end simulated keyboard/button test suite |
| **Hosting** | GitHub Pages | Zero-build, instant static deployment |

---

## 🚀 Getting Started

### 1. Clone the repository
```bash
git clone https://github.com/shovon05/fw991cw.git
cd fw991cw
```

### 2. Run locally in your browser
Because this project requires no build step, you can simply open `index.html` directly in your browser:
```bash
open index.html   # On macOS
# or start a local HTTP server:
python3 -m http.server 8000
```
Then navigate to `http://localhost:8000`.

---

## 🧪 Running Unit Tests

The test suite drives the real `index.html` and `script.js` DOM using **jsdom**, simulating real button clicks and genuine keyboard events across all calculator features:

```bash
npm install
npm test
```

### Test Coverage (45/45 Passing)
- Arithmetic precedence, implicit multiplication, and negative bases
- Error boundaries (division by zero, domain violations, syntax errors)
- Powers, nth-roots, factorials, and mathematical constants
- Trigonometric zero-noise cleanup in DEG, RAD, and GRAD modes
- Inverse & hyperbolic functions
- Accumulator memory ($M+$, $M-$, $MR$, $MC$) and variable storage ($A-F, x, y$)
- Stacked fraction formatting, improper fractions, engineering notation, DMS, and exact surds ($\frac{\sqrt{2}}{2}$)
- Numerical integration, differentiation, and summation
- Complex number arithmetic and polar Euler representations
- Base-N radix conversions (DEC, HEX, BIN, OCT)
- Quadratic and cubic equation solvers
- Function table generators and 1-variable statistical calculations
- Physical keyboard hotkeys, modifier toggles, history recall, and tactile key animations

---

## 📁 Project Structure

```text
fw991cw/
├── index.html          # Semantic HTML5 structure (LCD screen, 5-column keypad, side drawers)
├── style.css           # Mature hardware styling, LCD retro scanlines, responsive layout
├── script.js           # Math engine, complex engine, equation solvers, keyboard handler
├── tests/
│   └── engine.test.js  # Automated functional test suite (45 comprehensive tests)
├── .gitignore          # Ignores node_modules, OS metadata, and locks
├── package.json        # Project metadata and test scripts
├── LICENSE             # MIT License
└── README.md           # Comprehensive project documentation
```

---

## 🤝 Contributing

Contributions, bug reports, and suggestions are welcome!

1. Fork the repository.
2. Create your feature branch (`git checkout -b feature/amazing-feature`).
3. Ensure all tests pass (`npm test`).
4. Commit your changes (`git commit -m 'Add amazing feature'`).
5. Push to the branch (`git push origin feature/amazing-feature`).
6. Open a Pull Request.

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for more information.

---

## 👤 Author

**Imtiaz Ahmed Shovon**  
Computer Science & Engineering  
BRAC University  
GitHub: [@shovon05](https://github.com/shovon05)

---

## ⚠️ Disclaimer

This is an independent open-source hobby project developed for educational and descriptive purposes. It is **not** affiliated with, sponsored by, or endorsed by CASIO Computer Co., Ltd. "CASIO", "fx-991CW", and "CLASSWIZ" are trademarks of their respective owners.
