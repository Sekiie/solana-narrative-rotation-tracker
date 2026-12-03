'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  activityScore,
  buildRecap,
  median,
  percentPositive,
  rotationLabel,
  summarizeNarrative,
  tokenScore,
  weightedAverage
} = require('../src/scoring');

function token(overrides = {}) {
  return {
    id: 'sample-token',
    symbol: 'smp',
    name: 'Sample Token',
    current_price: 2,
    market_cap: 100000000,
    total_volume: 10000000,
    price_change_percentage_24h_in_currency: 5,
    price_change_percentage_7d_in_currency: 10,
    price_change_percentage_30d_in_currency: -5,
    ath_change_percentage: -40,
    ...overrides
  };
}

test('weightedAverage ignores missing values and non-positive weights', () => {
  assert.equal(weightedAverage([{ value: 10, weight: 1 }, { value: 20, weight: 3 }, { value: null, weight: 9 }, { value: 99, weight: 0 }]), 17.5);
});

test('median and percentPositive handle sparse market data', () => {
  assert.equal(median([3, 1, null, 2]), 2);
  assert.equal(percentPositive([1, -2, 3, null]), 66.66666666666666);
});

test('activityScore rises with volume-to-market-cap ratio and caps at 100', () => {
  assert.equal(activityScore(0), 0);
  assert.ok(activityScore(0.02) < activityScore(0.1));
  assert.equal(activityScore(2), 100);
});

test('tokenScore rewards positive multi-window momentum', () => {
  const strong = tokenScore(token({ price_change_percentage_24h_in_currency: 12, price_change_percentage_7d_in_currency: 25, price_change_percentage_30d_in_currency: 35 }));
  const weak = tokenScore(token({ price_change_percentage_24h_in_currency: -12, price_change_percentage_7d_in_currency: -25, price_change_percentage_30d_in_currency: -35 }));
  assert.ok(strong > weak);
});

test('rotationLabel distinguishes fresh rotation from extended momentum', () => {
  assert.equal(rotationLabel({ change24h: 4, change30d: -20 }), 'Fresh rotation');
  assert.equal(rotationLabel({ change24h: 4, change30d: 20 }), 'Extended momentum');
  assert.equal(rotationLabel({ change24h: -4, change30d: 20 }), 'Cooling after run');
});

test('summarizeNarrative aggregates weighted changes, breadth, drawdown, and movers', () => {
  const summary = summarizeNarrative(
    { id: 'ai', label: 'AI', categories: ['artificial-intelligence'], blurb: 'AI' },
    [
      token({ id: 'a', symbol: 'a', market_cap: 300, total_volume: 30, price_change_percentage_24h_in_currency: 10, price_change_percentage_7d_in_currency: 20, price_change_percentage_30d_in_currency: -10, ath_change_percentage: -20 }),
      token({ id: 'b', symbol: 'b', market_cap: 100, total_volume: 5, price_change_percentage_24h_in_currency: -10, price_change_percentage_7d_in_currency: -5, price_change_percentage_30d_in_currency: -30, ath_change_percentage: -80 })
    ]
  );
  assert.equal(summary.metrics.marketCap, 400);
  assert.equal(summary.metrics.volume24h, 35);
  assert.equal(summary.metrics.change24h, 5);
  assert.equal(summary.metrics.breadth7d, 50);
  assert.equal(summary.metrics.athDrawdown, -50);
  assert.equal(summary.topMovers[0].id, 'a');
  assert.equal(summary.drivers[0].id, 'a');
  assert.match(summary.insight, /contributed/);
  assert.ok(summary.metrics.score >= 0 && summary.metrics.score <= 100);
});

test('buildRecap labels sample data and includes CoinGecko attribution for live data', () => {
  const narrative = summarizeNarrative({ id: 'dex', label: 'DEX', categories: ['decentralized-exchange'], blurb: 'DEX' }, [token()]);
  const sample = buildRecap({ generatedAt: '2026-12-03T00:00:00.000Z', source: 'sample', solana: { change24h: 1, universeChange24h: 2 }, narratives: [narrative] });
  assert.match(sample, /Sample-data preview only/);
  const live = buildRecap({ generatedAt: '2026-12-03T00:00:00.000Z', source: 'live', solana: { change24h: 1, universeChange24h: 2 }, narratives: [narrative] });
  assert.match(live, /Data provided by CoinGecko/);
});
