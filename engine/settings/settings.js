(function (global) {
  "use strict";

  const ANGLE_MODES = ["DEG", "RAD", "GRAD"];
  const NUMBER_FORMATS = ["NORM1", "NORM2", "FIX", "SCI"];
  const FRACTION_MODES = ["MIXED", "IMPROPER"];
  const COMPLEX_FORMATS = ["RECT", "POLAR"];

  const DEFAULT_SETTINGS = Object.freeze({
    angleMode: "DEG",
    numberFormat: "NORM1",
    fixDigits: 2,
    sciDigits: 3,
    engMode: false,
    engSymbol: false,
    fractionMode: "MIXED",
    complexFormat: "RECT",
    digitSeparator: false,
    exactMode: true,
    autoPowerOffMinutes: 10,
  });

  function createMemoryStorage() {
    const map = new Map();
    return {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
    };
  }

  function sanitizeSettings(raw = {}, fallback = DEFAULT_SETTINGS) {
    const s = { ...DEFAULT_SETTINGS, ...fallback };
    if (ANGLE_MODES.includes(raw.angleMode)) s.angleMode = raw.angleMode;
    if (NUMBER_FORMATS.includes(raw.numberFormat)) s.numberFormat = raw.numberFormat;
    if (Number.isInteger(raw.fixDigits) && raw.fixDigits >= 0 && raw.fixDigits <= 9) {
      s.fixDigits = raw.fixDigits;
    }
    if (Number.isInteger(raw.sciDigits) && raw.sciDigits >= 1 && raw.sciDigits <= 10) {
      s.sciDigits = raw.sciDigits;
    }
    if (typeof raw.engMode === "boolean") s.engMode = raw.engMode;
    if (typeof raw.engSymbol === "boolean") s.engSymbol = raw.engSymbol;
    if (FRACTION_MODES.includes(raw.fractionMode)) s.fractionMode = raw.fractionMode;
    if (COMPLEX_FORMATS.includes(raw.complexFormat)) s.complexFormat = raw.complexFormat;
    if (typeof raw.digitSeparator === "boolean") s.digitSeparator = raw.digitSeparator;
    if (typeof raw.exactMode === "boolean") s.exactMode = raw.exactMode;
    if ([0, 10, 60].includes(raw.autoPowerOffMinutes)) {
      s.autoPowerOffMinutes = raw.autoPowerOffMinutes;
    }
    return s;
  }

  class SettingsStore {
    constructor(storage = null, storageKey = "fw991cw_settings_v1") {
      this.storage = storage || createMemoryStorage();
      this.storageKey = storageKey;
      this.data = this.load();
    }

    get() {
      return { ...this.data };
    }

    update(patch) {
      this.data = sanitizeSettings(patch, this.data);
      this.save();
      return this.get();
    }

    cycleAngleMode() {
      const idx = ANGLE_MODES.indexOf(this.data.angleMode);
      return this.update({ angleMode: ANGLE_MODES[(idx + 1) % ANGLE_MODES.length] });
    }

    reset() {
      this.data = { ...DEFAULT_SETTINGS };
      try {
        this.storage.removeItem(this.storageKey);
      } catch (_) {
        // Ignore storage errors in sandboxed/private browsing
      }
      return this.get();
    }

    save() {
      try {
        this.storage.setItem(this.storageKey, JSON.stringify(this.data));
      } catch (_) {
        // Ignore storage errors
      }
    }

    load() {
      try {
        const raw = this.storage.getItem(this.storageKey);
        if (!raw) return { ...DEFAULT_SETTINGS };
        return sanitizeSettings(JSON.parse(raw));
      } catch (_) {
        return { ...DEFAULT_SETTINGS };
      }
    }
  }

  const api = {
    ANGLE_MODES,
    NUMBER_FORMATS,
    FRACTION_MODES,
    COMPLEX_FORMATS,
    DEFAULT_SETTINGS,
    sanitizeSettings,
    SettingsStore,
    createMemoryStorage,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.EngineSettings = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
