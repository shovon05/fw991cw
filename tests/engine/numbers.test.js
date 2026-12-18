const test = require("node:test");
const assert = require("node:assert/strict");
const Engine = require("../../engine/index.js");

const {
  Rational,
  BigDecimal,
  ExactValue,
  ComplexValue,
  evaluateBaseN,
  formatAllBases,
  primeFactorize,
  exactTrig15,
  CalcError,
  ERROR_TYPES,
} = Engine;

test("Rational: exact arbitrary-precision arithmetic and reduction", () => {
  const a = Rational.of(1n, 3n);
  const b = Rational.of(1n, 6n);
  assert.equal(a.add(b).toString(), "1/2");

  const huge = Rational.of(2n, 3n).powInt(50);
  assert.equal(huge.num, 1n << 50n);
  assert.equal(huge.den, 3n ** 50n);
  assert.equal(huge.div(huge).toString(), "1");

  const dec = Rational.fromDecimalString("0.125");
  assert.equal(dec.toString(), "1/8");
  assert.deepEqual(Rational.of(7n, 3n).toMixed(), { sign: 1, whole: 2n, num: 1n, den: 3n });
  assert.throws(() => Rational.of(1n, 0n), (e) => e instanceof CalcError && e.type === ERROR_TYPES.MATH);
});

test("Rational: prime factorization", () => {
  const f = primeFactorize(360);
  assert.deepEqual(f, [
    { prime: 2n, exp: 3 },
    { prime: 3n, exp: 2 },
    { prime: 5n, exp: 1 },
  ]);
  assert.throws(() => primeFactorize(1), (e) => e.type === ERROR_TYPES.MATH);
});

test("BigDecimal: 0.1 + 0.2 = 0.3 exact and 28-digit division", () => {
  const sum = BigDecimal.fromString("0.1").add(BigDecimal.fromString("0.2"));
  assert.equal(sum.toString(), "0.3");

  const third = BigDecimal.fromRational(Rational.of(1n, 3n));
  assert.ok(third.toString().startsWith("0.333333333333333333333333333"));

  assert.equal(BigDecimal.fromString("1.005").roundFixed(2).toString(), "1.01");
});

test("Symbolic ExactValue: surd simplification, rationalization, nested surds, pi, exact trig", () => {
  const s8 = ExactValue.fromSurd(Rational.one(), 8n);
  const s2 = ExactValue.fromSurd(Rational.one(), 2n);
  assert.equal(s8.add(s2).equals(ExactValue.fromSurd(Rational.of(3n, 1n), 2n)), true);

  // (1 + sqrt(2))(1 - sqrt(2)) = -1
  const p = ExactValue.one().add(s2);
  const q = ExactValue.one().sub(s2);
  assert.equal(p.mul(q).asRational().toString(), "-1");

  // 1 / (sqrt(3) - sqrt(2)) = sqrt(3) + sqrt(2)
  const s3 = ExactValue.fromSurd(Rational.one(), 3n);
  const inv = ExactValue.one().div(s3.sub(s2));
  assert.equal(inv.equals(s3.add(s2)), true);

  // Nested radical sqrt(3 + 2*sqrt(2)) = 1 + sqrt(2)
  const nested = ExactValue.fromInt(3).add(ExactValue.fromSurd(Rational.of(2n, 1n), 2n)).sqrt();
  assert.equal(nested.equals(ExactValue.one().add(s2)), true);

  // Exact trig 15 deg: sin(15°) = (sqrt(6) - sqrt(2))/4
  const sin15 = exactTrig15(1).sin;
  assert.ok(Math.abs(sin15.toNumber() - Math.sin(Math.PI / 12)) < 1e-15);
  assert.equal(sin15.surds.get("6").toString(), "1/4");
  assert.equal(sin15.surds.get("2").toString(), "-1/4");
});

test("ComplexValue: exact rectangular arithmetic and transcendental checks", () => {
  const one = ExactValue.one();
  const z1 = ComplexValue.fromExact(one, one);       // 1 + i
  const z2 = ComplexValue.fromExact(one, one.neg()); // 1 - i
  const quot = z1.div(z2);                           // i
  assert.equal(quot.re, 0);
  assert.equal(quot.im, 1);
  assert.equal(quot.exactIm.asRational().toString(), "1");

  // sqrt(-4) = 2i
  const sqNeg = ComplexValue.fromExact(ExactValue.fromInt(-4), ExactValue.zero()).sqrt();
  assert.equal(sqNeg.re, 0);
  assert.equal(sqNeg.im, 2);

  // |3 + 4i| exact = 5
  const z34 = ComplexValue.fromExact(ExactValue.fromInt(3), ExactValue.fromInt(4));
  assert.equal(z34.absExact().asRational().toString(), "5");
});

test("BaseN: 32-bit two's complement, arithmetic, and logical operators", () => {
  assert.equal(evaluateBaseN("FF + 1", 16), 256);
  assert.equal(evaluateBaseN("1010 AND 1100", 2), 0b1000);
  assert.equal(evaluateBaseN("1010 OR 1100", 2), 0b1110);
  assert.equal(evaluateBaseN("1010 XOR 1100", 2), 0b0110);
  assert.equal(evaluateBaseN("NOT 0", 10), -1);
  assert.equal(evaluateBaseN("NEG 5", 10), -5);
  assert.equal(evaluateBaseN("d#10 + h#A * b#10", 10), 30);
  assert.deepEqual(formatAllBases(-1), {
    DEC: "-1",
    HEX: "FFFFFFFF",
    BIN: "11111111111111111111111111111111",
    OCT: "37777777777",
  });
  assert.throws(() => evaluateBaseN("5 / 0", 10), (e) => e.type === ERROR_TYPES.MATH);
});
