import test from 'node:test';
import assert from 'node:assert/strict';
import { startIsolatedServer } from '../support/isolatedServer.js';

async function register(baseUrl, username = 'integration_user') {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: 'password-123' })
  });
  assert.equal(response.status, 201);
  return response.headers.get('set-cookie').split(';', 1)[0];
}

test('HTTP server serves the frontend and validates isolated data API requests', async () => {
  const server = await startIsolatedServer();

  try {
    const page = await fetch(`${server.baseUrl}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /PONG ARCADE/);

    const sharedConstants = await fetch(`${server.baseUrl}/shared/game/constants.js`);
    assert.equal(sharedConstants.status, 200);
    assert.match(sharedConstants.headers.get('cache-control'), /no-store/);

    const cookie = await register(server.baseUrl);
    const authenticated = (url, options = {}) => fetch(url, {
      ...options,
      headers: { ...options.headers, cookie }
    });

    const unauthenticatedData = await fetch(`${server.baseUrl}/api/datos`);
    assert.equal(unauthenticatedData.status, 401);

    const initialData = await authenticated(`${server.baseUrl}/api/datos`);
    assert.equal(initialData.status, 200);
    assert.match(initialData.headers.get('cache-control'), /no-store/);
    assert.deepEqual(await initialData.json(), {});

    const invalidData = await authenticated(`${server.baseUrl}/api/datos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: {} })
    });
    assert.equal(invalidData.status, 400);

    for (const invalidPayload of [
      { settings: [], statsDB: {} },
      { settings: {}, statsDB: [] }
    ]) {
      const invalidShape = await authenticated(`${server.baseUrl}/api/datos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(invalidPayload)
      });
      assert.equal(invalidShape.status, 400);
    }

    const malformedJson = await authenticated(`${server.baseUrl}/api/datos`, {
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
    const saved = await authenticated(`${server.baseUrl}/api/datos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    assert.equal(saved.status, 200);
    assert.deepEqual(await saved.json(), { ok: true });

    const reloaded = await authenticated(`${server.baseUrl}/api/datos`);
    assert.equal(reloaded.status, 200);
    const stored = await reloaded.json();
    assert.deepEqual(stored.settings, payload.settings);
    const xertusCode = stored.statsDB.XERTUS.friendCode;
    const monstCode = stored.statsDB.MONST.friendCode;
    assert.match(xertusCode, /^PONG-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.match(monstCode, /^PONG-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.notEqual(xertusCode, monstCode);
    assert.equal(stored.statsDB.XERTUS.friendCodeIssued, true);

    const issued = await authenticated(`${server.baseUrl}/api/friend-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profileName: 'xertus' })
    });
    assert.equal(issued.status, 200);
    assert.deepEqual(await issued.json(), { ok: true, friendCode: xertusCode });

    const missingFriendCode = await authenticated(`${server.baseUrl}/api/friend-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profileName: 'MISSING' })
    });
    assert.equal(missingFriendCode.status, 404);

    const unsupportedMethod = await authenticated(`${server.baseUrl}/api/datos`, { method: 'DELETE' });
    assert.equal(unsupportedMethod.status, 405);
    assert.equal(unsupportedMethod.headers.get('allow'), 'GET, POST');
  } finally {
    await server.stop();
  }
});

test('HTTP API rejects unsupported routes and malformed content types', async () => {
  const server = await startIsolatedServer({ settings: {}, statsDB: {} });
  try {
    const missing = await fetch(`${server.baseUrl}/api/does-not-exist`);
    assert.equal(missing.status, 404);

    const cookie = await register(server.baseUrl, 'integration_content_user');
    const wrongContentType = await fetch(`${server.baseUrl}/api/datos`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', cookie },
      body: JSON.stringify({ settings: {}, statsDB: {} })
    });
    assert.equal(wrongContentType.status, 400);
  } finally {
    await server.stop();
  }
});

