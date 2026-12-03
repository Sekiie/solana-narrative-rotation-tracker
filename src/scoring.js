'use strict';

function finiteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function weightedAverage(items) {
  let total = 0;
  let weight = 0;
  for (const item of items) {
    const value = finiteNumber(item.value);
    const w = finiteNumber(item.weight);
    if (value === null || w === null || w <= 0) continue;
    total += value * w;
    weight += w;
  }
  return weight > 0 ? total / weight : null;
}

function median(values) {
  const clean = values.map(finiteNumber).filter((v) => v !== null).sort((a, b) => a - b);
  if (!clean.length) return null;
  const mid = Math.floor(clean.length / 2);
  return clean.length % 2 ? clean[mid] : (clean[mid - 1] + clean[mid]) / 2;
}

function percentPositive(values) {
  const clean = values.map(finiteNumber).filter((v) => v !== null);
  if (!clean.length) return null;
  return (clean.filter((v) => v > 0).length / clean.length) * 100;
}

function changeOf(token, window) {
  if (!token) return null;
  if (window === '24h') return finiteNumber(token.price_change_percentage_24h_in_currency ?? token.price_change_percentage_24h);
  if (window === '7d') return finiteNumber(token.price_change_percentage_7d_in_currency);
  if (window === '30d') return finiteNumber(token.price_change_percentage_30d_in_currency);
  return null;
}

function weightedChange(tokens, window) {
  return weightedAverage(tokens.map((token) => ({
    value: changeOf(token, window),
    weight: Math.max(finiteNumber(token.market_cap) || 0, 1)
  })));
}

function normalizeChange(value, cap) {
  const n = finiteNumber(value);
  if (n === null) return 50;
  return ((clamp(n, -cap, cap) + cap) / (2 * cap)) * 100;
}

function activityScore(volumeToMarketCap) {
  const ratio = finiteNumber(volumeToMarketCap);
  if (ratio === null || ratio <= 0) return 0;
  const points = [
    [0, 0],
    [0.005, 18],
    [0.02, 38],
    [0.05, 55],
    [0.1, 68],
    [0.25, 82],
    [0.5, 92],
    [1, 100]
  ];
  for (let i = 1; i < points.length; i += 1) {
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    if (ratio <= x2) {
      const t = (Math.log10(ratio + 1e-9) - Math.log10(x1 + 1e-9)) / (Math.log10(x2 + 1e-9) - Math.log10(x1 + 1e-9));
      return clamp(y1 + t * (y2 - y1), 0, 100);
    }
  }
  return 100;
}

function tokenScore(token) {
  const trend = normalizeChange(changeOf(token, '24h'), 20) * 0.45
    + normalizeChange(changeOf(token, '7d'), 40) * 0.35
    + normalizeChange(changeOf(token, '30d'), 60) * 0.2;
  const mcap = finiteNumber(token.market_cap);
  const volume = finiteNumber(token.total_volume);
  const activity = activityScore(mcap && volume ? volume / mcap : null);
  const ath = finiteNumber(token.ath_change_percentage);
  const resilience = ath === null ? 50 : clamp(100 + clamp(ath, -95, 0), 5, 100);
  return Math.round((trend * 0.62 + activity * 0.23 + resilience * 0.15) * 10) / 10;
}

function rotationLabel(metrics) {
  const d1 = metrics.change24h;
  const d30 = metrics.change30d;
  if (d1 === null || d30 === null) return 'Insufficient history';
  if (d1 > 2 && d30 < -10) return 'Fresh rotation';
  if (d1 > 2 && d30 > 10) return 'Extended momentum';
  if (d1 < -2 && d30 > 10) return 'Cooling after run';
  if (d1 < -2 && d30 < -10) return 'Broad drawdown';
  return 'Mixed rotation';
}

function heatLabel(score) {
  if (score >= 68) return 'Heating up';
  if (score >= 55) return 'Constructive';
  if (score <= 32) return 'Cooling';
  if (score <= 45) return 'Soft';
  return 'Mixed';
}

