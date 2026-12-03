# Mock-judge gate

Date: 2026-12-03. Method follows the make.fun playbook transferable doctrine: brief-first design against the Superteam judging criteria, leaderboard/competition reading as calibration only, winner-pattern pruning (build for the scoring surface, prune rather than add), and a local mock-judge panel before submission prep. No competitor entries were copied; Superteam Long Tail submissions are not public before the deadline.

## Judging surface used

1. Real usefulness
2. CoinGecko data truly drives the product
3. End-to-end runnability from README
4. Solana integration
5. Design + demo
6. Original / accurate / shareable insight

Variants compared pairwise:

- **A — Full tracker:** heatmap + token table + Solana pools panel + recap PNG.
- **B — Pruned brief:** hottest/coolest cards + top movers + methodology + recap PNG; no pools panel or full token table.

## External model panel results

| Judge | Result | A total | B total | Winner | Weakest surface / fix |
| --- | --- | ---: | ---: | --- | --- |
| Groq `openai/gpt-oss-120b` | HTTP 200, JSON parsed | 52/60 | 45/60 | A | Insight; fix suggested server-side caching to remove slow first load. |
| 100milionseek `deepseek-v4.1-flash-free` | HTTP 200, JSON parsed | 48/60 | 42/60 | A | Keyless first-load latency; keep A, make first paint fast and honest. |
| Gemini `gemini-3-flash-preview` vision | HTTP 503 high demand | — | — | — | Recorded failure; no score fabricated. |
| Packet `nvidia-deepseek-v4-1-flash-nvfp4` | HTTP 200 but content null / finish length | — | — | — | Recorded failure; reasoning-only response, no score fabricated. |
| NVIDIA NIM `moonshotai/kimi-k3.1-pro` | Timed out after 240s | — | — | — | Recorded failure; no score fabricated. |
| Z.AI `glm-5.3-flash` | Timed out after 240s | — | — | — | Recorded failure; no score fabricated. |

Criterion detail from successful judges:

- Groq A: usefulness 9, CoinGecko core 9, runnability 7, Solana 9, design/demo 9, insight 9.
- Groq B: usefulness 7, CoinGecko core 8, runnability 9, Solana 8, design/demo 7, insight 6.
- 100milionseek A: usefulness 8, CoinGecko core 9, runnability 7, Solana 8, design/demo 8, insight 8.
- 100milionseek B: usefulness 6, CoinGecko core 8, runnability 8, Solana 6, design/demo 7, insight 7.

## Decision and iteration applied

Winner: **A (full tracker)**. The pruned brief improves runnability slightly but loses Solana depth, demo richness, and insight evidence. Per winner-pattern pruning, the fix was not to remove the pools/table surfaces; it was to prune the weakest scoring surface — cold-start runnability — while sharpening insight:

1. **Fast first paint:** `/api/dashboard` now returns a clearly labeled sample preview after `FIRST_PAINT_MS` (default 8000) while the live CoinGecko build continues in the background; the page retries automatically and swaps to live data. Stale live cache is served on refresh failure.
2. **Driver-level insight:** each narrative now computes top weighted contributors to the 24h move and renders a “why it moved” sentence with breadth and volume/market-cap context.
3. **Solana-native category fix:** robustness snapshots showed Token-2022 intersecting to zero tokens against the top-250 universe. Solana-native categories (Solana Meme, Pump.fun, Token-2022) are now included directly because the CoinGecko category itself is Solana-specific.
4. **Upstream timeout:** CoinGecko requests now time out per request instead of hanging a dashboard build.

Post-fix verification: `npm test` passes 11/11, including a slow-client first-paint test and driver/insight assertions.
