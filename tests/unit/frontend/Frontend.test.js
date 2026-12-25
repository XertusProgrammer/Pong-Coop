import test from 'node:test';
import assert from 'node:assert/strict';
import { getProfileChoices } from '../../../frontend/js/state.js';
import { createBallReset, createInitialMatchConfig } from '../../../frontend/js/game/localMatch.js';
import { clampPaddleY, getPaddleBounce } from '../../../shared/game/physics.js';
import { normalizeRemoteSnapshot } from '../../../frontend/js/game/renderer.js';
import { spawnParticles, triggerShake, updateEffects } from '../../../frontend/js/game/effects.js';
import { createNetworkMatch } from '../../../frontend/js/game/networkMatch.js';
import { BALL_BASE_SPEED, LOGICAL_HEIGHT, LOGICAL_WIDTH, SERVE_DELAY_SECONDS } from '../../../shared/game/constants.js';

test('network match applies snapshots and begins match state', () => {
  const networkState = { controlled: false, players: [], slot: 0, visuals: null };
  const runtime = {
    ball: {},
    matchConfig: {},
    activePaddles: [],
    gameState: 'menu'
  };
  const dom = {
    arenaContainer: { style: { setProperty() {} } },
    menuOverlay: { classList: { add() {} } },
    pauseOverlay: { classList: { add() {} } },
    victoryOverlay: { classList: { add() {}, remove() {} } },
    settingsOverlay: { classList: { add() {} } },
    statsOverlay: { classList: { add() {} } },
    customMatchOverlay: { classList: { add() {} } },
    btnPause: { disabled: false },
    modeBadge: { textContent: '' },
    footerHint: { textContent: '' }
  };
  const soundLookups = [];
  const networkMatch = createNetworkMatch({
    networkState,
    runtime,
    dom,
    effectsState: { particles: [], shakeTime: 0, shakeIntensity: 0 },
    audio: { playWallSound() {}, playPaddleSound() {}, playScoreSound() {}, playVictoryFanfare() {} },
    getProfileSoundPreference(profileName, preference) {
      soundLookups.push({ profileName, preference });
      return 'default';
    }
  });

  networkMatch.beginMatch({ mode: '1v1', players: [{ name: 'P1' }, { name: 'P2' }], slot: 0 });
  assert.equal(networkState.controlled, true);
  assert.equal(runtime.gameState, 'playing');

  networkMatch.applySnapshot({
    paddles: [],
    ball: { x: 100, y: 200, trail: [] },
    mode: '1v1',
    difficulty: 'easy',
    leftScore: 1,
    rightScore: 0,
    rallyHits: 2,
    maxRally: 3,
    maxSpeedMult: 1.1,
    serveDelayTimer: 0
  });
  assert.equal(runtime.ball.x, 100);
  assert.equal(runtime.matchConfig.leftScore, 1);

  networkMatch.handleEvents([{ type: 'score-left' }]);
  assert.deepEqual(soundLookups, [{ profileName: 'P1', preference: 'goalSound' }]);
});

test('initial local match configuration is derived from settings without mutation', () => {
  const settings = {
    mode: '1p',
    difficulty: 'roger',
    customMatch: { spectator: false }
  };
  const config = createInitialMatchConfig(settings, 1234);

  assert.deepEqual(config, {
    mode: '1p',
    difficulty: 'roger',
    winScoreLeft: 1,
    winScoreRight: 3,
    isBossMatch: true,
    isSpectator: false,
    leftScore: 0,
    rightScore: 0,
    rallyHits: 0,
    maxRally: 0,
    maxSpeedMult: 1.0,
    serveDelayTimer: 0,
    lastPointMessage: '',
    lastPointColor: '#00f3ff',
    startTimeMs: 1234
  });
  assert.deepEqual(settings, { mode: '1p', difficulty: 'roger', customMatch: { spectator: false } });
});

test('effects create, trigger and update the visual effect state', () => {
  const particles = [];
  spawnParticles(particles, 100, 50, '#00f3ff', 2, () => 0.5);

  assert.equal(particles.length, 2);
  assert.equal(particles[0].x, 100);
  assert.equal(particles[0].y, 50);
  assert.equal(particles[0].color, '#00f3ff');
  assert.ok(particles[0].vx < 0);
  assert.ok(particles[0].vy < 0.000001);

  const state = { shakeTime: 0.1, shakeIntensity: 3, particles };
  triggerShake(state, 8, 0.22);
  assert.equal(state.shakeIntensity, 8);
  assert.equal(state.shakeTime, 0.22);

  updateEffects(state, 0.1);
  assert.equal(state.shakeTime, 0.12);
  assert.ok(particles.every((particle) => particle.life < 0.445));
});

test('ball reset returns the expected serve state', () => {
  const reset = createBallReset(true, true, 0.5);

  assert.deepEqual(reset.ball, {
    x: LOGICAL_WIDTH / 2,
    y: LOGICAL_HEIGHT / 2,
    speed: BALL_BASE_SPEED,
    lurkBoosted: false,
    trail: [],
    vx: BALL_BASE_SPEED,
    vy: 0
  });
  assert.deepEqual(reset.matchConfig, {
    rallyHits: 0,
    lastHitterControl: null,
    coopPassPending: false,
    serveDelayTimer: SERVE_DELAY_SECONDS
  });
});

test('profile choices preserve equipped skins and expose unlock state as booleans', () => {
  const choices = getProfileChoices({
    XERTUS: {
      name: 'XERTUS',
      color: '#00f3ff',
      lurkSkin: true,
      lurkUnlocked: true,
      rogerSkin: true,
      rogerUnlocked: false
    }
  });

  assert.deepEqual(choices, [{
    name: 'XERTUS',
    color: '#00f3ff',
    lurkSkin: true,
    rogerSkin: true,
    lurkUnlocked: true,
    rogerUnlocked: false
  }]);
  assert.deepEqual(getProfileChoices(null), []);
});

test('remote snapshots normalize optional paddle effects without mutating source state', () => {
  const source = {
    paddles: [{ id: 'left', hasLurkSkin: 1, hitGlow: 0, aiLapse: false }],
    ball: { trail: [{ x: 1, y: 2 }] }
  };

  const normalized = normalizeRemoteSnapshot(source);

  assert.deepEqual(normalized.paddles[0], {
    id: 'left',
    hasLurkSkin: true,
    hitGlow: 0,
    aiLapse: false,
    hasRogerSkin: false,
    isLurk: false,
    isRoger: false,
    isRogy: false
  });
  assert.notEqual(normalized.ball.trail, source.ball.trail);
  assert.deepEqual(source.paddles[0], { id: 'left', hasLurkSkin: 1, hitGlow: 0, aiLapse: false });
});

test('paddle clamp respects both court edges and bounce direction follows paddle side', () => {
  assert.equal(clampPaddleY(-20, 118), 8);
  assert.equal(clampPaddleY(1000, 118), 434);

  const ball = { y: 250, speed: 430 };
  const leftBounce = getPaddleBounce(ball, { y: 200, height: 100, team: 'left' });
  const rightBounce = getPaddleBounce(ball, { y: 200, height: 100, team: 'right' });

  assert.ok(leftBounce.vx > 0);
  assert.ok(rightBounce.vx < 0);
  assert.equal(leftBounce.vy, rightBounce.vy);
});
