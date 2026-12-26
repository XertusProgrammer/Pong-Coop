import test from 'node:test';
import assert from 'node:assert/strict';
import { COOP_PASS_SPEED_MULTIPLIER, HUMAN_PADDLE_SPEED } from '../../shared/game/constants.js';
import { getRallyBallSpeed } from '../../shared/game/physics.js';
import { createEmptyStatsBucket } from '../../shared/game/matchStats.js';
import { createLocalSimulation } from '../../frontend/js/game/localSimulation.js';
import { createGameDataPersistence } from '../../frontend/js/gameDataPersistence.js';
import { updateOnlineMatchStats } from '../../backend/matchResults.js';

test('game behavior contract preserves local movement, collision, serving, stats and persistence', async (t) => {
  await t.test('local controls and paddle collision retain their expected speeds and outcomes', () => {
    const paddle = {
      control: 'p1', team: 'left', x: 34, y: 200, width: 14, height: 100,
      vy: 0, hitGlow: 0, isLurk: false, color: '#00f3ff'
    };
    const paddles = [paddle];
    const keysPressed = { KeyS: true };
    const pointerControl = { leftActive: false, leftTargetY: 280, rightActive: false };
    const matchConfig = {
      mode: '2p', difficulty: 'normal', serveDelayTimer: 0, rallyHits: 0, maxRally: 0,
      maxSpeedMult: 1, leftScore: 0, rightScore: 0, winScoreLeft: 5, winScoreRight: 5,
      lastHitterControl: null, isBossMatch: false
    };
    const ball = {
      x: 56, y: 250, radius: 9, speed: 430, vx: -430, vy: 0,
      lurkBoosted: false, trail: []
    };
    const resetCalls = [];
    const simulation = createLocalSimulation({
      getActivePaddles: () => paddles,
      getKeysPressed: () => keysPressed,
      getPointerControl: () => pointerControl,
      getMatchConfig: () => matchConfig,
      getBall: () => ball,
      getSettings: () => ({ p1Name: 'JUGADOR 1', p1Color: '#00f3ff' }),
      countHumanPlayersInMatch: () => 1,
      getSpeedFactorForMatch: () => 108,
      getProfileSoundForControl: () => 'default',
      playWallSound() {},
      playPaddleSound() {},
      playScoreSound() {},
      spawnParticles() {},
      triggerShake() {},
      finishMatch() {},
      resetBall: (...args) => resetCalls.push(args)
    });

    simulation.updateHumanPaddles(0.1);
    assert.equal(paddle.y, 200 + HUMAN_PADDLE_SPEED * 0.1);

    ball.y = paddle.y + paddle.height / 2;
    simulation.updateBallAndCollisions(1 / 60);
    assert.equal(matchConfig.rallyHits, 1);
    assert.equal(matchConfig.maxRally, 1);
    assert.equal(ball.speed, getRallyBallSpeed(1, 108));
    assert.ok(ball.vx > 0);
    assert.equal(matchConfig.lastHitterControl, 'p1');

    ball.x = -20;
    ball.vx = 0;
    simulation.updateBallAndCollisions(0);
    assert.equal(matchConfig.rightScore, 1);
    assert.deepEqual(resetCalls, [[true, true]]);
    assert.equal(matchConfig.lastPointMessage, 'PUNTO PARA EQUIPO DERECHO');
  });

  await t.test('2v1 coop back-to-front pass boosts the front receive', () => {
    const paddles = [
      { id: 'left_p1', control: 'p1', team: 'left', x: 279, y: 230, width: 14, height: 100, vy: 0, hitGlow: 0, isLurk: false, color: '#00f3ff' },
      { id: 'left_p2', control: 'p2', team: 'left', x: 24, y: 230, width: 14, height: 100, vy: 0, hitGlow: 0, isLurk: false, color: '#ff6a00' }
    ];
    const matchConfig = {
      mode: '2p_coop', difficulty: 'normal', serveDelayTimer: 0, rallyHits: 0, maxRally: 0,
      maxSpeedMult: 1, leftScore: 0, rightScore: 0, winScoreLeft: 5, winScoreRight: 5,
      lastHitterControl: null, isBossMatch: false, coopPassPending: false
    };
    const ball = {
      x: 40, y: 280, radius: 9, speed: 430, vx: -430, vy: 0,
      lurkBoosted: false, trail: []
    };
    const simulation = createLocalSimulation({
      getActivePaddles: () => paddles,
      getKeysPressed: () => ({}),
      getPointerControl: () => ({ leftActive: false, leftTargetY: 280, rightActive: false }),
      getMatchConfig: () => matchConfig,
      getBall: () => ball,
      getSettings: () => ({ p1Name: 'JUGADOR 1', p1Color: '#00f3ff' }),
      countHumanPlayersInMatch: () => 2,
      getSpeedFactorForMatch: () => 108,
      getProfileSoundForControl: () => 'default',
      playWallSound() {}, playPaddleSound() {}, playScoreSound() {}, spawnParticles() {},
      triggerShake() {}, finishMatch() {}, resetBall() {}
    });

    simulation.updateBallAndCollisions(1 / 60);
    assert.equal(matchConfig.coopPassPending, true);
    assert.ok(ball.vx > 0);

    ball.x = 270;
    ball.vx = ball.speed;
    ball.vy = 120;
    simulation.updateBallAndCollisions(1 / 60);
    assert.equal(matchConfig.coopPassPending, false);
    assert.equal(ball.speed, getRallyBallSpeed(2, 108) * COOP_PASS_SPEED_MULTIPLIER);
    assert.ok(ball.vx > 0);
    assert.ok(ball.vy > 0);
    assert.ok(Math.abs(ball.vy / ball.vx - 120 / getRallyBallSpeed(1, 108)) < 0.001);
  });

  await t.test('online cooperative wins retain per-player counters and unlock progression', () => {
    const data = {
      statsDB: {
        ALFA: { name: 'ALFA', unlockedNormal: false, modes: {} },
        BETA: { name: 'BETA', unlockedNormal: false, modes: {} }
      }
    };
    const room = {
      mode: 'coop',
      difficulty: 'easy',
      players: [{ profile: { name: 'ALFA' } }, { profile: { name: 'BETA' } }]
    };

    updateOnlineMatchStats(data, room, {
      winner: 'left', leftScore: 5, rightScore: 2, maxRally: 9
    });

    const expected = {
      played: 1, wins: 1, losses: 0, goalsFor: 5, goalsAgainst: 2, bestRally: 9
    };
    assert.deepEqual(data.statsDB.ALFA.modes['2p_coop'], expected);
    assert.deepEqual(data.statsDB.BETA.modes['2p_coop'], expected);
    assert.equal(data.statsDB.ALFA.unlockedNormal, true);
    assert.equal(data.statsDB.BETA.unlockedNormal, true);
    assert.equal(data.statsDB.ALFA.gold, 1);
    assert.equal(data.statsDB.BETA.gold, 1);
    assert.deepEqual(createEmptyStatsBucket(), {
      played: 0, wins: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, bestRally: 0
    });
  });

  await t.test('online coop difficulty rewards apply to both players and debug games grant nothing', () => {
    for (const [difficulty, reward] of [['normal', 5], ['hard', 20]]) {
      const data = {
        statsDB: {
          ALFA: { name: 'ALFA', gold: 0, modes: {} },
          BETA: { name: 'BETA', gold: 0, modes: {} }
        }
      };
      const room = {
        mode: 'coop',
        difficulty,
        players: [{ profile: { name: 'ALFA' } }, { profile: { name: 'BETA' } }]
      };
      updateOnlineMatchStats(data, room, {
        winner: 'left', leftScore: 5, rightScore: 2, maxRally: 9
      });
      assert.equal(data.statsDB.ALFA.gold, reward);
      assert.equal(data.statsDB.BETA.gold, reward);
    }

    const debugData = { statsDB: { ALFA: { name: 'ALFA', gold: 0, modes: {} } } };
    updateOnlineMatchStats(debugData, {
      mode: 'coop',
      difficulty: 'hard',
      debugUsed: true,
      players: [{ profile: { name: 'ALFA' } }]
    }, { winner: 'left', leftScore: 5, rightScore: 2, maxRally: 9 });
    assert.deepEqual(debugData.statsDB.ALFA, { name: 'ALFA', gold: 0, modes: {} });

    const freeModesData = {
      statsDB: {
        ALFA: { name: 'ALFA', gold: 0, modes: {} },
        BETA: { name: 'BETA', gold: 0, modes: {} }
      }
    };
    updateOnlineMatchStats(freeModesData, {
      mode: '1v1',
      players: [{ profile: { name: 'ALFA' } }, { profile: { name: 'BETA' } }]
    }, { winner: 'left', leftScore: 5, rightScore: 2, maxRally: 9 });
    updateOnlineMatchStats(freeModesData, {
      mode: 'custom',
      customMatch: {
        spectator: false,
        leftTeam: [{ type: 'p1' }],
        rightTeam: [{ type: 'p2' }]
      },
      players: [{ profile: { name: 'ALFA' } }, { profile: { name: 'BETA' } }]
    }, { winner: 'left', leftScore: 5, rightScore: 2, maxRally: 9 });
    assert.equal(freeModesData.statsDB.ALFA.gold, 0);
    assert.equal(freeModesData.statsDB.BETA.gold, 0);
  });

  await t.test('settings and profiles still round-trip through local storage and server sync', async () => {
    const localValues = new Map([
      ['settings', JSON.stringify({ volume: 70 })],
      ['stats', JSON.stringify({ ALFA: { name: 'ALFA' } })]
    ]);
    const state = { settings: { volume: 100 }, statsDB: {} };
    const syncs = [];
    const persistence = createGameDataPersistence({
      storage: {
        getItem: (key) => localValues.get(key) || null,
        setItem: (key, value) => localValues.set(key, value)
      },
      settingsKey: 'settings',
      statsKey: 'stats',
      loadServerData: async () => ({ available: true, data: {} }),
      saveServerData: async (data) => { syncs.push(data); return { ok: true }; },
      getSettings: () => state.settings,
      getStatsDB: () => state.statsDB,
      setStatsDB: (statsDB) => { state.statsDB = statsDB; },
      applyLoadedSettings: (settings) => { state.settings = { ...state.settings, ...settings }; },
      ensureUniqueFriendCodes: () => false
    });

    persistence.loadSettings();
    persistence.loadStatsDB();
    assert.equal(state.settings.volume, 70);
    assert.deepEqual(state.statsDB, { ALFA: { name: 'ALFA' } });

    await persistence.loadFromServer();
    persistence.saveSettings();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(persistence.isServerSyncAvailable(), true);
    assert.deepEqual(syncs, [{ settings: state.settings, statsDB: state.statsDB }]);
  });
});
