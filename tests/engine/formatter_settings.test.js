const test = require("node:test");
const assert = require("node:assert/strict");
const Engine = require("../../engine/index.js");

const {
  formatNumber,
  formatEngineering,
  formatDMS,
  formatExact,
  formatPrimeFactors,
  formatComplex,
  primeFactorize,
  ExactValue,
  Rational,
  ComplexValue,
  SettingsStore,
  createMemoryStorage,
} = Engine;

test("Formatter: Fix, Sci, Norm 1, Norm 2, 10+2, and Digit Separator", () => {
  assert.equal(formatNumber(1.236, { numberFormat: "FIX", fixDigits: 2 }).plain, "1.24");
  assert.equal(formatNumber(1234.5, { numberFormat: "SCI", sciDigits: 3 }).plain, "1.23×10^03");
  assert.equal(formatNumber(0.005, { numberFormat: "NORM1" }).plain, "5×10^-03");
  assert.equal(formatNumber(0.005, { numberFormat: "NORM2" }).plain, "0.005");
  assert.equal(formatNumber(1234567.89, { numberFormat: "NORM1", digitSeparator: true }).plain, "1,234,567.89");
});

test("Formatter: Engineering notation and SI symbols", () => {
  assert.equal(formatEngineering(1500, { engSymbol: false }).plain, "1.5×10^3");
  assert.equal(formatEngineering(1500, { engSymbol: true }).plain, "1.5k");
  assert.equal(formatEngineering(0.0000047, { engSymbol: true }).plain, "4.7µ");
  assert.equal(formatEngineering(2500000, { engSymbol: true }).plain, "2.5M");
});

test("Formatter: Exact mixed/improper fractions, surds, DMS, prime factors, complex", () => {
  const sevenThirds = ExactValue.fromRational(Rational.of(7n, 3n));
  assert.equal(formatExact(sevenThirds, { fractionMode: "MIXED" }).plain, "2 1/3");
  assert.equal(formatExact(sevenThirds, { fractionMode: "IMPROPER" }).plain, "7/3");

  const surd = ExactValue.fromSurd(Rational.of(1n, 2n), 2n);
  assert.equal(formatExact(surd).plain, "√2/2");

  assert.equal(formatDMS(12.5), "12°30'0\"");
  assert.equal(formatPrimeFactors(primeFactorize(360)).plain, "2³ × 3² × 5");

  const z = ComplexValue.fromExact(ExactValue.fromInt(3), ExactValue.fromInt(4));
  assert.equal(formatComplex(z, { angleMode: "DEG" }, false).plain, "3+4i");
  assert.ok(formatComplex(z, { angleMode: "DEG" }, true).plain.startsWith("5∠53.13"));
});

test("SettingsStore: defaults, validation, persistence, and memory reset", () => {
  const storage = createMemoryStorage();
  const store = new SettingsStore(storage);
  assert.equal(store.get().angleMode, "DEG");
  store.update({ angleMode: "RAD", numberFormat: "FIX", fixDigits: 4, digitSeparator: true });
  store.update({ fixDigits: 99 }); // invalid value ignored

  const reloaded = new SettingsStore(storage);
  assert.equal(reloaded.get().angleMode, "RAD");
  assert.equal(reloaded.get().numberFormat, "FIX");
  assert.equal(reloaded.get().fixDigits, 4);
  assert.equal(reloaded.get().digitSeparator, true);

  reloaded.reset();
  assert.equal(reloaded.get().angleMode, "DEG");
  assert.equal(reloaded.get().numberFormat, "NORM1");
});
