const test = require("node:test");
const assert = require("node:assert/strict");
const Engine = require("../../engine/index.js");

const { integrateGK, differentiate, solveEquation, evaluateReal, CalcError, ERROR_TYPES } = Engine;

test("Numerical: adaptive Gauss-Kronrod integration accuracy", () => {
  // Integral of x^2 on [0, 3] = 9
  const i1 = integrateGK((x) => x * x, 0, 3);
  assert.ok(Math.abs(i1.value - 9) < 1e-12);

  // Integral of sin(x) on [0, pi] = 2
  const i2 = integrateGK((x) => Math.sin(x), 0, Math.PI);
  assert.ok(Math.abs(i2.value - 2) < 1e-12);

  // Integral of 4/(1+x^2) on [0, 1] = pi
  const i3 = integrateGK((x) => 4 / (1 + x * x), 0, 1);
  assert.ok(Math.abs(i3.value - Math.PI) < 1e-11);

  // Sharp Gaussian peak over wide range
  const i4 = integrateGK((x) => Math.exp(-50 * x * x), -5, 5);
  assert.ok(Math.abs(i4.value - Math.sqrt(Math.PI / 50)) < 1e-9);

  // Via CalcEngine AST evaluator
  const astInt = evaluateReal("integ(1/(1+x^2), 0, 1)");
  assert.ok(Math.abs(astInt.value - Math.PI / 4) < 1e-10);
});

test("Numerical: central difference derivative with Richardson extrapolation", () => {
  assert.ok(Math.abs(differentiate((x) => x ** 3, 2) - 12) < 1e-10);
  assert.ok(Math.abs(differentiate((x) => Math.sin(x), 0) - 1) < 1e-12);
  assert.ok(Math.abs(differentiate((x) => Math.exp(2 * x), 1) - 2 * Math.exp(2)) < 1e-9);
});

test("Numerical: SOLVE with Newton + bracketing fallback", () => {
  // x^2 - 2 = 0 from x0 = 1 -> sqrt(2)
  const r1 = solveEquation((x) => x * x - 2, 1);
  assert.ok(Math.abs(r1.x - Math.SQRT2) < 1e-11);

  // Transcendental cos(x) - x = 0 (Dottie number ~ 0.739085133215)
  const r2 = solveEquation((x) => Math.cos(x) - x, 0.5);
  assert.ok(Math.abs(r2.x - 0.7390851332151607) < 1e-11);

  // Starting at flat derivative x0 = 0 for x^3 - 3*x^2 + 2 = 0 (f'(0) = 0) -> bracket fallback
  const r3 = solveEquation((x) => x ** 3 - 3 * x * x + 2, 0);
  assert.ok(Math.abs(r3.x ** 3 - 3 * r3.x ** 2 + 2) < 1e-9);

  // No real root x^2 + 1 = 0 -> Can't Solve
  assert.throws(
    () => solveEquation((x) => x * x + 1, 0),
    (e) => e instanceof CalcError && e.type === ERROR_TYPES.CANT_SOLVE
  );
});
