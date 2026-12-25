import test from 'node:test';
import assert from 'node:assert/strict';
import { getProfileChoices } from '../../../frontend/js/state.js';
import { clampPaddleY, getPaddleBounce } from '../../../shared/game/physics.js';
import { normalizeRemoteSnapshot } from '../../../frontend/js/game/renderer.js';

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
