import test from 'node:test';
import assert from 'node:assert/strict';
import { clampPaddleY, getPaddleBounce, getRallyBallSpeed } from '../../../shared/game/physics.js';
import { LOGICAL_HEIGHT, HUMAN_PADDLE_SIZES } from '../../../shared/game/constants.js';

const COURT_HEIGHT = LOGICAL_HEIGHT;
const PADDLE_HEIGHT = HUMAN_PADDLE_SIZES.normal;

test('paddle and rally physics keep their invariants across a bounded input matrix', () => {
  for (const y of [-10000, -1, 0, 1, COURT_HEIGHT / 2, COURT_HEIGHT - 1, COURT_HEIGHT + 1, 10000]) {
    for (const height of [PADDLE_HEIGHT, PADDLE_HEIGHT / 2, PADDLE_HEIGHT * 2]) {
      const clamped = clampPaddleY(y, height);
      assert.ok(clamped >= 8);
      assert.ok(clamped + height <= COURT_HEIGHT - 8);
    }
  }

  for (const rally of [0, 1, 5, 100]) {
    const speed = getRallyBallSpeed(rally, 108);
    assert.ok(Number.isFinite(speed));
    assert.ok(speed >= 430);
  }
});

test('paddle bounce remains side-directed and finite for extreme contacts', () => {
  for (const relativeHit of [-1, -0.5, 0, 0.5, 1]) {
    for (const team of ['left', 'right']) {
      const paddle = { y: 200, height: 100, team };
      const ball = { y: 250 + relativeHit * 50, speed: 430 };
      const bounce = getPaddleBounce(ball, paddle);
      assert.ok(Number.isFinite(bounce.vx));
      assert.ok(Number.isFinite(bounce.vy));
      assert.equal(team === 'left' ? bounce.vx > 0 : bounce.vx < 0, true);
    }
  }
});
