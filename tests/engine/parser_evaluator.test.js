const test = require("node:test");
const assert = require("node:assert/strict");
const Engine = require("../../engine/index.js");

const {
  parseExpression,
  evaluateReal,
  evaluateComplex,
  solveRatio,
  convertUnit,
  PHYS_CONSTS,
  CalcError,
  ERROR_TYPES,
} = Engine;

test("Parser & Evaluator: precedence, implicit mult, bare trig, and error positions", () => {
  assert.equal(evaluateReal("-3^2").value, -9);
  assert.equal(evaluateReal("(-3)^2").value, 9);
  assert.equal(evaluateReal("2^3^2").value, 512);
  assert.equal(evaluateReal("2(3+4)").value, 14);
  assert.equal(evaluateReal("2sin30", { angleMode: "DEG" }).value, 1);
  assert.equal(evaluateReal("5 nCr 2 * 3").value, 30);

  // Exact surd & pi propagation
  const cos45 = evaluateReal("cos(45)", { angleMode: "DEG" });
  assert.ok(cos45.exact);
  assert.equal(cos45.exact.surds.get("2").toString(), "1/2");

  const asinHalf = evaluateReal("asin(1/2)", { angleMode: "RAD" });
  assert.ok(asinHalf.exact);
  assert.equal(asinHalf.exact.piCoeff.toString(), "1/6");

  // Exact position on Syntax ERROR
  assert.throws(
    () => parseExpression("12 + . + 3"),
    (e) => e instanceof CalcError && e.type === ERROR_TYPES.SYNTAX && e.pos === 5
  );

  // Stack ERROR on deep nesting
  const deep = "(".repeat(70) + "1" + ")".repeat(70);
  assert.throws(
    () => parseExpression(deep),
    (e) => e instanceof CalcError && e.type === ERROR_TYPES.STACK
  );

  // Argument ERROR
  assert.throws(
    () => evaluateReal("RanInt(10, 2)"),
    (e) => e instanceof CalcError && e.type === ERROR_TYPES.ARGUMENT
  );

  // Domain Math ERROR: negative base fractional power
  assert.throws(
    () => evaluateReal("(-4)^(1/2)"),
    (e) => e instanceof CalcError && e.type === ERROR_TYPES.MATH
  );
  // Odd root of negative works
  assert.equal(evaluateReal("(-8)^(1/3)").value, -2);
});

test("Evaluator: logs, hyperbolics, Pol/Rec, Rnd, function memory f(x)/g(x)", () => {
  assert.equal(evaluateReal("log(2, 8)").value, 3);
  assert.ok(Math.abs(evaluateReal("asinh(sinh(1.5))").value - 1.5) < 1e-12);

  const pol = evaluateReal("Pol(3, 4)", { angleMode: "DEG" });
  assert.equal(pol.value, 5);
  assert.ok(Math.abs(pol.assignVars.y - 53.1301023542) < 1e-8);

  const rec = evaluateReal("Rec(2, 60)", { angleMode: "DEG" });
  assert.ok(Math.abs(rec.assignVars.x - 1) < 1e-12);
  assert.ok(Math.abs(rec.assignVars.y - Math.sqrt(3)) < 1e-12);

  const r1 = evaluateReal("Rnd(1.23456)", { settings: { numberFormat: "FIX", fixDigits: 2 } });
  assert.equal(r1.value, 1.23);

  const fnRes = evaluateReal("f(3) + g(2)", {
    functions: { f: "x^2 + 1", g: "2*x" },
  });
  assert.equal(fnRes.value, 14);
});

test("Evaluator: complex mode, ratio solver, unit conversions, and constants", () => {
  const euler = evaluateComplex("e^(i*pi) + 1");
  assert.equal(euler.re, 0);
  assert.equal(euler.im, 0);

  const ratio = solveRatio("3", "4", "6", "x");
  assert.equal(ratio.value, 8);
  assert.equal(ratio.exact.asRational().toString(), "8");

  assert.ok(Math.abs(convertUnit(1, "in->cm") - 2.54) < 1e-12);
  assert.ok(Math.abs(convertUnit(212, "F->C") - 100) < 1e-12);
  assert.ok(Math.abs(convertUnit(0, "C->F") - 32) < 1e-12);
  assert.ok(PHYS_CONSTS.length >= 25);
});
