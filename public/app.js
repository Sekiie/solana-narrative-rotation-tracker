'use strict';

const state = { dashboard: null, selectedId: null, sort: 'score' };
const $ = (id) => document.getElementById(id);

function fmtMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: Math.abs(n) >= 1000000 ? 'compact' : 'standard', maximumFractionDigits: Math.abs(n) < 1 ? 6 : 2 }).format(n);
}

function fmtPct(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function pctClass(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n === 0) return '';
  return n > 0 ? 'pos' : 'neg';
}

function fmtRatio(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(3) : '—';
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function sparklineSvg(prices) {
  const clean = (prices || []).map(Number).filter(Number.isFinite);
  if (clean.length < 2) return '<span class="muted">—</span>';
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const range = max - min || 1;
  const points = clean.map((price, i) => `${(i / (clean.length - 1)) * 96},${28 - ((price - min) / range) * 24}`).join(' ');
  const rising = clean[clean.length - 1] >= clean[0];
  return `<svg class="spark" viewBox="0 0 96 30" role="img" aria-label="7 day sparkline"><polyline points="${points}" fill="none" stroke="${rising ? '#36f2a5' : '#ff6b7a'}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

function sortedNarratives() {
  const rows = [...(state.dashboard?.narratives || [])];
  const key = state.sort;
  return rows.sort((a, b) => {
    if (key === 'change24h') return (b.metrics.change24h ?? -Infinity) - (a.metrics.change24h ?? -Infinity);
    if (key === 'change7d') return (b.metrics.change7d ?? -Infinity) - (a.metrics.change7d ?? -Infinity);
    if (key === 'activity') return (b.metrics.volumeToMarketCap ?? -Infinity) - (a.metrics.volumeToMarketCap ?? -Infinity);
    if (key === 'marketCap') return b.metrics.marketCap - a.metrics.marketCap;
    return b.metrics.score - a.metrics.score;
  });
}

function renderKpis() {
  const d = state.dashboard;
  const hottest = sortedNarratives()[0];
  $('solPrice').textContent = d.solana.price === null ? 'Sample' : fmtMoney(d.solana.price);
  $('solChange').innerHTML = `<span class="${pctClass(d.solana.change24h)}">${fmtPct(d.solana.change24h)} 24h</span> · ${fmtPct(d.solana.change7d)} 7d · ${fmtPct(d.solana.change30d)} 30d`;
  $('universeMcap').textContent = fmtMoney(d.solana.universeMarketCap);
  $('universeChange').innerHTML = `<span class="${pctClass(d.solana.universeChange24h)}">${fmtPct(d.solana.universeChange24h)} weighted 24h</span> · ${d.solana.tokenCount} tokens · ${fmtMoney(d.solana.universeVolume24h)} volume`;
  $('hottestName').textContent = hottest ? hottest.label : '—';
  $('hottestMeta').textContent = hottest ? `Score ${hottest.metrics.score}/100 · ${hottest.metrics.heat}` : '—';
  $('rotationSignal').textContent = hottest ? hottest.metrics.rotation : '—';
  $('updatedAt').textContent = `Updated ${new Date(d.generatedAt).toLocaleString()} · ${d.keyMode} mode`;
}

function renderHeatmap() {
  const rows = sortedNarratives();
  $('heatmap').innerHTML = rows.map((n) => `
    <button class="heat-card ${n.id === state.selectedId ? 'selected' : ''}" type="button" data-id="${escapeHtml(n.id)}">
      <div class="heat-top"><h4>${escapeHtml(n.label)}</h4><span class="score-pill">${n.metrics.score}/100</span></div>
      <div class="score-bar"><i style="width:${Math.max(3, Math.min(100, n.metrics.score))}%"></i></div>
      <div class="metric-grid">
        <div><span>24h</span><strong class="${pctClass(n.metrics.change24h)}">${fmtPct(n.metrics.change24h)}</strong></div>
        <div><span>7d</span><strong class="${pctClass(n.metrics.change7d)}">${fmtPct(n.metrics.change7d)}</strong></div>
        <div><span>30d</span><strong class="${pctClass(n.metrics.change30d)}">${fmtPct(n.metrics.change30d)}</strong></div>
        <div><span>Vol/mcap</span><strong>${fmtRatio(n.metrics.volumeToMarketCap)}</strong></div>
      </div>
      <p class="heat-meta">${escapeHtml(n.metrics.heat)} · ${escapeHtml(n.metrics.rotation)} · ${n.metrics.tokenCount} tokens · breadth ${n.metrics.breadth7d === null ? '—' : `${n.metrics.breadth7d.toFixed(0)}% positive 7d`}</p>
    </button>`).join('');
  document.querySelectorAll('.heat-card').forEach((card) => card.addEventListener('click', () => {
    state.selectedId = card.dataset.id;
    renderHeatmap();
    renderDetail();
  }));
}

function renderDetail() {
  const narrative = (state.dashboard.narratives || []).find((n) => n.id === state.selectedId) || sortedNarratives()[0];
  if (!narrative) return;
  state.selectedId = narrative.id;
  $('detailTitle').textContent = `${narrative.label} tokens`;
  $('detailBlurb').textContent = narrative.insight ? `${narrative.blurb} ${narrative.insight}` : narrative.blurb;
  $('detailMetrics').innerHTML = [
    `Market cap ${fmtMoney(narrative.metrics.marketCap)}`,
    `Volume ${fmtMoney(narrative.metrics.volume24h)}`,
    `ATH drawdown ${fmtPct(narrative.metrics.athDrawdown)}`,
    `Categories ${narrative.categories.join(', ')}`
  ].map((text) => `<span>${escapeHtml(text)}</span>`).join('');

  $('tokenRows').innerHTML = narrative.tokens.map((token) => {
    const volRatio = token.market_cap ? token.total_volume / token.market_cap : null;
    return `<tr>
      <td><div class="token-cell">${token.image ? `<img src="${escapeHtml(token.image)}" alt="" loading="lazy" />` : ''}<div><strong>${escapeHtml(token.name)}</strong><small>${escapeHtml(token.symbol)} · #${token.market_cap_rank || '—'}</small></div></div></td>
      <td>${fmtMoney(token.current_price)}</td>
      <td>${fmtMoney(token.market_cap)}</td>
      <td class="${pctClass(token.price_change_percentage_24h_in_currency ?? token.price_change_percentage_24h)}">${fmtPct(token.price_change_percentage_24h_in_currency ?? token.price_change_percentage_24h)}</td>
      <td class="${pctClass(token.price_change_percentage_7d_in_currency)}">${fmtPct(token.price_change_percentage_7d_in_currency)}</td>
      <td class="${pctClass(token.price_change_percentage_30d_in_currency)}">${fmtPct(token.price_change_percentage_30d_in_currency)}</td>
      <td>${fmtRatio(volRatio)}</td>
      <td class="${pctClass(token.ath_change_percentage)}">${fmtPct(token.ath_change_percentage)}</td>
      <td>${sparklineSvg(token.sparkline_in_7d?.price)}</td>
      <td><span class="score-chip">${token.score}</span></td>
    </tr>`;
  }).join('') || '<tr><td colspan="10" class="muted">No tracked Solana tokens matched this narrative yet.</td></tr>';
}

function renderPools() {
  const pools = state.dashboard.trendingPools || [];
  $('poolGrid').innerHTML = pools.length ? pools.map((pool) => `
    <article class="pool-card">
      <h4>${escapeHtml(pool.name)}</h4>
      <p>${escapeHtml(pool.dex)} · Solana</p>
      <div class="pool-stats">
        <div><span>24h</span><strong class="${pctClass(pool.priceChange24h)}">${fmtPct(pool.priceChange24h)}</strong></div>
        <div><span>Volume</span><strong>${fmtMoney(pool.volume24h)}</strong></div>
        <div><span>Reserve</span><strong>${fmtMoney(pool.reserveUsd)}</strong></div>
        <div><span>Tx 24h</span><strong>${Number(pool.tx24h || 0).toLocaleString()}</strong></div>
      </div>
    </article>`).join('') : '<p class="muted">Trending pool context is unavailable in this refresh.</p>';
}

function renderAll() {
  const d = state.dashboard;
  const badge = $('sourceBadge');
  badge.textContent = d.source === 'sample' ? 'Sample data' : `Live · ${d.keyMode}`;
  badge.className = `badge ${d.source === 'sample' ? 'sample' : 'live'}`;
  const warnings = d.warnings || [];
  if (warnings.length) {
    $('notice').classList.remove('hidden');
    $('notice').textContent = warnings.join(' ');
  } else {
    $('notice').classList.add('hidden');
  }
  $('recapText').textContent = d.recap || '';
  $('methodology').textContent = d.methodology || '';
  if (!state.selectedId) state.selectedId = sortedNarratives()[0]?.id;
  renderKpis();
  renderHeatmap();
  renderDetail();
  renderPools();
}

// --- Static (GitHub Pages) mode -------------------------------------------
// When no Node server answers /api/dashboard, the browser builds the same
// dashboard directly from CoinGecko's public keyless endpoints, reusing the
// shared scoring code in src/scoring.js and the narrative definitions in
// src/sampleData.js. No API key is ever embedded in the browser bundle.

const STATIC_CACHE_KEY = 'snrt-static-dashboard-v1';
const STATIC_CACHE_TTL_MS = 600000;
let staticLastCallAt = 0;

function staticSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readStaticCache() {
  try {
    const raw = localStorage.getItem(STATIC_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.data ? parsed : null;
  } catch {
    return null;
  }
}

function writeStaticCache(data) {
  try {
    localStorage.setItem(STATIC_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // Storage may be unavailable (private mode); caching is best-effort.
  }
}

async function staticFetchJson(url, label) {
  const wait = staticLastCallAt + 900 - Date.now();
  if (wait > 0) await staticSleep(wait);
  staticLastCallAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let response;
  try {
    response = await fetch(url, { headers: { accept: 'application/json' }, signal: controller.signal });
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error(`${label} timed out`);
    throw error;
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 429) {
    const retryAfter = Number(response.headers.get('retry-after'));
    const delayMs = Math.min(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 15000, 30000);
    const error = new Error(`${label} rate-limited by CoinGecko (HTTP 429)`);
    error.status = 429;
    error.retryAfterMs = delayMs;
    throw error;
  }
  if (!response.ok) throw new Error(`${label} failed with HTTP ${response.status}`);
  return response.json();
}

async function staticMarketsByCategory(category) {
  const params = new URLSearchParams({
    vs_currency: 'usd',
    category,
    order: 'market_cap_desc',
    per_page: '250',
    page: '1',
    sparkline: 'true',
    price_change_percentage: '24h,7d,30d'
  });
  const url = `https://api.coingecko.com/api/v3/coins/markets?${params}`;
  try {
    return await staticFetchJson(url, `CoinGecko markets category=${category}`);
  } catch (error) {
    if (error.status === 429) {
      await staticSleep(error.retryAfterMs || 15000);
      return staticFetchJson(url, `CoinGecko markets category=${category}`);
    }
    throw error;
  }
}

function parseStaticPools(payload) {
  const included = new Map((payload?.included || []).map((item) => [item.id, item]));
  const num = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };
  return (payload?.data || []).slice(0, 12).map((pool) => {
    const attrs = pool.attributes || {};
    const dexId = pool.relationships?.dex?.data?.id;
    const tx = attrs.transactions?.h24 || {};
    return {
      id: pool.id,
      name: attrs.name || pool.id,
      dex: included.get(dexId)?.attributes?.name || dexId || 'DEX',
      priceChange24h: num(attrs.price_change_percentage?.h24),
      priceChange6h: num(attrs.price_change_percentage?.h6),
      volume24h: num(attrs.volume_usd?.h24),
      reserveUsd: num(attrs.reserve_in_usd),
      tx24h: Number(tx.buys || 0) + Number(tx.sells || 0),
      poolCreatedAt: attrs.pool_created_at || null
    };
  });
}

