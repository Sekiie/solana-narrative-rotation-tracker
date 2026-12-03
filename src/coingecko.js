'use strict';

const { buildRecap, summarizeNarrative, weightedChange } = require('./scoring');
const { NARRATIVES, buildSampleDashboard } = require('./sampleData');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class CoinGeckoClient {
  constructor(options = {}) {
    this.apiKey = options.apiKey || process.env.COINGECKO_API_KEY || '';
    this.apiType = (options.apiType || process.env.COINGECKO_API_TYPE || 'demo').toLowerCase();
    this.fetchImpl = options.fetchImpl || fetch;
    this.minIntervalMs = options.minIntervalMs ?? (this.apiKey ? (this.apiType === 'pro' ? 180 : 650) : 13000);
    this.timeoutMs = options.timeoutMs ?? 25000;
    this.lastCallAt = 0;
    this.queue = Promise.resolve();
  }

  get keyMode() {
    if (!this.apiKey) return 'keyless';
    return this.apiType === 'pro' ? 'pro' : 'demo';
  }

  coinGeckoUrl(path) {
    const root = this.apiType === 'pro' && this.apiKey
      ? 'https://pro-api.coingecko.com/api/v3'
      : 'https://api.coingecko.com/api/v3';
    return `${root}${path}`;
  }

  headers() {
    const headers = { accept: 'application/json', 'user-agent': 'solana-narrative-rotation-tracker/1.0' };
    if (this.apiKey) {
      headers[this.apiType === 'pro' ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = this.apiKey;
    }
    return headers;
  }

  async requestJson(url, label) {
    const run = async () => {
      const wait = this.lastCallAt + this.minIntervalMs - Date.now();
      if (wait > 0) await sleep(wait);
      this.lastCallAt = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      let response;
      try {
        response = await this.fetchImpl(url, { headers: this.headers(), signal: controller.signal });
      } catch (error) {
        if (error?.name === 'AbortError') throw new Error(`${label} timed out after ${this.timeoutMs}ms`);
        throw error;
      } finally {
        clearTimeout(timer);
      }
      const text = await response.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = null; }
      if (!response.ok) {
        const message = data?.status?.error_message || data?.error || text.slice(0, 180) || response.statusText;
        const error = new Error(`${label} failed with HTTP ${response.status}: ${message}`);
        error.status = response.status;
        error.retryAfter = response.headers?.get?.('retry-after') || null;
        throw error;
      }
      return data;
    };
    this.queue = this.queue.then(run, run);
    return this.queue;
  }

  marketsByCategory(category, perPage = 250) {
    const params = new URLSearchParams({
      vs_currency: 'usd',
      category,
      order: 'market_cap_desc',
      per_page: String(perPage),
      page: '1',
      sparkline: 'true',
      price_change_percentage: '24h,7d,30d'
    });
    return this.requestJson(this.coinGeckoUrl(`/coins/markets?${params}`), `CoinGecko markets category=${category}`);
  }

  async trendingSolanaPools() {
    const params = new URLSearchParams({ include: 'base_token,quote_token,dex', page: '1' });
    if (this.apiKey) {
      return this.requestJson(this.coinGeckoUrl(`/onchain/networks/solana/trending_pools?${params}`), 'CoinGecko onchain Solana trending pools');
    }
    return this.requestJson(`https://api.geckoterminal.com/api/v2/networks/solana/trending_pools?${params}`, 'GeckoTerminal Solana trending pools');
  }
}

function parsePools(payload) {
  const included = new Map((payload?.included || []).map((item) => [item.id, item]));
  return (payload?.data || []).slice(0, 12).map((pool) => {
    const attrs = pool.attributes || {};
    const dexId = pool.relationships?.dex?.data?.id;
    const dex = included.get(dexId)?.attributes?.name || dexId || 'DEX';
    const tx = attrs.transactions?.h24 || {};
    return {
      id: pool.id,
      name: attrs.name || pool.id,
      dex,
      priceChange24h: Number(attrs.price_change_percentage?.h24 ?? NaN),
      priceChange6h: Number(attrs.price_change_percentage?.h6 ?? NaN),
      volume24h: Number(attrs.volume_usd?.h24 ?? NaN),
      reserveUsd: Number(attrs.reserve_in_usd ?? NaN),
      tx24h: Number(tx.buys || 0) + Number(tx.sells || 0),
      poolCreatedAt: attrs.pool_created_at || null
    };
  }).map((pool) => ({
    ...pool,
    priceChange24h: Number.isFinite(pool.priceChange24h) ? pool.priceChange24h : null,
    priceChange6h: Number.isFinite(pool.priceChange6h) ? pool.priceChange6h : null,
    volume24h: Number.isFinite(pool.volume24h) ? pool.volume24h : null,
    reserveUsd: Number.isFinite(pool.reserveUsd) ? pool.reserveUsd : null
  }));
}

async function buildLiveDashboard(client) {
  const warnings = [];
  const universe = await client.marketsByCategory('solana-ecosystem', 250);
  if (!Array.isArray(universe) || !universe.length) throw new Error('CoinGecko returned an empty Solana ecosystem universe.');
  const universeById = new Map(universe.map((token) => [token.id, token]));
  const sol = universeById.get('solana') || null;

  const narratives = [];
  for (const definition of NARRATIVES) {
    const merged = new Map();
    for (const category of definition.categories) {
      try {
        const rows = await client.marketsByCategory(category, 250);
        for (const row of rows || []) {
          if (definition.solanaNative) merged.set(row.id, row);
          else if (universeById.has(row.id)) merged.set(row.id, universeById.get(row.id));
        }
      } catch (error) {
        warnings.push(`${definition.label}: ${error.message}`);
      }
    }
    if (merged.size < 3) warnings.push(`${definition.label}: only ${merged.size} tracked Solana tokens matched the CoinGecko category intersection.`);
    narratives.push(summarizeNarrative(definition, [...merged.values()]));
  }

  let trendingPools = [];
  try {
    trendingPools = parsePools(await client.trendingSolanaPools());
  } catch (error) {
    warnings.push(`Solana trending pools unavailable: ${error.message}`);
  }

  const dashboard = {
    generatedAt: new Date().toISOString(),
    source: 'live',
    keyMode: client.keyMode,
    warnings,
    solana: {
      price: sol?.current_price ?? null,
      change24h: sol?.price_change_percentage_24h_in_currency ?? sol?.price_change_percentage_24h ?? null,
      change7d: sol?.price_change_percentage_7d_in_currency ?? null,
      change30d: sol?.price_change_percentage_30d_in_currency ?? null,
      universeMarketCap: universe.reduce((sum, token) => sum + (Number(token.market_cap) || 0), 0),
      universeVolume24h: universe.reduce((sum, token) => sum + (Number(token.total_volume) || 0), 0),
      universeChange24h: weightedChange(universe, '24h'),
      tokenCount: universe.length
    },
    narratives: narratives.sort((a, b) => b.metrics.score - a.metrics.score),
    trendingPools,
    methodology: 'Narratives are CoinGecko categories intersected with the top 250 Solana ecosystem tokens by market cap; Solana-native categories (Solana Meme, Pump.fun, Token-2022) are included directly because the category itself is Solana-specific. Scores combine market-cap-weighted 24h/7d/30d trend, volume/market-cap activity, 7d breadth, and median ATH drawdown.'
  };
  dashboard.recap = buildRecap(dashboard);
  return dashboard;
}

module.exports = { CoinGeckoClient, buildLiveDashboard, buildSampleDashboard, parsePools };