function summarizeNarrative(definition, tokens) {
  const cleanTokens = [...tokens]
    .filter((token) => token && token.id)
    .map((token) => ({ ...token, score: tokenScore(token) }))
    .sort((a, b) => (finiteNumber(b.market_cap) || 0) - (finiteNumber(a.market_cap) || 0));

  const marketCap = cleanTokens.reduce((sum, token) => sum + (finiteNumber(token.market_cap) || 0), 0);
  const volume24h = cleanTokens.reduce((sum, token) => sum + (finiteNumber(token.total_volume) || 0), 0);
  const volumeToMarketCap = marketCap > 0 ? volume24h / marketCap : null;
  const change24h = weightedChange(cleanTokens, '24h');
  const change7d = weightedChange(cleanTokens, '7d');
  const change30d = weightedChange(cleanTokens, '30d');
  const breadth7d = percentPositive(cleanTokens.map((token) => changeOf(token, '7d')));
  const breadth24h = percentPositive(cleanTokens.map((token) => changeOf(token, '24h')));
  const athDrawdown = median(cleanTokens.map((token) => token.ath_change_percentage));

  const trend = normalizeChange(change24h, 20) * 0.45
    + normalizeChange(change7d, 40) * 0.35
    + normalizeChange(change30d, 60) * 0.2;
  const activity = activityScore(volumeToMarketCap);
  const breadth = breadth7d === null ? 50 : breadth7d;
  const resilience = athDrawdown === null ? 50 : clamp(100 + clamp(athDrawdown, -95, 0), 5, 100);
  const score = Math.round((trend * 0.5 + activity * 0.25 + breadth * 0.15 + resilience * 0.1) * 10) / 10;

  const topMovers = [...cleanTokens]
    .sort((a, b) => (changeOf(b, '24h') ?? -Infinity) - (changeOf(a, '24h') ?? -Infinity))
    .slice(0, 3)
    .map((token) => ({ id: token.id, symbol: token.symbol, name: token.name, change24h: changeOf(token, '24h'), score: token.score }));

  const drivers = [...cleanTokens]
    .map((token) => {
      const change24h = changeOf(token, '24h');
      const contribution = marketCap > 0 && change24h !== null
        ? ((finiteNumber(token.market_cap) || 0) / marketCap) * change24h
        : null;
      return { id: token.id, symbol: token.symbol, name: token.name, change24h, contribution };
    })
    .filter((driver) => driver.contribution !== null)
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
    .slice(0, 3);

  const metrics = {
    marketCap,
    volume24h,
    volumeToMarketCap,
    change24h,
    change7d,
    change30d,
    breadth24h,
    breadth7d,
    athDrawdown,
    tokenCount: cleanTokens.length,
    score,
    heat: heatLabel(score),
    rotation: rotationLabel({ change24h, change30d })
  };

  const insight = drivers.length
    ? `${definition.label} is ${rotationLabel({ change24h, change30d }).toLowerCase()}: ${drivers.map((d) => `${String(d.symbol || d.id).toUpperCase()} contributed ${d.contribution >= 0 ? '+' : ''}${d.contribution.toFixed(2)} pts to the weighted 24h move`).join('; ')}. Breadth is ${breadth7d === null ? 'unavailable' : `${breadth7d.toFixed(0)}% positive over 7d`}, with volume/market cap at ${volumeToMarketCap === null ? 'n/a' : volumeToMarketCap.toFixed(3)}.`
    : `${definition.label} has insufficient tracked Solana tokens for a driver-level read yet.`;

  return {
    id: definition.id,
    label: definition.label,
    blurb: definition.blurb,
    categories: definition.categories,
    metrics,
    insight,
    drivers,
    topMovers,
    tokens: cleanTokens.slice(0, 30)
  };
}

function formatPct(value) {
  const n = finiteNumber(value);
  if (n === null) return 'n/a';
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function buildRecap(dashboard) {
  const narratives = [...(dashboard.narratives || [])].sort((a, b) => b.metrics.score - a.metrics.score);
  const hottest = narratives[0];
  const coldest = narratives[narratives.length - 1];
  const sol = dashboard.solana || {};
  const date = new Date(dashboard.generatedAt || Date.now()).toISOString().slice(0, 10);
  const lines = [
    `Solana Narrative Rotation — ${date}`,
    `SOL ${formatPct(sol.change24h)} in 24h; tracked Solana universe ${formatPct(sol.universeChange24h)} (market-cap weighted).`
  ];
  if (hottest) {
    lines.push(`Hottest narrative: ${hottest.label} (score ${hottest.metrics.score}/100, ${formatPct(hottest.metrics.change24h)} 24h, ${formatPct(hottest.metrics.change7d)} 7d, volume/market cap ${hottest.metrics.volumeToMarketCap === null ? 'n/a' : hottest.metrics.volumeToMarketCap.toFixed(3)}). Signal: ${hottest.metrics.rotation}.`);
    if (hottest.topMovers && hottest.topMovers.length) {
      lines.push(`Top movers there: ${hottest.topMovers.map((m) => `${String(m.symbol || m.id).toUpperCase()} ${formatPct(m.change24h)}`).join(', ')}.`);
    }
  }
  if (coldest && coldest !== hottest) {
    lines.push(`Coolest narrative: ${coldest.label} (score ${coldest.metrics.score}/100, ${formatPct(coldest.metrics.change24h)} 24h).`);
  }
  lines.push(dashboard.source === 'sample'
    ? 'Sample-data preview only — not live market data.'
    : 'Data provided by CoinGecko; Solana pool context via GeckoTerminal.');
  return lines.join('\n');
}

const scoringApi = {
  activityScore,
  buildRecap,
  changeOf,
  clamp,
  formatPct,
  heatLabel,
  median,
  normalizeChange,
  percentPositive,
  rotationLabel,
  summarizeNarrative,
  tokenScore,
  weightedAverage,
  weightedChange
};

// Dual-environment export: Node (server/tests) and browser (static demo)
// share this exact scoring code so the two modes can never diverge.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = scoringApi;
}
if (typeof globalThis !== 'undefined') {
  globalThis.Scoring = scoringApi;
}
