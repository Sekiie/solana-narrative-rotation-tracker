'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../server');

async function withServer(fn) {
  const server = createServer({ forceSample: true, cacheTtlSeconds: 60 });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('server health endpoint responds without network access in sample mode', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.keyMode, 'sample');
  });
});

test('sample dashboard is explicitly labeled and includes narratives, pools, and recap', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/dashboard`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.source, 'sample');
    assert.ok(body.narratives.length >= 8);
    assert.ok(body.trendingPools.length >= 1);
    assert.match(body.recap, /Sample-data preview only/);
    assert.ok(body.warnings.join(' ').includes('sample'));
  });
});

test('slow live refresh returns labeled sample first paint instead of blocking', async () => {
  const slowClient = {
    keyMode: 'keyless',
    marketsByCategory: () => new Promise(() => {}),
    trendingSolanaPools: () => new Promise(() => {})
  };
  const server = createServer({ client: slowClient, firstPaintMs: 20, cacheTtlSeconds: 60 });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/dashboard`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.source, 'sample');
    assert.match(body.warnings.join(' '), /refresh is in progress/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('static app shell includes CoinGecko attribution and no wallet UI', async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /Data provided by CoinGecko/);
    assert.doesNotMatch(html, /connect wallet/i);
  });
});
