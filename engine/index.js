(function (global) {
  "use strict";

  const isNode = typeof module !== "undefined" && module.exports;

  const Errors = isNode ? require("./errors.js") : global.EngineErrors;
  const RationalMod = isNode ? require("./numbers/rational.js") : global.EngineRational;
  const BigDecimalMod = isNode ? require("./numbers/bigdecimal.js") : global.EngineBigDecimal;
  const SymbolicMod = isNode ? require("./numbers/symbolic.js") : global.EngineSymbolic;
  const ComplexMod = isNode ? require("./numbers/complex.js") : global.EngineComplex;
  const BaseNMod = isNode ? require("./numbers/basen.js") : global.EngineBaseN;
  const TokenizerMod = isNode ? require("./parser/tokenizer.js") : global.EngineTokenizer;
  const ParserMod = isNode ? require("./parser/parser.js") : global.EngineParser;
  const NumericalMod = isNode ? require("./evaluator/numerical.js") : global.EngineNumerical;
  const EvaluatorMod = isNode ? require("./evaluator/evaluator.js") : global.EngineEvaluator;
  const FormatterMod = isNode ? require("./format/formatter.js") : global.EngineFormatter;
  const SettingsMod = isNode ? require("./settings/settings.js") : global.EngineSettings;

  const Engine = {
    ...Errors,
    ...RationalMod,
    ...BigDecimalMod,
    ...SymbolicMod,
    ...ComplexMod,
    ...BaseNMod,
    ...TokenizerMod,
    ...ParserMod,
    ...NumericalMod,
    ...EvaluatorMod,
    ...FormatterMod,
    ...SettingsMod,
  };

  if (isNode) {
    module.exports = Engine;
  }
  global.CalcCore = Engine;
})(typeof globalThis !== "undefined" ? globalThis : window);
