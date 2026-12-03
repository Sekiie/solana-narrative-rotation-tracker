'use strict';

const scoringLib = (typeof require === 'function' && typeof module !== 'undefined')
  ? require('./scoring')
  : globalThis.Scoring;
// Aliased names: classic browser scripts share one global scope, and
// scoring.js already declares buildRecap/summarizeNarrative there.
const buildRecapFn = scoringLib.buildRecap;
const summarizeNarrativeFn = scoringLib.summarizeNarrative;

const NARRATIVES = [
  { id: 'solana-meme', label: 'Solana Meme', categories: ['solana-meme-coins'], solanaNative: true, blurb: 'Solana-native meme tokens tracked by CoinGecko.' },
  { id: 'pump-fun', label: 'Pump.fun', categories: ['pump-fun'], solanaNative: true, blurb: 'Launchpad-born Solana tokens in the Pump.fun ecosystem category.' },
  { id: 'ai', label: 'AI', categories: ['artificial-intelligence'], blurb: 'AI tokens that are also in the Solana ecosystem universe.' },
  { id: 'ai-agents', label: 'AI Agents', categories: ['ai-agents'], blurb: 'Agent-framework and agent-token exposure inside Solana.' },
  { id: 'depin', label: 'DePIN', categories: ['depin'], blurb: 'Physical infrastructure networks with Solana ecosystem presence.' },
  { id: 'dex', label: 'DEX & Aggregators', categories: ['decentralized-exchange', 'dex-aggregator'], blurb: 'Solana trading venues and routing layers.' },
  { id: 'staking-yield', label: 'Staking & Yield', categories: ['liquid-staking-tokens', 'liquid-staking-governance-tokens', 'yield-farming'], blurb: 'Liquid staking and yield-bearing Solana exposure.' },
  { id: 'rwa', label: 'RWA', categories: ['real-world-assets-rwa', 'rwa-protocol'], blurb: 'Tokenized real-world asset protocols touching Solana.' },
  { id: 'gaming', label: 'Gaming', categories: ['gaming'], blurb: 'GameFi tokens in the Solana ecosystem universe.' },
  { id: 'token-2022', label: 'Token-2022', categories: ['token-2022'], solanaNative: true, blurb: 'Tokens using Solana Token-2022 extensions.' }
];

function sampleToken(id, symbol, name, marketCap, volume, c24, c7, c30, ath) {
  return {
    id,
    symbol,
    name,
    image: '',
    current_price: 1,
    market_cap: marketCap,
    market_cap_rank: null,
    total_volume: volume,
    price_change_percentage_24h: c24,
    price_change_percentage_24h_in_currency: c24,
    price_change_percentage_7d_in_currency: c7,
    price_change_percentage_30d_in_currency: c30,
    ath_change_percentage: ath,
    sparkline_in_7d: { price: [1, 1 + c7 / 300, 1 + c7 / 200, 1 + c24 / 100, 1 + c7 / 100] },
    last_updated: new Date().toISOString()
  };
}

function buildSampleDashboard(reason) {
  const byNarrative = {
    'solana-meme': [sampleToken('sample-nova', 'nova', 'Sample Nova', 420000000, 88000000, 8.4, 12.2, -18.5, -64), sampleToken('sample-orbit', 'orbit', 'Sample Orbit', 180000000, 31000000, 4.1, 6.8, -9.4, -58)],
    'pump-fun': [sampleToken('sample-launch', 'lnch', 'Sample Launch', 95000000, 42000000, 11.8, -3.2, -31, -82)],
    ai: [sampleToken('sample-cortex', 'ctx', 'Sample Cortex', 260000000, 24000000, 2.6, 9.1, 14.4, -41)],
    'ai-agents': [sampleToken('sample-agent', 'agnt', 'Sample Agent', 120000000, 19000000, -1.4, 5.5, 8.2, -52)],
    depin: [sampleToken('sample-mesh', 'mesh', 'Sample Mesh', 310000000, 17000000, 1.9, 3.4, -6.1, -47)],
    dex: [sampleToken('sample-route', 'route', 'Sample Route', 540000000, 61000000, 3.8, 7.7, 4.9, -38)],
    'staking-yield': [sampleToken('sample-stake', 'stake', 'Sample Stake', 220000000, 9000000, 0.8, 2.1, -2.8, -35)],
    rwa: [sampleToken('sample-vault', 'vault', 'Sample Vault', 150000000, 6000000, 1.2, 1.8, 3.6, -29)],
    gaming: [sampleToken('sample-quest', 'quest', 'Sample Quest', 80000000, 7000000, -3.6, -5.4, -12.2, -71)],
    'token-2022': [sampleToken('sample-ext', 'ext', 'Sample Extension', 60000000, 5000000, 5.9, 10.4, -4.4, -44)]
  };

  const dashboard = {
    generatedAt: new Date().toISOString(),
    source: 'sample',
    keyMode: 'sample',
    warnings: [reason || 'Live CoinGecko data unavailable; showing clearly labeled sample data with fictional tokens.'],
    solana: {
      price: null,
      change24h: 2.4,
      change7d: 5.1,
      change30d: -8.6,
      universeMarketCap: 42000000000,
      universeVolume24h: 3100000000,
      universeChange24h: 2.1,
      tokenCount: 250
    },
    narratives: NARRATIVES.map((definition) => summarizeNarrativeFn(definition, byNarrative[definition.id] || [])),
    trendingPools: [
      { id: 'sample-pool-1', name: 'NOVA / SOL', dex: 'Sample DEX', priceChange24h: 8.4, volume24h: 2400000, reserveUsd: 1800000, tx24h: 4200 },
      { id: 'sample-pool-2', name: 'ROUTE / SOL', dex: 'Sample DEX', priceChange24h: 3.8, volume24h: 1900000, reserveUsd: 2600000, tx24h: 3100 }
    ],
    methodology: 'Sample preview uses the same scoring code as live mode, but all token names and values are fictional.'
  };
  dashboard.recap = buildRecapFn(dashboard);
  return dashboard;
}

const sampleDataApi = { NARRATIVES, buildSampleDashboard };

if (typeof module !== 'undefined' && module.exports) {
  module.exports = sampleDataApi;
}
if (typeof globalThis !== 'undefined') {
  globalThis.SampleData = sampleDataApi;
}
