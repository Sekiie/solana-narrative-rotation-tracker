# Solana Narrative Rotation Tracker

A CoinGecko-powered analytics dashboard that shows which Solana narratives are heating up, cooling down, or rotating. It intersects CoinGecko categories with the Solana ecosystem token universe, scores each narrative by multi-window momentum and trading activity, and turns the result into a shareable daily recap.

**Data provided by CoinGecko.** Solana DEX pool context is provided by GeckoTerminal (CoinGecko onchain data).

![Dashboard overview](docs/screenshots/dashboard.png)

## What it does

- Builds a Solana narrative heatmap for Solana Meme, Pump.fun, AI, AI Agents, DePIN, DEX & Aggregators, Staking & Yield, RWA, Gaming, and Token-2022.
- Scores every narrative from 0–100 using market-cap-weighted 24h/7d/30d trend, volume-to-market-cap activity, 7d breadth, and median drawdown from all-time highs.
- Shows the token table behind each narrative: price, market cap, 24h/7d/30d change, volume/market cap, ATH drawdown, 7d sparkline, and token score.
- Adds Solana onchain context from trending Solana pools: DEX, 24h price change, volume, reserve, and transaction count.
- Generates a daily recap that can be copied as text or downloaded as a PNG card.
- Runs without a wallet, without signing, and without paid services. If live data is unavailable and no cache exists, it serves a clearly labeled sample dataset with fictional tokens.

![Narrative detail and token table](docs/screenshots/detail.png)

## Quick start for judges

Requirements: Node.js 20 or newer. There are no npm dependencies to install.

```bash
cp .env.example .env
# Optional: add your CoinGecko key to .env as COINGECKO_API_KEY.
# Use COINGECKO_API_TYPE=pro for Analyst/Pro keys, demo for Demo keys.
npm start
```

Open http://localhost:4173.

Keyless mode works without an account. Because CoinGecko's keyless pool is about 5 calls/min per IP, the server paints a clearly labeled sample preview after `FIRST_PAINT_MS` (default 8000) while the live build continues in the background, then the page swaps to live data automatically. With a Demo or Analyst key the live build is much faster. Responses are cached in memory for `CACHE_TTL_SECONDS` (default 600), and stale live cache is served if a refresh fails.

To preview the labeled fallback UI without network calls:

```bash
FORCE_SAMPLE=1 npm start
```

## Live demo

Live demo: https://sekiie.github.io/solana-narrative-rotation-tracker/

The demo runs from GitHub Pages as a fully static site. When no Node server answers, the browser builds the dashboard itself from CoinGecko's public keyless endpoints (Solana ecosystem markets plus narrative categories), reusing the exact scoring code in `src/scoring.js` that the server build uses. No API key is embedded in the browser bundle. The badge reads **Live · keyless-static** when browser-fetched data is shown, and successful static builds are cached in the browser for 10 minutes to respect CoinGecko's keyless rate limits. If the browser fetch fails or is rate-limited and no cache exists, the demo falls back to the same clearly labeled sample dataset as server mode; if a cached live build exists, it is served with a stale-data warning instead.

Keyed local mode (`npm start` with `COINGECKO_API_KEY` set) remains the fastest and most reliable path: the server proxies and caches CoinGecko calls with the key kept server-side. The static demo trades that speed for zero hosting cost, so its first load can take longer under keyless rate limits.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `COINGECKO_API_KEY` | Optional CoinGecko API key. Read only by the server; never sent to the browser. |
| `COINGECKO_API_TYPE` | `demo` for `x-cg-demo-api-key` on `api.coingecko.com`; `pro` for `x-cg-pro-api-key` on `pro-api.coingecko.com` (Analyst keys use `pro`). |
| `PORT` | Local server port, default `4173`. |
| `CACHE_TTL_SECONDS` | In-memory dashboard cache TTL, default `600`. |
| `FIRST_PAINT_MS` | Milliseconds to wait for live data before serving the labeled sample preview while refresh continues, default `8000`. |
| `FORCE_SAMPLE` | Set to `1` to preview the clearly labeled sample-data fallback. |

Never commit a real `.env` file or API key. `.env.example` contains placeholders only.

## How Coingecko API is used

CoinGecko market data is the core of the product: every narrative, score, token row, sparkline, and recap line is derived from CoinGecko responses. The Node server proxies and caches the calls so the API key stays server-side.

| Endpoint | Used for | Product surface |
| --- | --- | --- |
| `GET /coins/markets?category=solana-ecosystem&price_change_percentage=24h,7d,30d&sparkline=true` | Defines the tracked Solana universe (top 250 by market cap), SOL context, token prices, market caps, volumes, multi-window changes, ATH drawdown, and sparklines. | KPI strip, token table, narrative membership |
| `GET /coins/markets?category=<narrative-category>&price_change_percentage=24h,7d,30d&sparkline=true` | Fetches CoinGecko category members for each narrative. Results are intersected with the Solana ecosystem universe so a narrative only contains Solana-tracked tokens. | Heatmap scores, rotation labels, top movers |
| `GET /coins/categories` (verified in build notes; category IDs are pinned in code after live verification) | Confirms narrative category IDs such as `solana-meme-coins`, `pump-fun`, `artificial-intelligence`, `depin`, and `token-2022`. | Narrative taxonomy |
| `GET /onchain/networks/solana/trending_pools` with a CoinGecko key, or GeckoTerminal `GET /networks/solana/trending_pools` keyless | Solana DEX pool context: pool name, DEX, price change, volume, reserve, and transactions. | Trending Solana pools panel |

