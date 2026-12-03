# CoinGecko API access findings

Verified on 2026-12-03 from CoinGecko primary documentation and live `curl` tests from this machine. No real API key was used or stored.

## Primary documentation checked

- Keyless Public API: https://docs.coingecko.com/docs/keyless-public-api
- Demo / Keyless endpoint overview: https://docs.coingecko.com/demo/reference/endpoint-overview
- Demo authentication: https://docs.coingecko.com/demo/reference/authentication.md
- Coins markets: https://docs.coingecko.com/demo/reference/coins-markets
- Coins categories with market data: https://docs.coingecko.com/demo/reference/coins-categories
- Trending pools by network: https://docs.coingecko.com/demo/reference/trending-pools-network

## Access model

| Mode | Base URL | Auth | Published limit / notes |
| --- | --- | --- | --- |
| Keyless public API | `https://api.coingecko.com/api/v3` | No header | IP-based shared pool, about 5 calls/min, dynamic by server load; not recommended for production. Attribution required when displaying data. |
| Demo key | `https://api.coingecko.com/api/v3/` | Header `x-cg-demo-api-key: YOUR_API_KEY` recommended; query `x_cg_demo_api_key` also documented | Each successful HTTP 200 deducts 1 monthly credit; plan limits depend on plan. CoinGecko changelog/docs checked during build state Demo was raised to 100 calls/min. Keep the key on a backend/proxy. |
| Pro / paid key | `https://pro-api.coingecko.com/api/v3/` | Header `x-cg-pro-api-key` | Paid plan limits vary. This project supports it through `COINGECKO_API_TYPE=pro`, but does not require it. |
| GeckoTerminal keyless onchain | `https://api.geckoterminal.com/api/v2` | No header | About 5 calls/min keyless. Used for Solana trending pools when no CoinGecko key is configured. |
| CoinGecko onchain path | `https://api.coingecko.com/api/v3/onchain/...` | Demo/Pro key header | Live unauthenticated test returned HTTP 401: requests without an API key are not allowed for that endpoint. |

## Live endpoint tests (unauthenticated)

Sequential `curl` tests with spacing to respect the keyless pool:

| Endpoint | Result | What it proved |
| --- | --- | --- |
| `GET /ping` | HTTP 200 | Keyless CoinGecko root reachable. |
| `GET /coins/categories?order=market_cap_desc` | HTTP 200, 783 categories | Category IDs and aggregates are available keyless. Solana-specific categories found: `solana-meme-coins`, `token-2022`, `solana-ecosystem` (the ecosystem category aggregate market cap was null in the response). |
| `GET /coins/markets?vs_currency=usd&category=solana-ecosystem&per_page=5&price_change_percentage=24h,7d,30d` | HTTP 200 | Solana ecosystem universe and 24h/7d/30d fields work keyless. Sample included SOL with 24h/7d/30d changes and ATH drawdown. |
| `GET /coins/markets?vs_currency=usd&ids=solana&price_change_percentage=24h,7d,30d` | HTTP 200 | SOL context fields work keyless. |
| `GET /onchain/networks/solana/trending_pools` on `api.coingecko.com` | HTTP 401 | CoinGecko onchain path needs an API key. |
| `GET https://api.geckoterminal.com/api/v2/networks/solana/trending_pools?include=base_token,quote_token,dex&page=1` | HTTP 200, 20 pools | Solana onchain trending pools are available keyless through GeckoTerminal. |

## Design consequences

- The server proxies all CoinGecko calls and injects `COINGECKO_API_KEY` only from the environment. The browser never receives the key.
- Keyless mode is functional but slow on first load because the app spaces upstream calls to stay near the published keyless pool. Responses are cached in memory.
- With a Demo or Analyst key, the same code uses the documented header and a much shorter upstream spacing.
- If live data cannot be fetched and no stale cache exists, the app serves a clearly labeled sample dataset with fictional tokens. Sample values are never presented as live market data.
- The free CoinGecko Analyst access was later approved by the account holder and verified live through a secure connector outside this repo (plan reported as Other, 500 req/min, 500k monthly calls). The shipped app still reads its key only from `COINGECKO_API_KEY` and never contains the real key. For Analyst/Pro keys use `COINGECKO_API_TYPE=pro` (pro host + `x-cg-pro-api-key`); for Demo keys use `COINGECKO_API_TYPE=demo`.

## Robustness checks (forecast-lab transfer)

The momentum score is an analytics signal, not a forecast, but the forecast-lab discipline was applied: check regimes, avoid one-window artifacts, and validate across snapshots before trusting the insight.

Live snapshots were built through the secure CoinGecko connector surrogate (Analyst access verified outside the repo; no key in the project) at 2026-12-03T14:44:25Z, 14:44:53Z, 14:45:54Z, and 14:46:17Z. Each snapshot fetched the Solana ecosystem universe (250 tokens) plus narrative category markets and ran the shipped scoring code.

- Top narrative was stable: RWA ranked #1 in every snapshot (54.4 → 54.3), followed by Solana Meme.
- Rank stability after the Solana-native category fix: Spearman correlation 0.988 between the 14:44:53Z and 14:46:17Z snapshots; max absolute score delta 0.6 points.
- The first snapshot exposed a coverage bug: Token-2022 intersected to 0 tokens against the top-250 universe. Fix: Solana-native categories (Solana Meme, Pump.fun, Token-2022) are included directly; Token-2022 then scored 43.4 with 60 tokens and a Fresh rotation label.
- Limitation: these live snapshots are minutes apart, so they prove short-window stability and coverage, not multi-day persistence. The score therefore blends 24h with 7d/30d windows and breadth instead of ranking on 24h alone.

Deterministic sample regimes (`node scripts/robustness.js`) confirm directional behavior:

- Meme-led rotation: Solana Meme 73.9 (Fresh rotation) > DePIN 58.9 > AI 45.5.
- Broad drawdown: all three tested narratives fall to 31.8–34.5 and label Broad drawdown.
- Infrastructure bid: DePIN 73.2 > AI 68.4 > Solana Meme 42.7.

Conclusion: the insight is not a single-window artifact within the tested regimes; rankings move when the regime changes and stay stable when inputs barely change.