async function buildStaticDashboard() {
  const { summarizeNarrative, weightedChange, buildRecap } = window.Scoring;
  const { NARRATIVES } = window.SampleData;
  const warnings = [];
  const universe = await staticMarketsByCategory('solana-ecosystem');
  if (!Array.isArray(universe) || !universe.length) throw new Error('CoinGecko returned an empty Solana ecosystem universe.');
  const universeById = new Map(universe.map((token) => [token.id, token]));
  const sol = universeById.get('solana') || null;

  const narratives = [];
  for (const definition of NARRATIVES) {
    const merged = new Map();
    for (const category of definition.categories) {
      try {
        const rows = await staticMarketsByCategory(category);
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
    const params = new URLSearchParams({ include: 'base_token,quote_token,dex', page: '1' });
    trendingPools = parseStaticPools(await staticFetchJson(`https://api.geckoterminal.com/api/v2/networks/solana/trending_pools?${params}`, 'GeckoTerminal Solana trending pools'));
  } catch (error) {
    warnings.push(`Solana trending pools unavailable: ${error.message}`);
  }

  const dashboard = {
    generatedAt: new Date().toISOString(),
    source: 'live',
    keyMode: 'keyless-static',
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
    methodology: 'Static demo mode: the browser fetches CoinGecko categories keylessly and intersects them with the top 250 Solana ecosystem tokens by market cap; Solana-native categories (Solana Meme, Pump.fun, Token-2022) are included directly. Scores use the same shared scoring code as the server build.'
  };
  dashboard.recap = buildRecap(dashboard);
  return dashboard;
}

async function loadStaticDashboard(refresh) {
  const cached = readStaticCache();
  if (!refresh && cached && Date.now() - cached.savedAt < STATIC_CACHE_TTL_MS) {
    return cached.data;
  }
  try {
    const data = await buildStaticDashboard();
    writeStaticCache(data);
    return data;
  } catch (error) {
    if (cached) {
      return {
        ...cached.data,
        warnings: [...(cached.data.warnings || []), `Static live refresh failed (${error.message}); showing cached live data from ${cached.data.generatedAt}.`]
      };
    }
    return window.SampleData.buildSampleDashboard(`Static demo: live CoinGecko fetch failed (${error.message}); showing clearly labeled sample data with fictional tokens.`);
  }
}

async function loadDashboard(refresh = false) {
  $('refreshBtn').disabled = true;
  $('heatmap').innerHTML = '<div class="loading-card">Fetching CoinGecko Solana categories… Keyless mode can take a couple of minutes on first load; cached refreshes are fast.</div>';
  try {
    let dashboard = null;
    try {
      const response = await fetch(`api/dashboard${refresh ? '?refresh=1' : ''}`);
      if (!response.ok) throw new Error(`Dashboard request failed (${response.status})`);
      dashboard = await response.json();
    } catch {
      // No Node server (static hosting): build the dashboard in the browser.
      dashboard = await loadStaticDashboard(refresh);
    }
    state.dashboard = dashboard;
    renderAll();
    if (state.dashboard.source === 'sample' && (state.dashboard.warnings || []).join(' ').includes('refresh is in progress')) {
      setTimeout(() => loadDashboard(), 20000);
    }
  } catch (error) {
    $('notice').classList.remove('hidden');
    $('notice').textContent = `Could not load dashboard: ${error.message}`;
  } finally {
    $('refreshBtn').disabled = false;
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(/\s+/);
  let line = '';
  let cursorY = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cursorY);
  return cursorY + lineHeight;
}

function downloadPng() {
  if (!state.dashboard) return;
  const canvas = $('recapCanvas');
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 1200, 630);
  gradient.addColorStop(0, '#07130d');
  gradient.addColorStop(0.55, '#0b1728');
  gradient.addColorStop(1, '#171233');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = '#36f2a5';
  ctx.font = '800 28px Inter, Arial, sans-serif';
  ctx.fillText('SOLANA NARRATIVE ROTATION', 64, 78);
  ctx.fillStyle = '#eef4ff';
  ctx.font = '800 54px Inter, Arial, sans-serif';
  ctx.fillText('Daily rotation card', 64, 142);
  ctx.font = '600 30px Inter, Arial, sans-serif';
  ctx.fillStyle = '#dbeafe';
  let y = 205;
  for (const line of (state.dashboard.recap || '').split('\n')) {
    y = wrapText(ctx, line, 64, y, 1072, 42) + 10;
  }
  ctx.font = '700 24px Inter, Arial, sans-serif';
  ctx.fillStyle = '#9fb0c7';
  ctx.fillText(state.dashboard.source === 'sample' ? 'Sample-data preview — not live market data' : 'Data provided by CoinGecko · Solana pools via GeckoTerminal', 64, 575);
  const link = document.createElement('a');
  link.download = 'solana-narrative-rotation.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}

$('refreshBtn').addEventListener('click', () => loadDashboard(true));
$('sortSelect').addEventListener('change', (event) => { state.sort = event.target.value; renderKpis(); renderHeatmap(); });
$('copyRecap').addEventListener('click', async () => {
  await navigator.clipboard.writeText(state.dashboard?.recap || '');
  $('copyRecap').textContent = 'Copied';
  setTimeout(() => { $('copyRecap').textContent = 'Copy recap'; }, 1400);
});
$('downloadPng').addEventListener('click', downloadPng);

loadDashboard();