test('accounts isolate player data and logout invalidates the session', async () => {
  const server = await startIsolatedServer();
  try {
    const first = await register(server.baseUrl, 'integration_first');
    const second = await register(server.baseUrl, 'integration_second');

    const saveFirst = await fetch(`${server.baseUrl}/api/datos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie: first },
      body: JSON.stringify({ settings: { volume: 17 }, statsDB: { FIRST: { name: 'FIRST' } } })
    });
    assert.equal(saveFirst.status, 200);

    const secondData = await fetch(`${server.baseUrl}/api/datos`, { headers: { cookie: second } });
    assert.equal(secondData.status, 200);
    assert.deepEqual(await secondData.json(), {});

    const login = await fetch(`${server.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'integration_first', password: 'password-123' })
    });
    assert.equal(login.status, 200);
    const loggedInCookie = login.headers.get('set-cookie').split(';', 1)[0];

    const me = await fetch(`${server.baseUrl}/api/auth/me`, { headers: { cookie: loggedInCookie } });
    assert.equal(me.status, 200);
    assert.deepEqual((await me.json()).user, { username: 'integration_first' });

    const badLogin = await fetch(`${server.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'integration_first', password: 'wrong-password' })
    });
    assert.equal(badLogin.status, 401);

    const logout = await fetch(`${server.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { cookie: loggedInCookie }
    });
    assert.equal(logout.status, 200);

    const expiredSession = await fetch(`${server.baseUrl}/api/auth/me`, { headers: { cookie: loggedInCookie } });
    assert.equal(expiredSession.status, 401);
  } finally {
    await server.stop();
  }
});

test('HTTP auth and payload boundaries reject duplicates and oversized bodies', async () => {
  const server = await startIsolatedServer();
  try {
    const teapot = await fetch(`${server.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'teapot', password: '418' })
    });
    assert.equal(teapot.status, 418);

    await register(server.baseUrl, 'integration_boundary');
    const duplicate = await fetch(`${server.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'integration_boundary', password: 'password-123' })
    });
    assert.equal(duplicate.status, 409);

    const invalidUsername = await fetch(`${server.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'invalid user', password: 'password-123' })
    });
    assert.equal(invalidUsername.status, 400);

    const cookie = await register(server.baseUrl, 'integration_oversized');
    const oversized = await fetch(`${server.baseUrl}/api/datos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ settings: { padding: 'x'.repeat(6 * 1024 * 1024) }, statsDB: {} })
    });
    assert.equal(oversized.status, 413);
  } finally {
    await server.stop();
  }
});

test('revoked sessions cannot read or write player data and concurrent writes remain valid', async () => {
  const server = await startIsolatedServer();
  try {
    const cookie = await register(server.baseUrl, 'session_recovery');
    await fetch(`${server.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { cookie }
    });

    const revokedGet = await fetch(`${server.baseUrl}/api/datos`, { headers: { cookie } });
    assert.equal(revokedGet.status, 401);
    const revokedPost = await fetch(`${server.baseUrl}/api/datos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ settings: {}, statsDB: {} })
    });
    assert.equal(revokedPost.status, 401);

    const login = await fetch(`${server.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'session_recovery', password: 'password-123' })
    });
    assert.equal(login.status, 200);
    const activeCookie = login.headers.get('set-cookie').split(';', 1)[0];
    const writes = Array.from({ length: 8 }, (_, index) =>
      fetch(`${server.baseUrl}/api/datos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: activeCookie },
        body: JSON.stringify({
          settings: { volume: index },
          statsDB: { PLAYER: { name: 'PLAYER', generation: index } }
        })
      }));

    const responses = await Promise.all(writes);
    assert.equal(responses.every((response) => response.status === 200), true);
    const saved = await fetch(`${server.baseUrl}/api/datos`, { headers: { cookie: activeCookie } });
    assert.equal(saved.status, 200);
    const data = await saved.json();
    assert.equal(typeof data.settings.volume, 'number');
    assert.equal(data.statsDB.PLAYER.name, 'PLAYER');
  } finally {
    await server.stop();
  }
});
