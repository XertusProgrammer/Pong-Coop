import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startIsolatedServer } from '../support/isolatedServer.js';

async function openAuthenticatedPage(server, browser, username) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  await page.goto(server.baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#authOverlay:not(.hidden)');
  await page.click('#authRegisterTab');
  await page.fill('#authUsername', username);
  await page.fill('#authPassword', 'browser-password');
  await page.click('#authSubmit');
  await page.waitForFunction(() => document.querySelector('#authOverlay').classList.contains('hidden'));
  await page.waitForSelector('#menuOverlay:not(.hidden)');
  return { context, page };
}

test('focused browser flows', async (t) => {
  const browser = await chromium.launch({ headless: true });
  const server = await startIsolatedServer();
  try {
    await t.test('menu pause and resume', async () => {
      const { context, page } = await openAuthenticatedPage(server, browser, 'focused_menu');
      try {
        await page.locator('#btnStartGame').waitFor({ state: 'visible' });
        await page.locator('#btnStartGame').click();
        await page.waitForFunction(() => {
          const pause = document.querySelector('#btnPause');
          return pause && !pause.disabled;
        }, null, { timeout: 60000 });
        await page.locator('#btnPause').click();
        await page.locator('#pauseOverlay').waitFor({ state: 'visible' });
        await page.locator('#btnResume').click();
        await page.locator('#pauseOverlay').waitFor({ state: 'hidden' });
        await page.locator('#btnMenu').click();
        await page.locator('#menuOverlay').waitFor({ state: 'visible' });
      } finally {
        await context.close();
      }
    });

    await t.test('mode selection and multiplayer entry', async () => {
      const { context, page } = await openAuthenticatedPage(server, browser, 'focused_modes');
      try {
        await page.locator('[data-mode="2p"]').click();
        assert.equal(await page.locator('#mainDifficultySection').evaluate((element) =>
          element.classList.contains('is-collapsed')), true);
        await page.locator('[data-mode="1p"]').click();
        await page.locator('#btnMultiplayerLobby').click();
        await page.locator('#multiplayerHomeScreen').waitFor({ state: 'visible' });
      } finally {
        await context.close();
      }
    });

    await t.test('keyboard start and pause remain usable', async () => {
      const { context, page } = await openAuthenticatedPage(server, browser, 'focused_keyboard');
      try {
        await page.locator('#btnStartGame').click();
        await page.waitForFunction(() => {
          const pause = document.querySelector('#btnPause');
          return pause && !pause.disabled;
        }, null, { timeout: 60000 });
        await page.locator('#pauseOverlay').waitFor({ state: 'hidden' });
        await page.keyboard.press('Escape');
        await page.locator('#pauseOverlay').waitFor({ state: 'visible' });
        assert.equal(await page.locator('#pauseOverlay').isVisible(), true);
      } finally {
        await context.close();
      }
    });
  } finally {
    await server.stop();
    await browser.close();
  }
});
