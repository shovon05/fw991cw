# 🧮 fw991cw

> A modern, browser-based scientific calculator inspired by the workflow of the Casio fx-991CW.

[![GitHub Pages](https://img.shields.io/badge/Demo-Live-success)](https://shovon05.github.io/fw991cw/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES2025-yellow.svg)]
[![HTML5](https://img.shields.io/badge/HTML5-E34F26.svg?logo=html5&logoColor=white)]
[![CSS3](https://img.shields.io/badge/CSS3-1572B6.svg?logo=css3&logoColor=white)]

---

## Overview

**fw991cw** is an open-source scientific calculator that recreates the workflow and mathematical capabilities of modern scientific calculators directly in the browser.

The project is written entirely in **HTML, CSS, and Vanilla JavaScript**, requires **no backend**, and runs completely client-side. It is deployable on **GitHub Pages**, works offline after loading, and is designed to be lightweight, fast, and easy to maintain.

This project focuses on implementing the mathematics from scratch rather than relying on JavaScript's `eval()`.

---

## Live Demo

> https://shovon05.github.io/fw991cw/

---

# Features

## Expression Engine

- Custom tokenizer
- Recursive-descent parser
- Operator precedence
- Right-associative exponentiation
- Implicit multiplication

Example:

```
2(3+4)
2sin(30)
3π
```

---

## Scientific Functions

- √
- ∛
- x²
- x³
- xʸ
- x⁻¹
- log
- ln
- 10ˣ
- eˣ
- factorial
- %
- π
- e

---

## Trigonometry

- sin
- cos
- tan
- inverse trig
- hyperbolic trig
- inverse hyperbolic trig

Supports

- DEG
- RAD
- GRAD

---

## Memory Functions

- M+
- M-
- MR
- MC
- STO

---

## Display

- Live expression preview
- Fraction ⇄ Decimal toggle
- Scientific notation
- Cursor editing
- Calculation history

---

## Keyboard Support

Supports

- Enter
- Backspace
- Escape
- Arrow keys
- Number keys
- Operators

---

## Offline

No

- CDN
- Framework
- Analytics
- Backend

Everything runs locally inside the browser.

---

# Technology Stack

| Technology | Purpose |
|------------|----------|
| HTML5 | Structure |
| CSS3 | UI |
| JavaScript (ES2025) | Calculator Engine |
| GitHub Pages | Hosting |
| jsdom | Testing |
| Node.js | Development |

---

# Project Structure

```
fw991cw/
│
├── index.html
├── style.css
├── script.js
│
├── tests/
│   └── engine.test.js
│
├── README.md
├── LICENSE
├── package.json
└── .gitignore
```

---

# Getting Started

Clone

```bash
git clone https://github.com/shovon05/fw991cw.git
```

Go inside

```bash
cd fw991cw
```

Open directly

```bash
index.html
```

or run

```bash
python3 -m http.server
```

Open

```
http://localhost:8000
```

---

# Running Tests

```bash
npm install

npm test
```

The test suite validates the calculator through simulated button presses using **jsdom**, ensuring the UI and calculation engine behave together as expected.

---

# Screenshots

## Calculator

```
docs/images/calculator.png
```

## History

```
docs/images/history.png
```

## Fraction Display

```
docs/images/fraction.png
```

---

# Roadmap

## Completed

- Expression parser
- Scientific functions
- Trigonometry
- Memory
- History
- Fraction display
- Keyboard support

## Planned

- Complex numbers
- Matrix calculations
- Vector operations
- Numerical integration
- Numerical differentiation
- Equation solver
- Statistics
- Regression
- Probability distributions
- Unit conversion
- Physical constants
- Spreadsheet mode
- PWA support
- Theme customization
- Mobile optimization

---

# Design Goals

- Lightweight
- Fast
- Offline-first
- No external dependencies
- Accessible
- Easy to contribute
- Well-tested
- Modern codebase

---

# Why this project?

This project demonstrates practical software engineering concepts, including:

- Parsing algorithms
- Expression evaluation
- State management
- UI rendering
- Mathematical computation
- Browser APIs
- Test-driven development
- Responsive interface design

---

# Contributing

Contributions are welcome.

If you'd like to improve the calculator, please:

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Open a Pull Request

---

# License

Released under the MIT License.

See the LICENSE file for details.

---

# Author

**Imtiaz Ahmed Shovon**

Computer Science & Engineering

BRAC University

GitHub

https://github.com/shovon05

---

## Acknowledgements

This project is an independent implementation inspired by the workflow and feature set of modern scientific calculators. It is not affiliated with, endorsed by, or sponsored by Casio Computer Co., Ltd.
