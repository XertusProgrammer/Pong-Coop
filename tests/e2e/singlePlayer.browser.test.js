import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { startIsolatedServer } from '../support/isolatedServer.js';

const browserExecutable = await findBrowserExecutable();

async function findBrowserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    process.env.CHROME_PATH,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    chromium.executablePath()
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {}
  }
  return null;
}

function createStatsBucket() {
  return { played: 0, wins: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, bestRally: 0 };
}

function createProfile(name, color, unlocked = false) {
  return {
    name,
    color,
    gold: 0,
    lurkStatus: unlocked ? 'legit' : 'none',
    lurkUnlocked: unlocked,
    lurkSkin: false,
    rogerStatus: unlocked ? 'legit' : 'none',
    rogerUnlocked: unlocked,
    rogerSkin: false,
    unlockedNormal: unlocked,
    unlockedHard: unlocked,
    modes: {
      '1p': {
        easy: createStatsBucket(),
        normal: createStatsBucket(),
        hard: createStatsBucket(),
        impossible: createStatsBucket(),
        roger: createStatsBucket()
      },
      '2p_coop': createStatsBucket(),
      '2p': createStatsBucket(),
      custom: createStatsBucket()
    }
  };
}

function createGameData(playerName = 'ROOKIE', { invalidExclusiveSettings = false } = {}) {
  return {
    settings: {
      mode: '1p',
      difficulty: invalidExclusiveSettings ? 'impossible' : 'easy',
      p1Name: playerName,
      p2Name: 'JUGADOR 2',
      p1Color: invalidExclusiveSettings ? '#dc143c' : '#00f3ff',
      p2Color: '#39ff14',
      p1LurkSkin: invalidExclusiveSettings,
      p2LurkSkin: false,
      p1RogerSkin: false,
      p2RogerSkin: false,
      muted: true,
      volume: 0,
      customMatch: {
        spectator: false,
        leftTeam: [{ type: 'p1', diff: 'easy' }, { type: 'ai', diff: 'easy' }],
        rightTeam: [{ type: 'ai', diff: 'easy' }, { type: 'ai', diff: 'easy' }]
      }
    },
    statsDB: {
      ROOKIE: createProfile('ROOKIE', '#00f3ff'),
      VETERAN: createProfile('VETERAN', '#ffe600', true)
    }
  };
}

