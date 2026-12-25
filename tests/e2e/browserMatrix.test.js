import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';
import { startIsolatedServer } from '../support/isolatedServer.js';

const initialData = {
  settings: { mode: '1p', difficulty: 'easy', p1Name: 'ROOKIE', p2Name: 'PARTNER', muted: true, volume: 0 },
  statsDB: { ROOKIE: { name: 'ROOKIE', color: '#00f3ff' } }
};

test('browser matrix smoke and responsive shell', async (t) => {
  for (const [name, type] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
    await t.test(name, async (subtest) => {
      let browser;
      try {
        browser = await type.launch({ headless: true });
      } catch (error) {
        subtest.skip(`Runtime no disponible: ${error.message}`);
        return;
      }

      const server = await startIsolatedServer(initialData);
      try {
        const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
        const page = await context.newPage();
        await page.goto(server.baseUrl, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#menuOverlay:not(.hidden)');
        assert.match(await page.title(), /Pong|PONG|Arcade/i);

        await page.keyboard.press('Tab');
        const keyboardFocusable = await page.evaluate(() => document.activeElement !== document.body);
        assert.equal(keyboardFocusable, true);

        const unnamedButtons = await page.locator('button:visible').evaluateAll((buttons) =>
          buttons.filter((button) => !(button.textContent.trim() || button.getAttribute('aria-label') || button.getAttribute('title')))
            .length);
        assert.equal(unnamedButtons, 0);

        await page.setViewportSize({ width: 390, height: 844 });
        const layout = await page.evaluate(() => ({
          width: document.documentElement.scrollWidth,
          viewport: window.innerWidth,
          menuVisible: getComputedStyle(document.querySelector('#menuOverlay')).display !== 'none'
        }));
        assert.ok(layout.width <= layout.viewport + 2, 'no debe aparecer desbordamiento horizontal');
        assert.equal(layout.menuVisible, true);
        await context.close();
      } finally {
        await browser.close();
        await server.stop();
      }
    });
  }
});
