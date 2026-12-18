(function (global) {
  "use strict";

  function simulateDice(trials = 100, numDice = 1, rng = Math.random) {
    const nTrials = Math.max(1, Math.min(10000, Math.floor(trials)));
    const diceCount = Math.max(1, Math.min(3, Math.floor(numDice)));
    const minSum = diceCount;
    const maxSum = diceCount * 6;
    const counts = {};
    for (let s = minSum; s <= maxSum; s++) counts[s] = 0;

    let total = 0;
    for (let t = 0; t < nTrials; t++) {
      let sum = 0;
      for (let d = 0; d < diceCount; d++) {
        sum += Math.floor(rng() * 6) + 1;
      }
      counts[sum]++;
      total += sum;
    }

    const rows = Object.keys(counts).map((k) => {
      const outcome = Number(k);
      const count = counts[outcome];
      return {
        label: String(outcome),
        count,
        prob: count / nTrials,
      };
    });

    return {
      kind: "dice",
      trials: nTrials,
      diceCount,
      mean: total / nTrials,
      rows,
    };
  }

  function simulateCoin(trials = 100, numCoins = 1, rng = Math.random) {
    const nTrials = Math.max(1, Math.min(10000, Math.floor(trials)));
    const coinsCount = Math.max(1, Math.min(3, Math.floor(numCoins)));
    const counts = {};
    for (let h = 0; h <= coinsCount; h++) counts[h] = 0;

    for (let t = 0; t < nTrials; t++) {
      let heads = 0;
      for (let c = 0; c < coinsCount; c++) {
        if (rng() < 0.5) heads++;
      }
      counts[heads]++;
    }

    const rows = Object.keys(counts).map((k) => {
      const h = Number(k);
      const label = coinsCount === 1 ? (h === 1 ? "H" : "T") : `${h}H`;
      const count = counts[h];
      return {
        label,
        count,
        prob: count / nTrials,
      };
    });

    return {
      kind: "coin",
      trials: nTrials,
      coinsCount,
      rows,
    };
  }

  function renderBarChartSvg(simResult, w = 236, h = 68) {
    if (!simResult || !simResult.rows || !simResult.rows.length) {
      return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"></svg>`;
    }
    const padX = 10;
    const padTop = 6;
    const padBot = 14;
    const iw = w - 2 * padX;
    const ih = h - padTop - padBot;
    const rows = simResult.rows;
    const maxCount = Math.max(1, ...rows.map((r) => r.count));
    const bw = iw / rows.length;

    const bars = rows.map((r, i) => {
      const bh = (r.count / maxCount) * ih;
      const x = (padX + i * bw + 2).toFixed(1);
      const y = (padTop + ih - bh).toFixed(1);
      const barW = Math.max(3, bw - 4).toFixed(1);
      const tx = (padX + i * bw + bw / 2).toFixed(1);
      return `<rect x="${x}" y="${y}" width="${barW}" height="${bh.toFixed(1)}" fill="#18231a" opacity="0.85"/>` +
        `<text x="${tx}" y="${h - 3}" text-anchor="middle" font-size="8" fill="#18231a">${r.label}</text>`;
    }).join("");

    return `<svg class="mathbox-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <line x1="${padX}" y1="${padTop + ih}" x2="${w - padX}" y2="${padTop + ih}" stroke="#18231a" stroke-width="1"/>
      ${bars}
    </svg>`;
  }

  function createMathBoxState() {
    return {
      mode: "dice", // "dice" | "coin"
      trials: "60",
      count: 1, // 1..3 dice or coins
      view: "TABLE", // "TABLE" | "CHART"
      result: simulateDice(60, 1),
    };
  }

  const api = {
    simulateDice,
    simulateCoin,
    renderBarChartSvg,
    createMathBoxState,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  global.AppMathBox = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
