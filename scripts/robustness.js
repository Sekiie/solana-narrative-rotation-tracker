'use strict';

const { summarizeNarrative } = require('../src/scoring');
const { NARRATIVES } = require('../src/sampleData');

function token(id, marketCap, volume, c24, c7, c30, ath) {
  return {
    id,
    symbol: id.slice(0, 4),
    name: id,
    current_price: 1,
    market_cap: marketCap,
    total_volume: volume,
    price_change_percentage_24h_in_currency: c24,
    price_change_percentage_7d_in_currency: c7,
    price_change_percentage_30d_in_currency: c30,
    ath_change_percentage: ath
  };
}

const regimes = {
  memeLedRotation: {
    'solana-meme': [token('meme-a', 300, 90, 14, 18, -12, -55), token('meme-b', 120, 30, 8, 10, -20, -70)],
    depin: [token('depin-a', 200, 8, 1, 2, -4, -45)],
    ai: [token('ai-a', 250, 20, -2, -4, 6, -40)]
  },
  broadDrawdown: {
    'solana-meme': [token('meme-a', 300, 60, -12, -20, -35, -80)],
    depin: [token('depin-a', 200, 15, -8, -14, -25, -65)],
    ai: [token('ai-a', 250, 18, -10, -16, -28, -72)]
  },
  infrastructureBid: {
    'solana-meme': [token('meme-a', 300, 25, -1, -3, -15, -60)],
    depin: [token('depin-a', 200, 35, 9, 15, 12, -35), token('depin-b', 90, 12, 6, 9, 4, -42)],
    ai: [token('ai-a', 250, 30, 4, 7, 9, -38)]
  }
};

for (const [regime, byNarrative] of Object.entries(regimes)) {
  const ranked = NARRATIVES
    .filter((definition) => byNarrative[definition.id])
    .map((definition) => summarizeNarrative(definition, byNarrative[definition.id]))
    .sort((a, b) => b.metrics.score - a.metrics.score)
    .map((n) => `${n.label}:${n.metrics.score}/${n.metrics.rotation}`);
  console.log(`${regime}: ${ranked.join(' | ')}`);
}
