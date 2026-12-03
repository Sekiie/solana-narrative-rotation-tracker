'use strict';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function check(name, url, validate) {
  const response = await fetch(url, { headers: { accept: 'application/json' } });
  const text = await response.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = null; }
  const ok = response.ok && validate(data);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} HTTP ${response.status} bytes=${text.length}`);
  if (!ok) {
    console.log(text.slice(0, 300));
    process.exitCode = 1;
  }
  return ok;
}

async function main() {
  const base = 'https://api.coingecko.com/api/v3';
  const checks = [
    ['CoinGecko ping', `${base}/ping`, (data) => Boolean(data?.gecko_says)],
    ['CoinGecko categories', `${base}/coins/categories?order=market_cap_desc`, (data) => Array.isArray(data) && data.some((c) => c.id === 'solana-meme-coins')],
    ['CoinGecko Solana ecosystem markets', `${base}/coins/markets?vs_currency=usd&category=solana-ecosystem&per_page=3&price_change_percentage=24h,7d,30d`, (data) => Array.isArray(data) && data.length > 0 && 'price_change_percentage_7d_in_currency' in data[0]],
    ['GeckoTerminal Solana trending pools', 'https://api.geckoterminal.com/api/v2/networks/solana/trending_pools?include=base_token,quote_token,dex&page=1', (data) => Array.isArray(data?.data) && data.data.length > 0]
  ];

  for (let i = 0; i < checks.length; i += 1) {
    if (i) await sleep(13000);
    await check(...checks[i]);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
