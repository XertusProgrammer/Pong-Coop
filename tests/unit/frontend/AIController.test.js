import test from 'node:test';
import assert from 'node:assert/strict';
import { predictBallYAtX } from '../../../shared/game/physics.js';
import { updateAIPaddles, updateRogyPaddles } from '../../../frontend/js/game/aiController.js';

test('ball prediction accounts for wall bounces before reaching the target', () => {
  const ball = { x: 100, y: 500, vx: 200, vy: 100, radius: 10 };

  assert.equal(predictBallYAtX(ball, 1000, 1), 150);
  assert.equal(predictBallYAtX(ball, 50, 1), 280);
});

test('AI paddles move toward their target and stay inside the court', () => {
  const paddle = {
    id: 'ai-1',
    control: 'ai',
    team: 'right',
    aiDiff: 'normal',
    aiTimer: 10,
    aiTargetY: 300,
    x: 950,
    y: 100,
    width: 14,
    height: 100,
    teamSize: 1,
    slotIndex: 0
  };

  updateAIPaddles([paddle], { x: 400, y: 200, vx: 1 }, 0.1);
  assert.equal(paddle.y, 156);

  paddle.aiTargetY = 1000;
  for (let tick = 0; tick < 10; tick++) {
    updateAIPaddles([paddle], { x: 400, y: 200, vx: 1 }, 0.1);
  }
  assert.equal(paddle.y, 452);
});

test('Rogy companions move within their configured lane', () => {
  const rogy = {
    isRogy: true,
    y: 100,
    height: 40,
    rogyVy: 10,
    rogyMinY: 80,
    rogyMaxY: 200,
    rogyMinSpeed: 20,
    rogyMaxSpeed: 40
  };
  const ordinaryPaddle = { isRogy: false, y: 20 };

  updateRogyPaddles([rogy, ordinaryPaddle], 0.5);

  assert.equal(rogy.y, 105);
  assert.equal(ordinaryPaddle.y, 20);
});
