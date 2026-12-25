import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { startIsolatedServer } from '../support/isolatedServer.js';

test('HTTP server serves the frontend and validates isolated data API requests', async () => {
  const server = await startIsolatedServer();

  try {
    const page = await fetch(`${server.baseUrl}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /PONG ARCADE/);

    const sharedConstants = await fetch(`${server.baseUrl}/shared/game/constants.js`);
    assert.equal(sharedConstants.status, 200);
    assert.match(sharedConstants.headers.get('cache-control'), /no-store/);

    const initialData = await fetch(`${server.baseUrl}/api/datos`);
    assert.equal(initialData.status, 200);
    assert.match(initialData.headers.get('cache-control'), /no-store/);
    assert.deepEqual(await initialData.json(), {});

    const invalidData = await fetch(`${server.baseUrl}/api/datos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: {} })
    });
    assert.equal(invalidData.status, 400);

    for (const invalidPayload of [
      { settings: [], statsDB: {} },
      { settings: {}, statsDB: [] }
    ]) {
      const invalidShape = await fetch(`${server.baseUrl}/api/datos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(invalidPayload)
      });
      assert.equal(invalidShape.status, 400);
    }

    const malformedJson = await fetch(`${server.baseUrl}/api/datos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"settings":'
    });
    assert.equal(malformedJson.status, 400);

    const payload = {
      settings: { volume: 125 },
      statsDB: {
        XERTUS: { name: 'XERTUS', gold: 42, friendCode: 'PONG-AAAA-AAAA' },
        MONST: { name: 'MONST', gold: 21, friendCode: 'PONG-AAAA-AAAA' }
      }
    };
    const saved = await fetch(`${server.baseUrl}/api/datos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    assert.equal(saved.status, 200);
    assert.deepEqual(await saved.json(), { ok: true });

    const reloaded = await fetch(`${server.baseUrl}/api/datos`);
    assert.equal(reloaded.status, 200);
    const stored = await reloaded.json();
    assert.deepEqual(stored.settings, payload.settings);
    const xertusCode = stored.statsDB.XERTUS.friendCode;
    const monstCode = stored.statsDB.MONST.friendCode;
    assert.match(xertusCode, /^PONG-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.match(monstCode, /^PONG-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.notEqual(xertusCode, monstCode);
    assert.equal(stored.statsDB.XERTUS.friendCodeIssued, true);

    const issued = await fetch(`${server.baseUrl}/api/friend-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profileName: 'xertus' })
    });
    assert.equal(issued.status, 200);
    assert.deepEqual(await issued.json(), { ok: true, friendCode: xertusCode });

    const missingFriendCode = await fetch(`${server.baseUrl}/api/friend-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profileName: 'MISSING' })
    });
    assert.equal(missingFriendCode.status, 404);

    const unsupportedMethod = await fetch(`${server.baseUrl}/api/datos`, { method: 'DELETE' });
    assert.equal(unsupportedMethod.status, 405);
    assert.equal(unsupportedMethod.headers.get('allow'), 'GET, POST');
  } finally {
    await server.stop();
  }
});

test('HTTP server reports persistence failures without returning a successful save', async () => {
  const server = await startIsolatedServer({ settings: {}, statsDB: {} });

  try {
    await fs.rm(server.dataFile);
    await fs.mkdir(server.dataFile);

    const response = await fetch(`${server.baseUrl}/api/datos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: {}, statsDB: {} })
    });

    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      ok: false,
      error: 'Error interno del servidor.'
    });
  } finally {
    await server.stop();
  }
});

test('HTTP API rejects unsupported routes and malformed content types', async () => {
  const server = await startIsolatedServer({ settings: {}, statsDB: {} });
  try {
    const missing = await fetch(`${server.baseUrl}/api/does-not-exist`);
    assert.equal(missing.status, 404);

    const wrongContentType = await fetch(`${server.baseUrl}/api/datos`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ settings: {}, statsDB: {} })
    });
    assert.equal(wrongContentType.status, 400);
  } finally {
    await server.stop();
  }
});
