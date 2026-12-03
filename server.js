'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { CoinGeckoClient, buildLiveDashboard, buildSampleDashboard } = require('./src/coingecko');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  res.end(body);
}

function createServer(options = {}) {
  const client = options.client || new CoinGeckoClient(options);
  const ttlMs = Number(options.cacheTtlSeconds || process.env.CACHE_TTL_SECONDS || 600) * 1000;
  const firstPaintMs = Number(options.firstPaintMs || process.env.FIRST_PAINT_MS || 8000);
  const forceSample = options.forceSample ?? (process.env.FORCE_SAMPLE === '1');
  let cache = null;
  let inflight = null;

  async function getDashboard(force = false) {
    if (forceSample) return buildSampleDashboard('FORCE_SAMPLE=1 sample preview mode.');
    if (!force && cache && Date.now() - cache.at < ttlMs) return cache.data;
    if (!inflight) {
      inflight = (async () => {
        try {
          const data = await buildLiveDashboard(client);
          cache = { at: Date.now(), data };
          return data;
        } catch (error) {
          if (cache) {
            return {
              ...cache.data,
              warnings: [...(cache.data.warnings || []), `Live refresh failed; serving stale cache from ${cache.data.generatedAt}. ${error.message}`]
            };
          }
          return buildSampleDashboard(`Live CoinGecko fetch failed (${error.message}); showing clearly labeled sample data with fictional tokens.`);
        } finally {
          inflight = null;
        }
      })();
    }
    if (cache) return cache.data;
    const firstPaint = await Promise.race([
      inflight,
      new Promise((resolve) => setTimeout(() => resolve(null), firstPaintMs))
    ]);
    if (firstPaint) return firstPaint;
    return buildSampleDashboard('Live CoinGecko refresh is in progress; showing clearly labeled sample preview until live data lands. This page retries automatically.');
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, service: 'solana-narrative-rotation-tracker', keyMode: forceSample ? 'sample' : client.keyMode, cached: Boolean(cache) });
      }
      if (url.pathname === '/api/dashboard') {
        const data = await getDashboard(url.searchParams.get('refresh') === '1');
        return sendJson(res, 200, data);
      }
      if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found' });

      // The browser loads the shared scoring/sample modules from /src so the
      // static demo and the server run identical analytics code. Only these
      // two files are exposed; src/coingecko.js (key handling) never is.
      const sharedBrowserFiles = { '/src/scoring.js': 'scoring.js', '/src/sampleData.js': 'sampleData.js' };
      if (sharedBrowserFiles[url.pathname]) {
        const sharedPath = path.join(__dirname, 'src', sharedBrowserFiles[url.pathname]);
        return fs.readFile(sharedPath, (error, content) => {
          if (error) return sendJson(res, 404, { error: 'Not found' });
          res.writeHead(200, {
            'content-type': MIME['.js'],
            'cache-control': 'public, max-age=300',
            'x-content-type-options': 'nosniff'
          });
          res.end(content);
        });
      }

      const requested = url.pathname === '/' ? '/index.html' : url.pathname;
      const filePath = path.normalize(path.join(PUBLIC_DIR, requested));
      if (!filePath.startsWith(PUBLIC_DIR)) return sendJson(res, 403, { error: 'Forbidden' });
      fs.readFile(filePath, (error, content) => {
        if (error) return sendJson(res, 404, { error: 'Not found' });
        res.writeHead(200, {
          'content-type': MIME[path.extname(filePath)] || 'application/octet-stream',
          'cache-control': 'public, max-age=300',
          'x-content-type-options': 'nosniff'
        });
        res.end(content);
      });
    } catch (error) {
      return sendJson(res, 500, { error: error.message || 'Internal server error' });
    }
  });

  server.getDashboard = getDashboard;
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4173);
  const server = createServer();
  server.listen(port, () => {
    console.log(`Solana Narrative Rotation Tracker listening on http://localhost:${port}`);
    console.log(process.env.FORCE_SAMPLE === '1' ? 'Mode: sample preview' : `Mode: CoinGecko ${process.env.COINGECKO_API_KEY ? (process.env.COINGECKO_API_TYPE || 'demo') : 'keyless'}`);
  });
}

module.exports = { createServer };