async function withApp(browser, initialData, callback, options = {}) {
  const server = await startIsolatedServer(initialData);
  let context;
  const pageErrors = [];

  try {
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addInitScript(() => {
      window.__PONG_ENABLE_TEST_HOOKS__ = true;
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.addInitScript(() => {
      window.__testPaddleRects = [];
      window.__testHudTexts = [];
      const contextPrototype = CanvasRenderingContext2D.prototype;
      const originalRoundRect = contextPrototype.roundRect;
      const originalFillText = contextPrototype.fillText;

      contextPrototype.roundRect = function (x, y, width, height, ...rest) {
        const color = String(this.fillStyle).toLowerCase();
        window.__testPaddleRects.push({
          x, y, width, height, color,
          canvasId: this.canvas.id,
          isPreview: this.canvas.hasAttribute('data-battle-paddle-preview')
        });
        if (window.__testPaddleRects.length > 12000) {
          window.__testPaddleRects.splice(0, 4000);
        }
        return originalRoundRect.call(this, x, y, width, height, ...rest);
      };

      contextPrototype.fillText = function (text, ...rest) {
        if (typeof text === 'string' && (text.includes('❤️') || text.includes('🖤'))) {
          window.__testHudTexts.push(text);
        }
        return originalFillText.call(this, text, ...rest);
      };
    });
    if (options.mockAudio) {
      await page.addInitScript(() => {
        window.__testAudioStarts = 0;
        window.AudioContext = class {
          constructor() {
            this.currentTime = 0;
            this.state = 'running';
            this.destination = {};
          }
          createOscillator() {
            return {
              frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
              connect() {},
              start() { window.__testAudioStarts += 1; },
              stop() {}
            };
          }
          createGain() {
            return {
              gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
              connect() {}
            };
          }
          resume() { return Promise.resolve(); }
        };
      });
    }
    await page.goto(server.baseUrl, { waitUntil: 'domcontentloaded' });
    await authenticatePage(page, 'e2e_host');
    await page.evaluate(async (data) => {
      await fetch('/api/datos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    }, initialData);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      (name) => window.__testGameApi?.getProfiles().settings.p1Name === name &&
        !document.querySelector('#menuOverlay').classList.contains('hidden') &&
        document.querySelector('#modeBadge').textContent.includes('1 vs IA'),
      initialData.settings.p1Name,
      { timeout: 60000 }
    );
    await callback(page, server);
    assert.deepEqual(pageErrors, [], 'la página no debe producir excepciones JavaScript');
  } finally {
    if (context) await context.close();
    await server.stop();
  }
}

async function authenticatePage(page, username) {
  await page.waitForLoadState('domcontentloaded');
  if (!(await page.locator('#authOverlay').isVisible())) return;
  await page.waitForSelector('#authOverlay:not(.hidden)');
  await page.click('#authRegisterTab');
  await page.fill('#authUsername', username);
  await page.fill('#authPassword', 'browser-password');
  await page.click('#authSubmit');
  await page.waitForFunction(() => document.querySelector('#authOverlay').classList.contains('hidden'));
}

async function waitForPaddle(page, { color, x, width, height }) {
  await page.waitForFunction(
    (expected) => (window.__testPaddleRects || []).some((paddle) =>
      paddle.color === expected.color &&
      Math.abs(paddle.x - expected.x) < 0.01 &&
      paddle.width === expected.width &&
      paddle.height === expected.height
    ),
    { color: color.toLowerCase(), x, width, height },
    { timeout: 5000 }
  );
}

async function getPaddle(page, { color, x, width, height }) {
  return page.evaluate((expected) => {
    const paddles = window.__testPaddleRects || [];
    for (let index = paddles.length - 1; index >= 0; index -= 1) {
      const paddle = paddles[index];
      if (
        paddle.color === expected.color &&
        Math.abs(paddle.x - expected.x) < 0.01 &&
        paddle.width === expected.width &&
        paddle.height === expected.height
      ) return paddle;
    }
    return null;
  }, { color: color.toLowerCase(), x, width, height });
}

async function assertBattlePaddlePreviewMatches(page, previewCanvasId, color, height) {
  await page.locator('#btnStartGame').click();
  await page.waitForFunction(({ expectedColor, expectedHeight }) =>
    window.__testPaddleRects.some((rect) =>
      rect.canvasId === 'gameCanvas' && !rect.isPreview &&
      rect.width === 14 && rect.height === expectedHeight && rect.color === expectedColor),
  { expectedColor: color, expectedHeight: height });

  const traces = await page.evaluate(({ canvasId, expectedColor, expectedHeight }) => {
    const records = window.__testPaddleRects;
    const getTrace = (targetCanvasId, isPreview) => {
      const start = records.findIndex((rect) =>
        rect.canvasId === targetCanvasId && rect.isPreview === isPreview &&
        rect.width === 14 && rect.height === expectedHeight && rect.color === expectedColor);
      if (start < 0) return null;
      const [first, ...details] = records.slice(start, start + 3);
      return [first, ...details].map((rect) => ({
        x: Number((rect.x - first.x).toFixed(4)),
        y: Number((rect.y - first.y).toFixed(4)),
        width: rect.width,
        height: rect.height,
        color: rect.color
      }));
    };
    return {
      battle: getTrace('gameCanvas', false),
      preview: getTrace(canvasId, true)
    };
  }, { canvasId: previewCanvasId, expectedColor: color, expectedHeight: height });

  assert.ok(traces.battle);
  assert.ok(traces.preview);
  assert.deepEqual(traces.preview, traces.battle);

  await page.locator('#btnMenu').click();
  await page.locator('#menuOverlay').waitFor({ state: 'visible' });
}

test('single-player browser workflows', {
  skip: browserExecutable ? false : 'Instala Chromium o define CHROME_PATH para ejecutar las pruebas de navegador.'
}, async (t) => {
  const browser = await chromium.launch({ executablePath: browserExecutable, headless: true });

  try {
    await t.test('menú, modos, teclado, ratón, pausa y vuelta al menú', async () => {
      await withApp(browser, createGameData(), async (page) => {
        const arenaSize = await page.locator('#arenaContainer').evaluate((arena) => {
          const { width, height } = arena.getBoundingClientRect();
          return { width, height };
        });
        assert.ok(arenaSize.width >= 1200, 'la mesa debe aprovechar mejor el espacio disponible');
        assert.ok(Math.abs(arenaSize.width / arenaSize.height - 1000 / 560) < 0.01,
          'la mesa debe conservar su proporción');

        assert.equal(await page.locator('#btnDiffNormal').isDisabled(), true);
        assert.equal(await page.locator('#btnDiffHard').isDisabled(), true);
        assert.equal(await page.locator('#btnDiffImpossible').isVisible(), false);

        await page.locator('[data-mode="2p"]').click();
        assert.equal(await page.locator('#mainDifficultySection').evaluate((element) =>
          element.classList.contains('is-collapsed')), true);
        assert.equal(await page.locator('#btnDiffRoger').isDisabled(), true);

        await page.locator('[data-mode="1p"]').click();
        assert.equal(await page.locator('#btnDiffRoger').isDisabled(), false);
        assert.match(await page.locator('#btnDiffRoger').innerText(), /6/);
        await page.locator('[data-diff="roger"]').click();
        await page.locator('#btnStartGame').click();
        await page.locator('#bossChallengeOverlay').waitFor({ state: 'visible' });
        assert.match(await page.locator('#bossChallengeTitle').innerText(), /ROGER/);
        assert.match(await page.locator('#bossChallengeCost').innerText(), /-6/);
        assert.match(await page.locator('#bossChallengeBalance').innerText(), /0/);
        assert.equal(await page.locator('#bossChallengePlayerPreview').getAttribute('data-color'), '#00f3ff');
        assert.equal(await page.locator('#bossChallengeBossPreview').getAttribute('data-preview-boss'), 'roger');
        assert.equal(await page.locator('.boss-arena-preview .preview-ball').count(), 0);
        await page.locator('#btnConfirmBossChallenge').click();
        assert.match(await page.locator('#toastMsg').innerText(), /Necesitas 6 monedas/);
        await page.locator('#bossChallengeOverlay').waitFor({ state: 'visible' });
        await page.locator('#btnCancelBossChallenge').click();
        await page.locator('[data-diff="easy"]').click();
        await page.locator('#btnStartGame').click();
        assert.equal(await page.locator('#btnPause').isDisabled(), false);
        await waitForPaddle(page, { color: '#00f3ff', x: 34, width: 14, height: 132 });

        const p1Paddle = { color: '#00f3ff', x: 34, width: 14, height: 132 };
        const beforeKeyMove = await getPaddle(page, p1Paddle);
        await page.keyboard.down('s');
        await page.waitForTimeout(250);
        await page.keyboard.up('s');
        await page.waitForFunction((startY) => {
          const paddles = window.__testPaddleRects || [];
          const current = [...paddles].reverse().find((paddle) =>
            paddle.color === '#00f3ff' && paddle.x === 34 &&
            paddle.width === 14 && paddle.height === 132
          );
          return current && current.y > startY + 3;
        }, beforeKeyMove.y);

        const afterKeyRelease = await getPaddle(page, p1Paddle);
        await page.waitForTimeout(100);
        const afterReleaseWait = await getPaddle(page, p1Paddle);
        assert.ok(Math.abs(afterReleaseWait.y - afterKeyRelease.y) < 1,
          'soltar la tecla debe detener la pala de inmediato');

        const beforeOppositeKeys = afterReleaseWait.y;
        await page.keyboard.down('s');
        await page.keyboard.down('w');
        await page.waitForTimeout(250);
        const afterOppositeKeys = await getPaddle(page, p1Paddle);
        await page.waitForTimeout(250);
        const laterOppositeKeys = await getPaddle(page, p1Paddle);
        assert.ok(Math.abs(afterOppositeKeys.y - beforeOppositeKeys) <= 15 &&
          Math.abs(laterOppositeKeys.y - afterOppositeKeys.y) <= 15,
          `mantener arriba y abajo debe cancelar el movimiento (${beforeOppositeKeys} -> ${afterOppositeKeys.y})`);
        await page.keyboard.up('s');
        await page.keyboard.up('w');

        const canvasRect = await page.locator('#gameCanvas').evaluate((canvas) => {
          const { x, y, width, height } = canvas.getBoundingClientRect();
          return { x, y, width, height };
        });
        await page.mouse.move(canvasRect.x + canvasRect.width / 2, canvasRect.y + canvasRect.height * 0.92);
        await page.waitForFunction(() => {
          const paddles = window.__testPaddleRects || [];
          const current = [...paddles].reverse().find((paddle) =>
            paddle.color === '#00f3ff' && paddle.x === 34 &&
            paddle.width === 14 && paddle.height === 132
          );
          return current && current.y > 300;
        });

        await page.locator('#btnPause').click();
        await page.locator('#pauseOverlay').waitFor({ state: 'visible' });
        await page.locator('#btnResume').click();
        await page.locator('#pauseOverlay').waitFor({ state: 'hidden' });
        assert.equal(await page.locator('#pauseOverlay').isVisible(), false);
        await page.locator('#btnMenu').click();
        await page.locator('#menuOverlay').waitFor({ state: 'visible' });
        assert.equal(await page.locator('#menuOverlay').isVisible(), true);
        assert.equal(await page.locator('#btnPause').isDisabled(), true);
      });
    });

    await t.test('resumen de perfiles arriba del menú refleja participantes y pala equipada', async () => {
      const initialData = createGameData();
      initialData.settings.p1LurkSkin = true;
      initialData.statsDB.ROOKIE.lurkStatus = 'legit';
      initialData.statsDB.ROOKIE.lurkUnlocked = true;
      initialData.statsDB.ROOKIE.lurkSkin = true;
      initialData.statsDB.ROOKIE.rogerStatus = 'legit';
      initialData.statsDB.ROOKIE.rogerUnlocked = true;

      await withApp(browser, initialData, async (page) => {
        const cards = page.locator('.player-profile-card');
        assert.equal(await cards.count(), 1);
        assert.match(await cards.first().innerText(), /ROOKIE/);
        assert.match(await cards.first().innerText(), /Celeste/);
        assert.doesNotMatch(await cards.first().innerText(), /#00F3FF/);
        assert.match(await cards.first().innerText(), /Pala LURK/);
        assert.match(await cards.first().locator('.profile-gold').innerText(), /0/);
        assert.equal(await cards.first().locator('.profile-paddle-icon.is-lurk').count(), 1);
        const paddleMiniature = cards.first().locator('#profilePaddlePreview1');
        assert.equal(await paddleMiniature.getAttribute('data-skin'), 'lurk');
        await page.waitForFunction(() => window.__testPaddleRects.some((rect) =>
          rect.canvasId === 'profilePaddlePreview1' && rect.isPreview &&
          rect.width === 14 && rect.height === 132 && rect.color === '#00f3ff'));
        const lurkMiniatureDraws = await page.evaluate(() => window.__testPaddleRects.filter((rect) =>
          rect.canvasId === 'profilePaddlePreview1' && rect.isPreview));
        assert.ok(lurkMiniatureDraws.length >= 3);
        assert.equal(await cards.first().locator('.profile-achievements svg').count(), 2);
        assert.equal(
          await cards.first().locator('.profile-achievements [title*="LURK derrotado legítimamente"] svg')
            .getAttribute('stroke'),
          '#dc143c'
        );
        assert.equal(
          await cards.first().locator('.profile-achievements [title*="ROGER derrotado legítimamente"] svg')
            .getAttribute('stroke'),
          '#e879f9'
        );
        const profileStyle = await cards.first().evaluate((card) => ({
          goldFontSize: Number.parseFloat(getComputedStyle(card.querySelector('.profile-gold-value')).fontSize),
          colorFontSize: Number.parseFloat(getComputedStyle(card.querySelector('.profile-color-value')).fontSize),
          paddleFontSize: Number.parseFloat(getComputedStyle(card.querySelector('.profile-paddle-name')).fontSize),
          starSize: Number.parseFloat(getComputedStyle(card.querySelector('.profile-achievements svg')).width),
          starsBesideName: card.querySelector('.profile-name-row .profile-achievements') !== null,
          detailJustification: getComputedStyle(card.querySelector('.profile-card-details')).justifyContent,
          detailColumnGap: Number.parseFloat(getComputedStyle(card.querySelector('.profile-card-details')).columnGap)
        }));
        assert.ok(profileStyle.goldFontSize >= 19);
        assert.ok(profileStyle.colorFontSize >= 13);
        assert.ok(profileStyle.paddleFontSize >= 14);
        assert.ok(profileStyle.starSize >= 22);
        assert.equal(profileStyle.starsBesideName, true);
        assert.notEqual(profileStyle.detailJustification, 'space-between');
        assert.ok(profileStyle.detailColumnGap <= 12);

        await page.locator('#btnOpenSettings').click();
        await page.locator('[data-settings-tab="paddle"]').click();
        assert.equal(await page.locator('[data-paddle="roger"] .paddle-choice-preview').count(), 1);
        assert.equal(await page.locator('[data-paddle="roger"]').innerText(), 'ROGER / ROGY');
        assert.equal(
          await page.locator('[data-paddle="roger"] .paddle-choice-preview')
            .getAttribute('data-color'),
          '#00f3ff'
        );
        assert.equal(await page.locator('#paddleChoicePreview-lurk').getAttribute('data-skin'), 'lurk');
        assert.equal(await page.locator('#settingsPaddlePreview').getAttribute('data-skin'), 'lurk');
        assert.ok(await page.locator('#paddleChoicePreview-lurk').evaluate((canvas) => canvas.width > 0 && canvas.height > 0));
        assert.ok(await page.locator('#settingsPaddlePreview').evaluate((canvas) => canvas.width > 0 && canvas.height > 0));
        await page.locator('#btnCancelSettings').click();
        await assertBattlePaddlePreviewMatches(page, 'profilePaddlePreview1', '#00f3ff', 132);

        const layout = await page.evaluate(() => ({
          profileBottom: document.querySelector('#menuProfileHeader').getBoundingClientRect().bottom,
          menuTop: document.querySelector('#menuOverlay > .menu-card').getBoundingClientRect().top
        }));
        assert.ok(layout.profileBottom <= layout.menuTop);

        await page.locator('[data-mode="2p_coop"]').click();
        await page.waitForFunction(() => document.querySelectorAll('.player-profile-card').length === 2);
        assert.match(await cards.nth(1).innerText(), /JUGADOR 2/);

        await page.setViewportSize({ width: 390, height: 844 });
        const mobileLayout = await page.evaluate(() => ({
          headerRight: document.querySelector('#menuProfileHeader').getBoundingClientRect().right,
          viewportWidth: window.innerWidth,
          profileColumns: getComputedStyle(document.querySelector('#playersPreviewBar'))
            .gridTemplateColumns.split(' ').length
        }));
        assert.ok(mobileLayout.headerRight <= mobileLayout.viewportWidth);
        assert.equal(mobileLayout.profileColumns, 1);

        await page.locator('[data-mode="custom"]').click();
        await page.waitForFunction(() => document.querySelectorAll('.player-profile-card').length === 1);
      });
    });

    await t.test('preview de ROGER reutiliza el renderizado de batalla', async () => {
      const initialData = createGameData();
      initialData.settings.p1Color = '#a855f7';
      initialData.settings.p1RogerSkin = true;
      initialData.statsDB.ROOKIE.rogerStatus = 'legit';
      initialData.statsDB.ROOKIE.rogerUnlocked = true;
      initialData.statsDB.ROOKIE.rogerSkin = true;

      await withApp(browser, initialData, async (page) => {
        const miniature = page.locator('.profile-paddle-icon.is-roger');
        assert.equal(await miniature.count(), 1);
        assert.equal(await page.locator('#profilePaddlePreview1').getAttribute('data-skin'), 'roger');
        await page.waitForFunction(() => window.__testPaddleRects.some((rect) =>
          rect.canvasId === 'profilePaddlePreview1' && rect.isPreview &&
          rect.width === 14 && rect.height === 132 && rect.color === '#a855f7'));
        const miniatureDraws = await page.evaluate(() => window.__testPaddleRects.filter((rect) =>
          rect.canvasId === 'profilePaddlePreview1' && rect.isPreview));
        assert.ok(miniatureDraws.some((rect) =>
          rect.width === 9.2 && rect.height === 122 && rect.color === 'rgba(14, 6, 32, 0.76)'));
        await assertBattlePaddlePreviewMatches(page, 'profilePaddlePreview1', '#a855f7', 132);

        await page.locator('#btnOpenSettings').click();
        await page.locator('[data-settings-tab="paddle"]').click();
        const settingsPreview = page.locator('#settingsPaddlePreview');
        assert.equal(await settingsPreview.getAttribute('data-skin'), 'roger');
        assert.equal(await settingsPreview.getAttribute('data-color'), '#a855f7');
        assert.equal(
          await page.locator('#paddleChoicePreview-roger').getAttribute('data-color'),
          '#a855f7'
        );
        assert.ok(await settingsPreview.evaluate((canvas) => canvas.width > 0 && canvas.height > 0));
        assert.ok(await page.locator('#paddleChoicePreview-roger').evaluate((canvas) => canvas.width > 0 && canvas.height > 0));
        await page.waitForFunction(() => window.__testPaddleRects.some((rect) =>
          rect.canvasId === 'settingsPaddlePreview' && rect.isPreview &&
          rect.width === 14 && rect.height === 132 && rect.color === '#a855f7'));
        await page.locator('#btnCancelSettings').click();
        await assertBattlePaddlePreviewMatches(page, 'settingsPaddlePreview', '#a855f7', 132);
      });
    });

    await t.test('perfil bloqueado no equipa exclusivas; guardar y cancelar ajustes', async () => {
      const initialData = createGameData();
      initialData.settings.arenaBorderColor = '#123abc';
      await withApp(browser, initialData, async (page, server) => {
        await page.locator('#btnOpenSettings').click();
        await page.locator('[data-settings-tab="sound"]').click();
        assert.equal(await page.locator('#settingsSectionTitle').innerText(), 'Sonidos del jugador');
        assert.equal(await page.locator('#settingsSoundPlayerName').innerText(), 'ROOKIE');
        assert.equal(await page.locator('#profileGoalSound option').count(), 1);
        assert.equal(await page.locator('#profileGoalSound').inputValue(), 'default');
        assert.equal(await page.locator('#profileVictorySound option').count(), 1);
        assert.equal(await page.locator('#profileVictorySound').inputValue(), 'default');
        await page.evaluate(() => {
          const settings = window.__testGameApi.getProfiles().settings;
          settings.muted = false;
          settings.volume = 100;
          window.__testAudioStarts = 0;
        });
        await page.locator('#btnPreviewGoalSound').click();
        const goalPreviewOscillators = await page.evaluate(() => window.__testAudioStarts);
        assert.ok(goalPreviewOscillators >= 2, 'la vista previa de gol debe reproducir sus tonos');
        await page.locator('#btnPreviewVictorySound').click();
        const victoryPreviewOscillators = await page.evaluate(() => window.__testAudioStarts);
        assert.ok(victoryPreviewOscillators - goalPreviewOscillators >= 4, 'la vista previa de victoria debe reproducir su fanfarria');
        await page.evaluate(() => {
          const settings = window.__testGameApi.getProfiles().settings;
          settings.muted = true;
          settings.volume = 0;
        });
        await page.locator('[data-settings-tab="profile"]').click();
        const previewBounds = await page.locator('#settingsMatchPreview').boundingBox();
        assert.ok(previewBounds.width >= 300);
        assert.ok(previewBounds.height >= 180);
        assert.equal(await page.locator('#profileAge').getAttribute('min'), '3');
        assert.equal(await page.locator('#profileAge').getAttribute('max'), '120');
        assert.notEqual(await page.locator('#profileFriendCode').getAttribute('readonly'), null);
        await page.locator('#profileAge').fill('2');
        await page.locator('#btnCloseSettings').click();
        assert.match(await page.locator('#toastMsg').innerText(), /Edad inválida/);
        assert.equal(await page.locator('#settingsOverlay').isVisible(), true);
        await page.locator('#profileAge').fill('');
        await page.locator('[data-settings-tab="color"]').click();
        assert.equal(await page.locator('#swatchesP1 [data-hex="#dc143c"]').isDisabled(), true);
        assert.equal(await page.locator('#swatchesP1 [data-hex="#a855f7"]').isDisabled(), true);
        await page.locator('[data-settings-tab="paddle"]').click();
        assert.equal(await page.locator('[data-paddle="lurk"]').isDisabled(), true);

        await page.locator('[data-settings-tab="profile"]').click();
        await page.locator('#nameP1').fill('veteran');
        await page.locator('[data-settings-tab="color"]').click();
        assert.equal(await page.locator('#swatchesP1 [data-hex="#dc143c"]').isDisabled(), false);
        assert.equal(await page.locator('#swatchesP1 [data-hex="#a855f7"]').isDisabled(), false);
        await page.locator('#swatchesP1 [data-hex="#ffe600"]').click();
        await page.locator('[data-settings-player="2"]').click();
        assert.equal(await page.locator('#swatchesP1 [data-hex="#ffe600"]').isDisabled(), false);
        await page.locator('[data-settings-tab="sound"]').click();
        assert.equal(await page.locator('#settingsSoundPlayerName').innerText(), 'JUGADOR 2');
        assert.equal(await page.locator('#profileGoalSound').inputValue(), 'default');
        assert.equal(await page.locator('#profileVictorySound').inputValue(), 'default');
        await page.locator('[data-settings-tab="color"]').click();
        await page.locator('#swatchesP1 [data-hex="#ffe600"]').click();
        assert.equal(await page.locator('#swatchesP1 [data-hex="#ffe600"]').getAttribute('class').then((className) => className.includes('selected')), true);
        await page.locator('#btnCancelSettings').click();
        assert.equal(await page.evaluate(() => window.__testGameApi.getProfiles().settings.p1Name), 'ROOKIE');

        await page.locator('#btnOpenSettings').click();
        await page.locator('#nameP1').fill(' veteran ');
        await page.locator('[data-settings-tab="paddle"]').click();
        await page.locator('[data-paddle="roger"]').click();
        await page.locator('[data-paddle="lurk"]').click();
        assert.deepEqual(await page.locator('#paddleChoices [data-paddle]').evaluateAll((buttons) =>
          buttons.map((button) => button.dataset.paddle)), ['classic', 'roger', 'lurk']);
        await page.locator('[data-settings-tab="profile"]').click();
        await page.locator('#profileAge').fill('24');
        assert.match(await page.locator('#profileFriendCode').inputValue(), /^PONG-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
        await page.locator('#profileDescription').fill('Juego en equipo');
        await page.locator('[data-settings-tab="color"]').click();
        await page.locator('#swatchesP1 [data-hex="#dc143c"]').click();
        await page.locator('[data-settings-player="2"]').click();
        await page.locator('[data-settings-tab="profile"]').click();
        await page.locator('#nameP1').fill('veteran');
        await page.locator('[data-settings-tab="color"]').click();
        assert.equal(await page.locator('#swatchesP1 [data-hex="#dc143c"]').isDisabled(), false);
        await page.locator('[data-settings-tab="arena"]').click();
        assert.equal(await page.locator('#arenaChoices [data-arena]').count(), 1);
        await page.locator('#arenaChoices [data-arena="neon"]').click();
        assert.equal(await page.locator('#arenaBorderChoices [data-arena-border]').count(), 1);
        assert.equal(await page.locator('#arenaBorderChoices input[type="color"]').count(), 0);
        await page.locator('#arenaBorderChoices [data-arena-border="#00f3ff"]').click();
        await page.locator('[data-settings-tab="ball"]').click();
        assert.equal(await page.locator('[data-ball-style]').count(), 1);
        assert.equal(await page.locator('#ballChoices [data-ball-style="simple"]').getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('#ballChoices input[type="color"]').count(), 0);
        await page.locator('#btnCloseSettings').click();
        await page.waitForFunction(() => document.getElementById('toastMsg').textContent === 'Configuración guardada');

        await page.evaluate(async () => {
          for (let attempt = 0; attempt < 50; attempt += 1) {
            const stored = await (await fetch('/api/datos')).json();
            if (stored.settings?.p1Name === 'VETERAN') return;
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
          const latest = await (await fetch('/api/datos')).json();
          throw new Error(`La configuración guardada no llegó al servidor: ${JSON.stringify(latest.settings)}`);
        });
        const stored = await page.evaluate(async () => (await fetch('/api/datos')).json());
        assert.equal(stored.settings.p1Name, 'VETERAN');
        assert.equal(stored.settings.p2Name, 'VETERAN 2');
        assert.equal(stored.settings.arenaTheme, 'neon');
        assert.equal(stored.settings.arenaBorderColor, '#00f3ff');
        assert.equal(stored.settings.ballStyle, 'simple');
        assert.equal(stored.statsDB.VETERAN.lurkSkin, true);
        assert.equal(stored.statsDB.VETERAN.rogerSkin, false);
        assert.equal(stored.statsDB.VETERAN.age, 24);
        assert.match(stored.statsDB.VETERAN.friendCode, /^PONG-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
        assert.match(stored.statsDB['VETERAN 2'].friendCode, /^PONG-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
        assert.notEqual(stored.statsDB.VETERAN.friendCode, stored.statsDB['VETERAN 2'].friendCode);
        assert.equal(stored.statsDB.VETERAN.description, 'Juego en equipo');
        assert.equal(stored.statsDB.VETERAN.goalSound, 'default');
        assert.equal(stored.statsDB.VETERAN.victorySound, 'default');
        assert.equal(stored.statsDB['VETERAN 2'].goalSound, 'default');
        assert.equal(stored.statsDB['VETERAN 2'].victorySound, 'default');

        assert.equal(await page.locator('#settingsOverlay').getAttribute('class').then((className) => className.includes('hidden')), true);
        await page.locator('#btnOpenSettings').click();
        await page.locator('[data-settings-tab="color"]').click();
        await page.locator('#swatchesP1 [data-hex="#39ff14"]').click();
        await page.locator('[data-settings-player="2"]').click();
        assert.equal(await page.locator('#swatchesP1 [data-hex="#39ff14"]').isDisabled(), false);
        await page.locator('#swatchesP1 [data-hex="#39ff14"]').click();
        await page.locator('#btnCloseSettings').click();
        await page.waitForFunction(() => {
          const settings = window.__testGameApi.getProfiles().settings;
          return settings.p1Color === '#39ff14' && settings.p2Color === '#39ff14';
        });
      }, { mockAudio: true });
    });

    await t.test('guardado antiguo no conserva una skin ni color de jefe sin desbloqueo', async () => {
      await withApp(browser, createGameData('ROOKIE', { invalidExclusiveSettings: true }), async (page) => {
        const settings = await page.evaluate(() => window.__testGameApi.getProfiles().settings);
        assert.equal(settings.difficulty, 'easy');
        assert.equal(settings.p1LurkSkin, false);
        assert.notEqual(settings.p1Color.toLowerCase(), '#dc143c');
        assert.equal(await page.locator('#btnDiffImpossible').isVisible(), false);
      });
    });

    await t.test('dificultad difícil usa la pala individual y la altura de IA esperadas', async () => {
      await withApp(browser, createGameData('VETERAN'), async (page) => {
        assert.equal(await page.locator('#btnDiffNormal').isDisabled(), false);
        assert.equal(await page.locator('#btnDiffHard').isDisabled(), false);
        await page.locator('[data-diff="hard"]').click();
        await page.locator('#btnStartGame').click();

        await waitForPaddle(page, { color: '#00f3ff', x: 34, width: 14, height: 96 });
        await waitForPaddle(page, { color: '#ff007f', x: 952, width: 14, height: 118 });
        assert.match(await page.locator('#modeBadge').innerText(), /DIFÍCIL/);
      });
    });

    await t.test('ROGER muestra sus reglas, escuadrón de ocho ROGY y cobra su entrada', async () => {
      const data = createGameData('VETERAN');
      data.statsDB.VETERAN.gold = 6;
      data.statsDB.VETERAN.rogerStatus = 'none';
      data.statsDB.VETERAN.rogerUnlocked = false;
      data.statsDB.VETERAN.lurkStatus = 'none';
      data.statsDB.VETERAN.lurkUnlocked = false;
      await withApp(browser, data, async (page) => {
        await page.locator('[data-diff="roger"]').click();
        assert.equal(await page.locator('#bossScoreRuleBox').isVisible(), true);
        assert.match(await page.locator('#bossScoreRuleText').innerText(), /1 punto a ROGER.*3 vidas/);
        await page.locator('#btnStartGame').click();
        await page.locator('#bossChallengeOverlay').waitFor({ state: 'visible' });
        assert.match(await page.locator('#bossChallengeCost').innerText(), /-6/);
        assert.match(await page.locator('#bossChallengeBalance').innerText(), /6/);
        assert.equal(await page.evaluate(() =>
          window.__testGameApi.getProfiles().statsDB.VETERAN.gold), 6);
        await page.locator('#btnConfirmBossChallenge').click();
        assert.equal(await page.evaluate(() =>
          window.__testGameApi.getProfiles().statsDB.VETERAN.gold), 0);
        await page.locator('#bossChallengeOverlay').waitFor({ state: 'hidden' });
        await waitForPaddle(page, { color: '#a855f7', x: 944, width: 24, height: 121 });
        assert.match(await page.locator('#footerHint').innerText(), /ocho compañeros ROGY/);
        await page.waitForFunction(() => {
          const paddles = window.__testPaddleRects || [];
          const rogyX = new Set(paddles
            .filter((paddle) => paddle.color === '#f9a8d4' && paddle.width === 14 && paddle.height === 81)
            .map((paddle) => Math.round(paddle.x * 100) / 100));
          return rogyX.size >= 8;
        });
        assert.equal(await page.evaluate(() =>
          (window.__testHudTexts || []).some((text) => text === '❤️❤️❤️')), true);
      });
    });

    await t.test('LURK se desbloquea tras ROGER y también cobra su entrada', async () => {
      const data = createGameData('VETERAN');
      data.statsDB.VETERAN.gold = 10;
      data.statsDB.VETERAN.lurkStatus = 'none';
      data.statsDB.VETERAN.lurkUnlocked = false;
      await withApp(browser, data, async (page) => {
        assert.equal(await page.locator('[data-diff="roger"]').isDisabled(), false);
        assert.equal(await page.locator('[data-diff="impossible"]').isDisabled(), false);
        await page.locator('[data-diff="roger"]').click();
        await page.locator('#btnStartGame').click();
        await page.locator('#bossChallengeOverlay').waitFor({ state: 'visible' });
        await page.locator('#btnConfirmBossChallenge').click();
        assert.match(await page.locator('#toastMsg').innerText(), /Ya has derrotado a ROGER/);
        await page.locator('#bossChallengeOverlay').waitFor({ state: 'visible' });
        await page.locator('#btnCancelBossChallenge').click();
        await page.locator('[data-diff="impossible"]').click();
        assert.equal(await page.locator('#bossScoreRuleBox').isVisible(), true);
        assert.match(await page.locator('#bossScoreRuleText').innerText(), /1 punto a LURK.*3 vidas/);
        await page.locator('#btnStartGame').click();
        await page.locator('#bossChallengeOverlay').waitFor({ state: 'visible' });
        assert.match(await page.locator('#bossChallengeCost').innerText(), /-10/);
        assert.match(await page.locator('#bossChallengeBalance').innerText(), /10/);
        assert.equal(await page.locator('#bossChallengeBossPreview').getAttribute('data-preview-boss'), 'lurk');
        await page.locator('#btnConfirmBossChallenge').click();
        assert.equal(await page.evaluate(() =>
          window.__testGameApi.getProfiles().statsDB.VETERAN.gold), 0);
        await page.locator('#bossChallengeOverlay').waitFor({ state: 'hidden' });
        await waitForPaddle(page, { color: '#dc143c', x: 948, width: 18, height: 208 });
        assert.match(await page.locator('#footerHint').innerText(), /disparos \+42%/);
        assert.equal(await page.evaluate(() =>
          (window.__testHudTexts || []).some((text) => text === '❤️❤️❤️')), true);
      });
    });

    await t.test('configuración personalizada 3v3 aplica jugadores únicos, IA y bosses', async () => {
      await withApp(browser, createGameData('VETERAN'), async (page) => {
        await page.locator('[data-mode="custom"]').click();
        assert.equal(await page.locator('#customModePreviewBox').evaluate((element) =>
          element.classList.contains('is-collapsed')), false);
        await page.locator('#btnOpenCustomMatch').click();
        await page.locator('[data-lcount="3"]').click();
        await page.locator('[data-rcount="3"]').click();

        const leftSlots = page.locator('#customLeftSlotsList .custom-slot-select');
        const rightSlots = page.locator('#customRightSlotsList .custom-slot-select');
        assert.equal(await leftSlots.count(), 3);
        assert.equal(await rightSlots.count(), 3);

        await leftSlots.nth(1).selectOption('roger');
        await leftSlots.nth(2).selectOption('p1');
        assert.equal(await leftSlots.nth(0).inputValue(), 'ai');
        await page.locator('#customLeftSlotsList .custom-slot-card')
          .nth(0).locator('[data-slot-diff="hard"]').click();
        assert.equal(await page.locator('#customLeftSlotsList .custom-slot-card')
          .nth(0).locator('[data-slot-diff="hard"]').evaluate((button) =>
            button.classList.contains('active')), true);

        await rightSlots.nth(0).selectOption('lurk');
        await rightSlots.nth(1).selectOption('roger');
        await rightSlots.nth(2).selectOption('p2');
        await page.locator('#btnCloseCustomMatch').click();
        assert.match(await page.locator('#customBannerTitle').innerText(), /3 vs 3/);
        assert.match(await page.locator('#customBannerDetails').innerText(), /ROGER/);
        assert.match(await page.locator('#customBannerDetails').innerText(), /LURK/);

        await page.locator('#btnStartGame').click();
        assert.equal(await page.locator('#modeBadge').innerText(), 'PERSONALIZADO 3v3');
        await waitForPaddle(page, { color: '#dc143c', x: 863, width: 18, height: 208 });
        await waitForPaddle(page, { color: '#a855f7', x: 72, width: 24, height: 121 });
        await waitForPaddle(page, { color: '#a855f7', x: 907, width: 24, height: 121 });
        await page.waitForFunction(() => {
          const paddles = window.__testPaddleRects || [];
          const rogyX = new Set(paddles
            .filter((paddle) => paddle.color === '#f9a8d4' && paddle.width === 14 && paddle.height === 81)
            .map((paddle) => Math.round(paddle.x * 100) / 100));
          return rogyX.size >= 16;
        });
      });
    });

    await t.test('espectador personalizable impide asignar jugadores y permite hasta 3v3 de IA', async () => {
      await withApp(browser, createGameData(), async (page) => {
        await page.locator('[data-mode="custom"]').click();
        await page.locator('#btnOpenCustomMatch').click();
        await page.locator('[data-lcount="3"]').click();
        await page.locator('[data-rcount="3"]').click();
        await page.locator('#btnToggleSpectator').click();

        assert.match(await page.locator('#btnToggleSpectator').innerText(), /ON/);
        for (const team of ['customLeftSlotsList', 'customRightSlotsList']) {
          const selects = page.locator(`#${team} .custom-slot-select`);
          assert.equal(await selects.count(), 3);
          for (let index = 0; index < 3; index += 1) {
            for (const playerType of ['p1', 'p2']) {
              assert.equal(await selects.nth(index).locator(`option[value="${playerType}"]`).isDisabled(), true);
            }
          }
        }
        await page.locator('#btnCloseCustomMatch').click();
        assert.match(await page.locator('#customBannerTitle').innerText(), /3 vs 3.*ESPECTADOR/);
        await page.waitForFunction(() => document.querySelectorAll('.player-profile-card').length === 0);
        assert.match(await page.locator('.profile-empty-state').innerText(), /Sin perfiles humanos activos/);
        await page.locator('#btnStartGame').click();

        const savedSettings = await page.evaluate(() => window.__testGameApi.getProfiles().settings);
        assert.equal(savedSettings.customMatch.spectator, true);
        assert.equal(savedSettings.customMatch.leftTeam.some((slot) => slot.type === 'p1' || slot.type === 'p2'), false);
        assert.equal(savedSettings.customMatch.rightTeam.some((slot) => slot.type === 'p1' || slot.type === 'p2'), false);
        assert.equal(await page.locator('#btnPause').isDisabled(), false);
      });
    });

    await t.test('estadísticas muestran perfiles y submodos individuales; menú debug desbloquea opciones', async () => {
      await withApp(browser, createGameData(), async (page) => {
        await page.locator('#btnOpenStats').click();
        await page.locator('#statsOverlay').waitFor({ state: 'visible' });
        assert.match(await page.locator('#statsMasterDetailContainer').innerText(), /ROOKIE/);
        assert.equal(await page.locator('[data-stats-sub="roger"]').count(), 1);
        await page.locator('[data-stats-sub="roger"]').click();
        assert.equal(await page.locator('[data-stats-sub="roger"]').evaluate((button) =>
          button.classList.contains('active')), true);
        await page.locator('#btnCloseStats').click();
        await page.locator('#statsOverlay').waitFor({ state: 'hidden' });

        await page.keyboard.press('Shift+M');
        assert.equal(await page.locator('#menuDebugBox').isVisible(), true);
        await page.locator('#btnMenuDebugUnlockDiffs').click();
        assert.equal(await page.locator('#btnDiffNormal').isDisabled(), false);
        assert.equal(await page.locator('#btnDiffHard').isDisabled(), false);
        await page.locator('[data-dbg-roger-star="legit"]').click();
        assert.equal(await page.locator('#btnDiffImpossible').isVisible(), true);
      });
    });

    await t.test('volumen y silencio se mantienen dentro de 0-150 por ciento', async () => {
      await withApp(browser, createGameData(), async (page) => {
        await page.locator('#btnAudio').click();
        assert.equal(await page.evaluate(() => window.__testGameApi.getProfiles().settings.muted), false);
        await page.locator('#volSlider').evaluate((slider) => {
          slider.value = '0';
          slider.dispatchEvent(new Event('input', { bubbles: true }));
        });
        assert.equal(await page.evaluate(() => window.__testGameApi.getProfiles().settings.volume), 0);
        await page.locator('#volSlider').evaluate((slider) => {
          slider.value = '150';
          slider.dispatchEvent(new Event('input', { bubbles: true }));
        });
        assert.equal(await page.evaluate(() => window.__testGameApi.getProfiles().settings.volume), 150);
        assert.equal(await page.locator('#volPctLabel').innerText(), '150%');
      });
    });

    await t.test('multijugador separa anfitrión y unión y muestra los ajustes adecuados del modo', async () => {
      await withApp(browser, createGameData(), async (page) => {
        assert.equal(await page.locator('#btnMultiplayerLobby').innerText(), 'Multijugador');
        await page.locator('#btnMultiplayerLobby').click();
        await page.locator('#multiplayerHomeScreen').waitFor({ state: 'visible' });
        assert.equal(await page.locator('#multiplayerTitle').innerText(), 'MULTIJUGADOR');
        await page.locator('#multiplayerShowHost').click();
        assert.equal(await page.locator('#multiplayerHostScreen').isVisible(), true);
        assert.equal(await page.locator('#multiplayerDifficultyField').isVisible(), false);

        await page.locator('#multiplayerMode').selectOption('coop');
        assert.equal(await page.locator('#multiplayerDifficultyField').isVisible(), true);
        await page.locator('#multiplayerMode').selectOption('custom');
        assert.equal(await page.locator('#multiplayerDifficultyField').isVisible(), false);
        assert.equal(await page.locator('#multiplayerCustomSettings').isVisible(), true);
        await page.locator('#multiplayerCustomSettings').click();
        await page.locator('#multiplayerOverlay').waitFor({ state: 'hidden' });
        await page.locator('#customMatchOverlay').waitFor({ state: 'visible' });
        await page.locator('#btnCloseCustomMatch').click();
        await page.locator('#customMatchOverlay').waitFor({ state: 'hidden' });
        assert.equal(await page.locator('#multiplayerHostScreen').isVisible(), true);

        await page.locator('#multiplayerHostBack').click();
        await page.locator('#multiplayerShowJoin').click();
        assert.equal(await page.locator('#multiplayerJoinScreen').isVisible(), true);
        assert.equal(await page.locator('#multiplayerHostScreen').isVisible(), false);
      });
    });

    await t.test('dos clientes crean, inician y abandonan una partida multijugador en vivo', async () => {
      const multiplayerData = createGameData();
      multiplayerData.settings.p1Color = '#123456';
      multiplayerData.settings.p1LurkSkin = true;
      multiplayerData.statsDB.ROOKIE.color = '#123456';
      multiplayerData.statsDB.ROOKIE.lurkUnlocked = true;
      multiplayerData.statsDB.ROOKIE.lurkSkin = true;
      multiplayerData.statsDB.VETERAN.color = '#ff6a00';
      multiplayerData.statsDB.VETERAN.rogerSkin = true;
      await withApp(browser, multiplayerData, async (hostPage, server) => {
        const joinPage = await hostPage.context().newPage();
        const joinPageErrors = [];
        joinPage.on('pageerror', (error) => joinPageErrors.push(error.message));

        try {
          await joinPage.goto(server.baseUrl, { waitUntil: 'domcontentloaded' });
          await authenticatePage(joinPage, 'e2e_join');
          await joinPage.waitForFunction(() =>
            window.__testNetworkApi?.socket.connected &&
            window.__testGameApi?.getProfiles().settings.p1Name === 'ROOKIE'
          );

          await hostPage.locator('#btnMultiplayerLobby').click();
          await hostPage.locator('#multiplayerShowHost').click();
          await hostPage.locator('#multiplayerCreateRoom').click();
          await hostPage.locator('#multiplayerRoomPanel').waitFor({ state: 'visible' });
          const roomCode = await hostPage.locator('#multiplayerRoomCodeDisplay').innerText();
          assert.equal(await hostPage.locator('#multiplayerCopyRoomCode').isVisible(), true);
          await hostPage.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: server.baseUrl });
          await hostPage.locator('#multiplayerCopyRoomCode').click();
          await hostPage.locator('#multiplayerCopyRoomCode').waitFor({ state: 'visible' });
          await hostPage.waitForFunction(() =>
            document.querySelector('#multiplayerCopyRoomCode').textContent.includes('COPIADO')
          );
          assert.equal(await hostPage.evaluate(() => navigator.clipboard.readText()), roomCode);

          await joinPage.locator('#btnMultiplayerLobby').click();
          await joinPage.locator('#multiplayerShowJoin').click();
          await joinPage.locator('#multiplayerRoomCode').fill('INVALID');
          await joinPage.locator('#multiplayerJoinRoom').click();
          await joinPage.waitForFunction(() =>
            document.querySelector('#multiplayerError').textContent.includes('no existe')
          );

          await joinPage.locator('#multiplayerJoinProfile').selectOption('VETERAN');
          await joinPage.locator('#multiplayerRoomCode').fill(roomCode);
          await joinPage.locator('#multiplayerJoinRoom').click();
          await joinPage.locator('#multiplayerRoomPanel').waitFor({ state: 'visible' });
          assert.equal(await joinPage.locator('#multiplayerCopyRoomCode').isVisible(), false);

          await hostPage.evaluate(() => {
            window.__testNetworkSnapshots = [];
            window.__testRoomClosed = '';
            window.__testNetworkApi.socket.on('game-state', (snapshot) => {
              window.__testNetworkSnapshots.push(snapshot);
            });
            window.__testNetworkApi.socket.on('room-closed', ({ message }) => {
              window.__testRoomClosed = message;
            });
          });

          await hostPage.locator('#multiplayerReady').click();
          await joinPage.locator('#multiplayerReady').click();
          await Promise.all([
            hostPage.waitForFunction(() => window.__testGameApi.isNetworkControlled()),
            joinPage.waitForFunction(() => window.__testGameApi.isNetworkControlled())
          ]);
          await hostPage.waitForFunction(() => window.__testNetworkSnapshots.length > 0);

          const startingPaddles = await hostPage.evaluate(() => window.__testNetworkSnapshots.at(-1).paddles);
          assert.equal(startingPaddles[0].color, '#123456');
          assert.equal(startingPaddles[0].hasLurkSkin, true);
          assert.equal(startingPaddles[1].color, '#ff6a00');
          assert.equal(startingPaddles[1].hasRogerSkin, true);

          await hostPage.keyboard.press('Shift+D');
          await hostPage.locator('#debugPanel').waitFor({ state: 'visible' });
          await joinPage.keyboard.press('Shift+D');
          assert.equal(await joinPage.locator('#debugPanel').isVisible(), false);
          await hostPage.keyboard.press('=');
          await hostPage.waitForFunction((initialHeight) =>
            window.__testNetworkSnapshots.at(-1).paddles[0].height === initialHeight + 15,
          startingPaddles[0].height);

          const initialY = await hostPage.evaluate(() => window.__testNetworkSnapshots.at(-1).paddles[0].y);
          await hostPage.keyboard.down('ArrowUp');
          try {
            await hostPage.waitForFunction((y) =>
              window.__testNetworkSnapshots.some((snapshot) => snapshot.paddles[0].y < y - 3),
            initialY, { timeout: 5000 });
          } finally {
            await hostPage.keyboard.up('ArrowUp');
          }

          await joinPage.evaluate(() => window.__testNetworkApi.socket.disconnect());
          await hostPage.waitForFunction(() =>
            !window.__testGameApi.isNetworkControlled() &&
            window.__testRoomClosed.includes('conexión')
          );

          await hostPage.locator('#btnMultiplayerLobby').click();
          await hostPage.locator('#multiplayerShowHost').click();
          await hostPage.locator('#multiplayerCreateRoom').click();
          await hostPage.locator('#multiplayerRoomPanel').waitFor({ state: 'visible' });
          assert.notEqual(await hostPage.locator('#multiplayerRoomCodeDisplay').innerText(), roomCode);
          assert.deepEqual(joinPageErrors, []);
        } finally {
          await joinPage.close();
        }
      });
    });
  } finally {
    await browser.close();
  }
});
