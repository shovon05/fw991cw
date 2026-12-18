(function (global) {
  "use strict";

  // Standard ISO/IEC 18004 byte-mode QR encoder (Versions 1..10, ECC Level L)
  // Generates scannable QR SVGs offline with zero external dependencies.

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = new Uint8Array(data.length + ecLen);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 1; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // Version table for ECC Level L: [version, totalCodewords, ecPerBlock, blocksG1, dataPerBlockG1, blocksG2, dataPerBlockG2, alignCoords]
  const VERSION_SPECS = [
    null,
    [1, 26, 7, 1, 19, 0, 0, []],
    [2, 44, 10, 1, 34, 0, 0, [6, 18]],
    [3, 70, 15, 1, 55, 0, 0, [6, 22]],
    [4, 100, 20, 1, 80, 0, 0, [6, 26]],
    [5, 134, 26, 1, 108, 0, 0, [6, 30]],
    [6, 172, 18, 2, 68, 0, 0, [6, 34]],
    [7, 196, 20, 2, 78, 0, 0, [6, 22, 38]],
    [8, 242, 24, 2, 97, 0, 0, [6, 24, 42]],
    [9, 292, 30, 2, 116, 0, 0, [6, 26, 46]],
    [10, 346, 18, 2, 68, 2, 69, [6, 28, 50]],
  ];

  function toUtf8Bytes(str) {
    if (typeof global.TextEncoder !== "undefined") {
      return Array.from(new global.TextEncoder().encode(str));
    }
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      if (c < 128) bytes.push(c);
      else if (c < 2048) bytes.push(192 | (c >> 6), 128 | (c & 63));
      else bytes.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63));
    }
    return bytes;
  }

  function pickVersion(byteLen) {
    for (let v = 1; v < VERSION_SPECS.length; v++) {
      const [, , , b1, d1, b2, d2] = VERSION_SPECS[v];
      const cap = b1 * d1 + b2 * d2;
      const headerBits = v <= 9 ? 12 : 20; // 4-bit mode + 8/16-bit length
      if (Math.ceil((headerBits + byteLen * 8 + 4) / 8) <= cap) return v;
    }
    return 10;
  }

  function buildCodewords(bytes, version) {
    const [, , ecPerBlock, b1, d1, b2, d2] = VERSION_SPECS[version];
    const dataCap = b1 * d1 + b2 * d2;
    const maxBytes = dataCap - (version <= 9 ? 2 : 3);
    const trimmed = bytes.slice(0, maxBytes);

    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(trimmed.length, version <= 9 ? 8 : 16);
    for (const b of trimmed) pushBits(b, 8);
    const totalBits = dataCap * 8;
    for (let i = 0; i < 4 && bits.length < totalBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    const padBytes = [0xec, 0x11];
    let pi = 0;
    while (bits.length < totalBits) {
      pushBits(padBytes[pi % 2], 8);
      pi++;
    }

    const dataBytes = new Uint8Array(dataCap);
    for (let i = 0; i < dataCap; i++) {
      let v = 0;
      for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b];
      dataBytes[i] = v;
    }

    // Split into RS blocks & interleave
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < b1; i++) {
      const blk = dataBytes.slice(offset, offset + d1);
      offset += d1;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }
    for (let i = 0; i < b2; i++) {
      const blk = dataBytes.slice(offset, offset + d2);
      offset += d2;
      dataBlocks.push(blk);
      ecBlocks.push(rsEncode(blk, ecPerBlock));
    }

    const out = [];
    const maxDataLen = Math.max(d1, d2);
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) if (i < blk.length) out.push(blk[i]);
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const blk of ecBlocks) out.push(blk[i]);
    }
    return out;
  }

  function makeMatrix(version) {
    const size = version * 4 + 17;
    const mod = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const reserved = Array.from({ length: size }, () => new Uint8Array(size));

    const setMod = (r, c, val, isFunc = true) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mod[r][c] = val ? 1 : 0;
      if (isFunc) reserved[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const isDark =
            inBox && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setMod(r, c, isDark, true);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      if (!reserved[6][i]) setMod(6, i, i % 2 === 0, true);
      if (!reserved[i][6]) setMod(i, 6, i % 2 === 0, true);
    }

    // Alignment patterns
    const coords = VERSION_SPECS[version][7];
    for (const ar of coords) {
      for (const ac of coords) {
        if (reserved[ar][ac]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            setMod(ar + dr, ac + dc, dark, true);
          }
        }
      }
    }

    // Dark module & reserve format info areas
    setMod(size - 8, 8, 1, true);
    for (let i = 0; i < 9; i++) {
      if (i !== 6) {
        if (!reserved[8][i]) setMod(8, i, 0, true);
        if (!reserved[i][8]) setMod(i, 8, 0, true);
      }
    }
    for (let i = 0; i < 8; i++) {
      setMod(8, size - 1 - i, 0, true);
      if (i < 7) setMod(size - 1 - i, 8, 0, true);
    }

    // Version info (>= 7)
    if (version >= 7) {
      const remBits = version;
      let v = remBits << 12;
      const poly = 0x1f25;
      for (let i = 5; i >= 0; i--) {
        if (v & (1 << (i + 12))) v ^= poly << i;
      }
      const verInfo = (remBits << 12) | v;
      for (let i = 0; i < 18; i++) {
        const bit = (verInfo >> i) & 1;
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        setMod(r, c, bit, true);
        setMod(c, r, bit, true);
      }
    }

    return { size, mod, reserved };
  }

  function applyFormatInfo(mod, size, maskPattern) {
    // ECC Level L (01) + maskPattern (3 bits) -> 15-bit BCH + XOR 0x5412
    const data = (0b01 << 3) | maskPattern;
    let rem = data << 10;
    const poly = 0x537;
    for (let i = 4; i >= 0; i--) {
      if (rem & (1 << (i + 10))) rem ^= poly << i;
    }
    const bits = ((data << 10) | rem) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const dark = (bits >> i) & 1;
      if (i < 6) mod[i][8] = dark;
      else if (i < 8) mod[i + 1][8] = dark;
      else mod[size - 15 + i][8] = dark;

      if (i < 8) mod[8][size - 1 - i] = dark;
      else if (i < 9) mod[8][15 - i] = dark;
      else mod[8][14 - i] = dark;
    }
  }

  function encodeQRMatrix(text) {
    const bytes = toUtf8Bytes(String(text || ""));
    const version = pickVersion(bytes.length);
    const codewords = buildCodewords(bytes, version);
    const { size, mod, reserved } = makeMatrix(version);

    // Place data bits (right-to-left 2-col zigzag) with mask 0 ((r + c) % 2 === 0)
    const maskId = 0;
    let bitIdx = 0;
    let dirUp = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < size; i++) {
        const r = dirUp ? size - 1 - i : i;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (reserved[r][c]) continue;
          const bytePos = bitIdx >> 3;
          const rawBit = bytePos < codewords.length ? (codewords[bytePos] >> (7 - (bitIdx & 7))) & 1 : 0;
          const maskBit = (r + c) % 2 === 0 ? 1 : 0;
          mod[r][c] = rawBit ^ maskBit;
          bitIdx++;
        }
      }
      dirUp = !dirUp;
    }
    applyFormatInfo(mod, size, maskId);
    return { size, version, matrix: mod };
  }

  function renderQRSvg(text, pxSize = 180) {
    const { size, matrix } = encodeQRMatrix(text);
    const quiet = 4;
    const full = size + quiet * 2;
    const rects = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (matrix[r][c] === 1) {
          rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`);
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${pxSize}" height="${pxSize}" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges"><rect width="${full}" height="${full}" fill="#ffffff"/><g fill="#111111">${rects.join("")}</g></svg>`;
  }

  function toBase64Url(str) {
    const bytes = toUtf8Bytes(str);
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    const b64 = typeof global.btoa === "function" ? global.btoa(bin) : global.Buffer.from(bytes).toString("base64");
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromBase64Url(token) {
    const b64 = token.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((token.length + 3) % 4);
    if (typeof global.atob === "function") {
      const bin = global.atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      if (typeof global.TextDecoder !== "undefined") return new global.TextDecoder().decode(bytes);
      return String.fromCharCode(...bytes);
    }
    return global.Buffer.from(b64, "base64").toString("utf8");
  }

  function encodeStateUrl(payload, origin = "https://fw991cw.local/") {
    const json = JSON.stringify(payload);
    const hash = "#qr=" + toBase64Url(json);
    const base = String(origin).split("#")[0];
    return base + hash;
  }

  function decodeUrlHash(hashStr) {
    const h = String(hashStr || "");
    const m = /#?qr=([A-Za-z0-9\-_]+)/.exec(h);
    if (!m) return null;
    try {
      return JSON.parse(fromBase64Url(m[1]));
    } catch (_) {
      return null;
    }
  }

  const api = {
    encodeQRMatrix,
    renderQRSvg,
    encodeStateUrl,
    decodeUrlHash,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.UiQRCode = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
