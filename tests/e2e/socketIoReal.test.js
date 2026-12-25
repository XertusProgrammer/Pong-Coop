import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startIsolatedServer } from '../support/isolatedServer.js';

async function registerAndLoad(page, server, username, data) {
  page.__testErrors = [];
  page.on('pageerror', (error) => page.__testErrors.push(error.message));
  await page.goto(server.baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#authOverlay:not(.hidden)');
  await page.click('#authRegisterTab');
  await page.fill('#authUsername', username);
  await page.fill('#authPassword', 'browser-password');
  await page.click('#authSubmit');
  await page.waitForFunction(() => document.querySelector('#authOverlay').classList.contains('hidden'));
  await page.evaluate(async (payload) => {
    const response = await fetch('/api/datos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!response.ok) throw new Error(`No se pudieron guardar datos: ${response.status}`);
  }, data);
  await page.reload({ waitUntil: 'domcontentloaded' });
  try {
    await page.waitForFunction(() => window.__testNetworkApi?.socket.connected, null, { timeout: 60000 });
  } catch (error) {
    const diagnostic = await page.evaluate(() => ({
      hasIo: typeof window.io,
      hasNetwork: Boolean(window.__testNetworkApi),
      connected: window.__testNetworkApi?.socket?.connected,
      authHidden: document.querySelector('#authOverlay')?.classList.contains('hidden')
    }));
    throw new Error(`${error.message}; diagnostic=${JSON.stringify(diagnostic)}; pageErrors=${JSON.stringify(page.__testErrors)}`);
  }
}

test('real Socket.IO clients create, join, ready and close a room', async (t) => {
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (error) {
    t.skip(`Runtime Chromium no disponible: ${error.message}`);
    return;
  }

  const server = await startIsolatedServer();
  const hostContext = await browser.newContext();
  const joinContext = await browser.newContext();
  await hostContext.addInitScript(() => {
    window.__PONG_ENABLE_TEST_HOOKS__ = true;
  });
  await joinContext.addInitScript(() => {
    window.__PONG_ENABLE_TEST_HOOKS__ = true;
  });
  const host = await hostContext.newPage();
  const join = await joinContext.newPage();
  try {
    const data = {
      settings: {
        mode: '1p', difficulty: 'easy', p1Name: 'ROOKIE', p2Name: 'PARTNER',
        p1Color: '#00f3ff', p2Color: '#ff6a00', muted: true, volume: 0,
        customMatch: {
          spectator: false,
          leftTeam: [{ type: 'p1', diff: 'easy' }, { type: 'ai', diff: 'easy' }],
          rightTeam: [{ type: 'ai', diff: 'easy' }, { type: 'ai', diff: 'easy' }]
        }
      },
      statsDB: {
        ROOKIE: { name: 'ROOKIE', color: '#00f3ff', modes: { '1p': { easy: { played: 0, wins: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, bestRally: 0 } } } },
        PARTNER: { name: 'PARTNER', color: '#ff6a00', modes: { '1p': { easy: { played: 0, wins: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, bestRally: 0 } } } }
      }
    };
    await registerAndLoad(host, server, 'socket_real_user', data);
    await join.goto(server.baseUrl, { waitUntil: 'domcontentloaded' });
    await join.waitForSelector('#authOverlay:not(.hidden)');
    await join.click('#authRegisterTab');
    await join.fill('#authUsername', 'socket_join_user');
    await join.fill('#authPassword', 'browser-password');
    await join.click('#authSubmit');
    await join.waitForFunction(() => document.querySelector('#authOverlay').classList.contains('hidden'));
    await join.evaluate(async (payload) => {
      const response = await fetch('/api/datos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error(`No se pudieron guardar datos: ${response.status}`);
    }, data);
    await join.reload({ waitUntil: 'domcontentloaded' });
    await join.waitForFunction(() => window.__testNetworkApi?.socket.connected);

    await host.evaluate(() => {
      window.__socketEvents = [];
      window.__testNetworkApi.socket.on('room-created', (payload) => {
        window.__socketEvents.push({ name: 'room-created', payload });
      });
      window.__testNetworkApi.socket.on('room-error', (payload) => {
        window.__socketEvents.push({ name: 'room-error', payload });
      });
      window.__testNetworkApi.socket.on('room-closed', (payload) => {
        window.__socketEvents.push({ name: 'room-closed', payload });
      });
      window.__testNetworkApi.socket.emit('create-room', {
        mode: '1v1', difficulty: 'easy', profileName: 'ROOKIE',
        visuals: { arenaTheme: 'neon', arenaBorderColor: '#00f3ff', ballStyle: 'simple' }
      });
    });
    await host.waitForFunction(() => window.__socketEvents.some((event) => event.name === 'room-created'));
    const code = await host.evaluate(() =>
      window.__socketEvents.find((event) => event.name === 'room-created').payload.code);

    await join.evaluate(() => {
      window.__socketEvents = [];
      window.__testNetworkApi.socket.on('room-joined', (payload) => {
        window.__socketEvents.push({ name: 'room-joined', payload });
      });
      window.__testNetworkApi.socket.on('game-start', (payload) => {
        window.__socketEvents.push({ name: 'game-start', payload });
      });
      window.__testNetworkApi.socket.on('room-closed', (payload) => {
        window.__socketEvents.push({ name: 'room-closed', payload });
      });
    });
    await join.evaluate((roomCode) => {
      window.__testNetworkApi.socket.emit('join-room', { code: roomCode, profileName: 'PARTNER' });
    }, code);
    await join.waitForFunction(() => window.__socketEvents.some((event) => event.name === 'room-joined'));

    await host.evaluate(() => window.__testNetworkApi.socket.emit('player-ready', { ready: true }));
    await join.evaluate(() => window.__testNetworkApi.socket.emit('player-ready', { ready: true }));
    await Promise.all([
      host.waitForFunction(() => window.__testNetworkApi.socket.connected),
      join.waitForFunction(() => window.__socketEvents.some((event) => event.name === 'game-start'))
    ]);

    await join.evaluate(() => window.__testNetworkApi.socket.disconnect());
    await host.waitForFunction(() =>
      window.__socketEvents.some((event) => event.name === 'room-closed'));
  } finally {
    await hostContext.close();
    await joinContext.close();
    await browser.close();
    await server.stop();
  }
});

test('unauthenticated real Socket.IO client cannot create a room', async (t) => {
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (error) {
    t.skip(`Runtime Chromium no disponible: ${error.message}`);
    return;
  }

  const server = await startIsolatedServer();
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(server.baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.io === 'function');
    await page.evaluate(() => {
      window.__unauthEvents = [];
      window.__unauthSocket = window.io();
      window.__unauthSocket.on('room-error', (payload) =>
        window.__unauthEvents.push(payload));
      window.__unauthSocket.emit('create-room', {
        mode: '1v1', difficulty: 'easy', profileName: 'ROOKIE'
      });
    });
    await page.waitForFunction(() => window.__unauthEvents.length > 0);
    const message = await page.evaluate(() => window.__unauthEvents.at(-1)?.message);
    assert.equal(message, 'Inicia sesión para crear una sala.');
  } finally {
    await context.close();
    await browser.close();
    await server.stop();
  }
});

test('real Socket.IO client reconnects after a transport disconnect', async (t) => {
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (error) {
    t.skip(`Runtime Chromium no disponible: ${error.message}`);
    return;
  }

  const server = await startIsolatedServer();
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await page.goto(server.baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.io === 'function');
    await page.evaluate(() => {
      window.__reconnectSocket = window.io();
    });
    await page.waitForFunction(() => window.__reconnectSocket.connected);
    await page.evaluate(() => window.__reconnectSocket.disconnect());
    await page.evaluate(() => window.__reconnectSocket.connect());
    await page.waitForFunction(() => window.__reconnectSocket.connected, null, { timeout: 15000 });
  } finally {
    await context.close();
    await browser.close();
    await server.stop();
  }
});
