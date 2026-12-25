import test from 'node:test';
import assert from 'node:assert/strict';
import { loadServerData, saveServerData } from '../../../frontend/js/state.js';

async function withMockFetch(mockFetch, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockFetch;
  try {
    await callback();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test('server data loading returns successful payloads and reports unavailable responses', async () => {
  const data = { settings: {}, statsDB: {} };

  await withMockFetch(async (url, options) => {
    assert.equal(url, '/api/datos');
    assert.deepEqual(options, { cache: 'no-store' });
    return { ok: true, json: async () => data };
  }, async () => {
    const result = await loadServerData();
    assert.equal(result.available, true);
    assert.deepEqual(result.data, { schemaVersion: 2, ...data });
  });

  await withMockFetch(async () => ({ ok: false, status: 503 }), async () => {
    const result = await loadServerData();
    assert.equal(result.available, false);
    assert.equal(result.error.message, 'GET /api/datos: 503');
  });
});

test('server data loading reports fetch failures without hiding the original error', async () => {
  const error = new Error('network unavailable');

  await withMockFetch(async () => { throw error; }, async () => {
    const result = await loadServerData();
    assert.equal(result.available, false);
    assert.equal(result.error, error);
  });
});

test('server data saving sends JSON and rejects unsuccessful HTTP responses', async () => {
  const data = { settings: { volume: 100 }, statsDB: {} };

  await withMockFetch(async (url, options) => {
    assert.equal(url, '/api/datos');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['Content-Type'], 'application/json');
    const sent = JSON.parse(options.body);
    assert.equal(sent.schemaVersion, 2);
    assert.equal(sent.settings.volume, 100);
    assert.deepEqual(sent.statsDB, {});
    return { ok: true, json: async () => ({ ok: true }) };
  }, async () => {
    assert.deepEqual(await saveServerData(data), { ok: true });
  });

  await withMockFetch(async () => ({ ok: false, status: 500 }), async () => {
    await assert.rejects(saveServerData(data), /POST \/api\/datos: 500/);
  });
});