Access findings from the build are recorded in [NOTES.md](NOTES.md): markets/categories work keyless; CoinGecko's onchain path returned HTTP 401 without a key; GeckoTerminal's keyless Solana trending-pools endpoint returned HTTP 200.

### Scoring method

For each narrative, tokens are market-cap weighted:

- **Trend (50%)**: normalized weighted 24h, 7d, and 30d price changes.
- **Activity (25%)**: 24h volume divided by market cap, mapped on a log scale.
- **Breadth (15%)**: percentage of tokens positive over 7d.
- **Resilience (10%)**: median ATH drawdown; tokens closer to ATH score higher.

Rotation labels compare the 24h move with the 30d backdrop, e.g. positive 24h after a negative 30d window is labeled **Fresh rotation**. Each narrative also names its top weighted drivers — the tokens whose market-cap share × 24h change contributed most to the narrative move — so the insight explains *why* a narrative moved instead of presenting a price table alone.

## Architecture

```text
Browser (public/ + root index.html for GitHub Pages)
  -> GET /api/dashboard when the Node server is present
  -> otherwise builds the dashboard in-browser from keyless CoinGecko calls
Node server (server.js, zero dependencies)
  -> CoinGeckoClient (src/coingecko.js): queue, rate spacing, env-only key header
  -> Scoring (src/scoring.js): pure aggregation/scoring/recap functions
  -> Sample fallback (src/sampleData.js): fictional tokens, explicit sample labeling
CoinGecko / GeckoTerminal APIs
```

- `server.js` serves static files and `/api/dashboard` + `/api/health`.
- `src/coingecko.js` builds the live dashboard and parses Solana pool data.
- `src/scoring.js` contains the testable analytics logic.
- `public/app.js` renders the heatmap/table/pools and draws the downloadable recap PNG on a canvas.

## Tests

```bash
npm test
npm run test:live
```

- `npm test` runs Node's built-in test runner: scoring unit tests plus server smoke tests in sample mode.
- `npm run test:live` checks CoinGecko ping, categories, Solana ecosystem markets, and GeckoTerminal Solana trending pools with keyless-safe spacing.
- `node scripts/robustness.js` prints narrative rankings under deterministic sample regimes (meme-led rotation, broad drawdown, infrastructure bid). Live-snapshot stability notes are in [NOTES.md](NOTES.md), and the mock-judge gate is recorded in [MOCKJUDGE.md](MOCKJUDGE.md).

## Demo survival checklist

Judging runs after the submission deadline, so the hosted demo must stay alive. The GitHub Pages static demo needs no server or host environment: confirm the Pages URL loads, the badge shows live keyless-static data or the labeled sample fallback, and a refresh still works under CoinGecko keyless rate limits. If a keyed Node deployment is used instead, set `COINGECKO_API_KEY` + `COINGECKO_API_TYPE=pro` in the host environment, keep `CACHE_TTL_SECONDS` at 600 or higher, and verify `/api/health` after deploy. Re-check the demo URL before results are announced.

## Judging criteria mapping

| Criterion | How this project addresses it |
| --- | --- |
| Real usefulness | Answers a concrete trader/researcher question: which Solana narratives are gaining or losing momentum right now, and which tokens drive it. |
| CoinGecko data drives the product | Universe, category membership, prices, changes, volumes, ATH drawdown, and sparklines all come from CoinGecko; remove the API and only the labeled sample preview remains. |
| End-to-end execution | Zero-dependency Node app; judges can run `npm start` from this README and use keyless mode or their own key. |
| Solana integration | Solana ecosystem universe, Solana-specific categories (Solana Meme, Pump.fun, Token-2022), SOL context, and Solana DEX trending pools. No wallet/signing required. |
| Design + demo | Dark, dense analytics UI with heatmap, sortable narratives, token sparklines, pool cards, and a shareable recap PNG. |
| Original, accurate, shareable insight | Transparent scoring formula, market-cap weighting, breadth and ATH context, plus a copyable/downloadable daily rotation recap. Sample data is fictional and labeled. |

## Screenshots

- Dashboard: [docs/screenshots/dashboard.png](docs/screenshots/dashboard.png)
- Detail view: [docs/screenshots/detail.png](docs/screenshots/detail.png)
- Mobile: [docs/screenshots/mobile.png](docs/screenshots/mobile.png)

## Submission assets

- Live demo: https://sekiie.github.io/solana-narrative-rotation-tracker/
- Repository: https://github.com/Sekiie/solana-narrative-rotation-tracker
- Demo video: 50-second walkthrough linked from the Superteam submission (script in [docs/demo-script.md](docs/demo-script.md))
