import test from 'node:test';
import assert from 'node:assert/strict';
import GameEngine from '../../../backend/GameEngine.js';
import { clampPaddleY, getPaddleBounce, getRallyBallSpeed } from '../../../shared/game/physics.js';
import { COOP_PASS_SPEED_MULTIPLIER, HUMAN_PADDLE_SPEED } from '../../../shared/game/constants.js';

const players = [
  { name: 'XERTUS', color: '#00f3ff', lurkSkin: true },
  { name: 'MONST', color: '#ff6a00', rogerSkin: true }
];

test('builds the original 1v1 court and applies skin and profile values', () => {
  const game = new GameEngine({ mode: '1v1', difficulty: 'easy', players, onFinish() {} });
  assert.equal(game.paddles[0].x, 34);
  assert.equal(game.paddles[1].x, 952);
  assert.equal(game.paddles[0].height, 118);
  assert.equal(game.paddles[0].hasLurkSkin, true);
  assert.equal(game.paddles[1].hasRogerSkin, true);
  assert.equal(game.ball.x, 500);
  assert.equal(game.ball.y, 280);
});

test('coop paddles retain the difficulty height and server-applied movement', () => {
  const game = new GameEngine({ mode: 'coop', difficulty: 'hard', players, onFinish() {} });
  assert.deepEqual(game.paddles.slice(0, 2).map((paddle) => paddle.height), [96, 96]);
  game.setInput(0, { direction: -1, y: null });
  const initialY = game.paddles[0].y;
  game.tick(1 / 60);
  assert.ok(game.paddles[0].y < initialY);
  assert.equal(game.paddles[2].height, 128);
});

test('coop back-to-front pass boosts the front receive', () => {
  const game = new GameEngine({ mode: 'coop', difficulty: 'normal', players, onFinish() {} });
  const back = game.paddles.find((paddle) => paddle.id === 'back');
  const front = game.paddles.find((paddle) => paddle.id === 'front');
  game.serveDelayTimer = 0;

  game.ball.x = 40;
  game.ball.y = back.y + back.height / 2;
  game.ball.speed = 430;
  game.ball.vx = -430;
  game.ball.vy = 0;
  game.tick(1 / 60);
  assert.equal(game.coopPassPending, true);
  assert.ok(game.ball.vx > 0);

  game.ball.x = 270;
  game.ball.y = front.y + front.height / 2;
  game.ball.vx = game.ball.speed;
  game.ball.vy = 120;
  game.tick(1 / 60);
  assert.equal(game.coopPassPending, false);
  assert.equal(game.ball.speed, getRallyBallSpeed(2, 108) * COOP_PASS_SPEED_MULTIPLIER);
  assert.ok(game.ball.vx > 0);
  assert.ok(game.ball.vy > 0);
  assert.ok(Math.abs(game.ball.vy / game.ball.vx - 120 / getRallyBallSpeed(1, 108)) < 0.001);
});

test('human paddle moves at a controlled speed and stops immediately without input', () => {
  const game = new GameEngine({ mode: '1v1', difficulty: 'normal', players, onFinish() {} });
  game.serveDelayTimer = 0;
  const paddle = game.paddles[0];
  const initialY = paddle.y;

  game.setInput(0, { direction: 1, y: null });
  game.tick(0.1);
  assert.equal(paddle.y, initialY + HUMAN_PADDLE_SPEED * 0.1);
  assert.equal(paddle.vy, HUMAN_PADDLE_SPEED);

  game.setInput(0, { direction: 0, y: null });
  game.tick(0.1);
  assert.equal(paddle.y, initialY + HUMAN_PADDLE_SPEED * 0.1);
  assert.equal(paddle.vy, 0);

  game.setInput(0, { direction: -1, y: null });
  game.tick(0.1);
  assert.equal(paddle.y, initialY);
  assert.equal(paddle.vy, -HUMAN_PADDLE_SPEED);
});

test('custom online paddles use the configured teams and route each network input to its player', () => {
  const game = new GameEngine({
    mode: 'custom',
    difficulty: 'easy',
    players,
    customMatch: {
      spectator: false,
      leftTeam: [{ type: 'p1', diff: 'easy' }, { type: 'lurk', diff: 'easy' }],
      rightTeam: [{ type: 'p2', diff: 'easy' }, { type: 'roger', diff: 'easy' }]
    },
    onFinish() {}
  });

  assert.equal(game.paddles.find((paddle) => paddle.networkPlayerIndex === 0).team, 'left');
  assert.equal(game.paddles.find((paddle) => paddle.networkPlayerIndex === 1).team, 'right');
  assert.equal(game.paddles.filter((paddle) => paddle.isRogy).length, 8);
  assert.equal(game.paddles.find((paddle) => paddle.isLurk).height, 208);
  assert.equal(game.paddles.find((paddle) => paddle.isRoger).height, 121);

  game.setInput(1, { direction: -1, y: null });
  assert.equal(game.paddles.find((paddle) => paddle.networkPlayerIndex === 1).input.direction, -1);
  assert.equal(game.paddles.find((paddle) => paddle.networkPlayerIndex === 0).input, undefined);
});

test('paddle bounce preserves the center-hit launch speed', () => {
  const bounce = getPaddleBounce(
    { x: 100, y: 280, speed: 430 },
    { y: 221, height: 118, team: 'left' }
  );
  assert.equal(bounce.vx, 430);
  assert.equal(bounce.vy, 0);
});

test('rally speed follows the logarithmic original formula', () => {
  const game = new GameEngine({ mode: '1v1', difficulty: 'normal', players, onFinish() {} });
  game.serveDelayTimer = 0;
  game.ball.x = game.paddles[0].x + game.paddles[0].width + game.ball.radius - 1;
  game.ball.y = game.paddles[0].y + game.paddles[0].height / 2;
  game.ball.vx = -430;
  game.ball.vy = 0;
  game.tick(1 / 60);
  assert.equal(game.rallyHits, 1);
  assert.ok(Math.abs(game.ball.speed - (430 + Math.log1p(1) * 108)) < 1e-10);
});

test('mouse input and paddle movement stay inside the court', () => {
  const game = new GameEngine({ mode: '1v1', difficulty: 'normal', players, onFinish() {} });
  game.setInput(0, { direction: 1, y: 10000 });
  game.serveDelayTimer = 0;
  game.tick(1 / 60);
  assert.equal(game.paddles[0].y, 560 - game.paddles[0].height - 8);

  game.setInput(0, { direction: -1, y: -100 });
  game.tick(1 / 60);
  assert.equal(game.paddles[0].y, 8);
  assert.equal(clampPaddleY(-50, 118), 8);
});

test('serve delay freezes paddle and ball movement until it expires', () => {
  const game = new GameEngine({ mode: '1v1', difficulty: 'normal', players, onFinish() {} });
  game.setInput(0, { direction: 1, y: null });
  game.serveDelayTimer = 0.02;
  const initialY = game.paddles[0].y;
  const initialBall = { x: game.ball.x, y: game.ball.y };

  game.tick(1 / 60);

  assert.equal(game.paddles[0].y, initialY);
  assert.deepEqual({ x: game.ball.x, y: game.ball.y }, initialBall);
  assert.ok(game.serveDelayTimer > 0);
});

test('wall collision reverses the ball and trail stays capped at 14 samples', () => {
  const game = new GameEngine({ mode: '1v1', difficulty: 'normal', players, onFinish() {} });
  game.serveDelayTimer = 0;
  game.ball.x = 500;
  game.ball.y = 7;
  game.ball.vx = 0;
  game.ball.vy = -100;

  game.tick(1 / 60);
  assert.ok(game.ball.vy > 0);
  assert.equal(game.events[0].type, 'wall');

  game.ball.y = 280;
  game.ball.vy = 0;
  for (let index = 0; index < 20; index += 1) game.tick(1 / 60);
  assert.equal(game.ball.trail.length, 14);
});

test('fifth goal finishes once and freezes subsequent ticks', () => {
  let result;
  let finishCount = 0;
  const game = new GameEngine({
    mode: '1v1',
    difficulty: 'normal',
    players,
    onFinish(value) {
      result = value;
      finishCount += 1;
    }
  });
  game.serveDelayTimer = 0;
  game.leftScore = 4;
  game.ball.x = 1010;
  game.ball.vx = 430;
  game.ball.vy = 0;

  game.tick(1 / 60);
  const finishedSnapshot = game.snapshot();
  game.tick(1 / 60);

  assert.equal(result.winner, 'left');
  assert.equal(result.leftScore, 5);
  assert.equal(finishCount, 1);
  assert.deepEqual(game.snapshot(), finishedSnapshot);
});

test('paddle bounce aims toward the opposite half at its extreme contact points', () => {
  const leftPaddle = { y: 200, height: 100, team: 'left' };
  const ball = { speed: 430, y: 200 };
  const upper = getPaddleBounce(ball, leftPaddle);
  const lower = getPaddleBounce({ ...ball, y: 300 }, leftPaddle);

  assert.ok(upper.vx > 0);
  assert.ok(upper.vy < 0);
  assert.ok(lower.vx > 0);
  assert.ok(lower.vy > 0);
  assert.ok(Math.abs(Math.hypot(upper.vx, upper.vy) - 430) < 1e-10);
  assert.ok(Math.abs(Math.hypot(lower.vx, lower.vy) - 430) < 1e-10);
});

test('non-finite and extreme ticks cannot corrupt paddle or ball state', () => {
  const game = new GameEngine({ mode: '1v1', difficulty: 'normal', players, onFinish() {} });
  const paddleSnapshot = { ...game.paddles[0] };
  const ballSnapshot = { ...game.ball };

  game.setInput(0, { direction: 1, y: null });
  game.tick(Number.NaN);
  game.tick(Number.POSITIVE_INFINITY);

  assert.ok(Number.isFinite(game.paddles[0].y));
  assert.ok(Number.isFinite(game.ball.x));
  assert.ok(Number.isFinite(game.ball.y));
  assert.deepEqual(
    { x: game.paddles[0].x, y: game.paddles[0].y },
    { x: paddleSnapshot.x, y: paddleSnapshot.y }
  );
  assert.deepEqual(
    { x: game.ball.x, y: game.ball.y },
    { x: ballSnapshot.x, y: ballSnapshot.y }
  );
});

test('finish remains single-shot when goals are detected repeatedly', () => {
  let finishCount = 0;
  let result;
  const game = new GameEngine({
    mode: '1v1',
    difficulty: 'normal',
    players,
    onFinish(value) {
      finishCount += 1;
      result = value;
    }
  });
  game.serveDelayTimer = 0;
  game.leftScore = 4;
  game.ball.x = 1010;
  game.ball.vx = 430;

  game.tick(1 / 60);
  const endedSnapshot = game.snapshot();
  game.tick(1 / 60);

  assert.equal(finishCount, 1);
  assert.equal(result.winner, 'left');
  assert.deepEqual(game.snapshot(), endedSnapshot);
});

test('custom spectator and 3v3 configurations build finite independent paddles', () => {
  const customMatch = {
    spectator: true,
    leftTeam: [
      { type: 'roger', diff: 'hard' },
      { type: 'ai', diff: 'normal' },
      { type: 'lurk', diff: 'easy' }
    ],
    rightTeam: [
      { type: 'roger', diff: 'hard' },
      { type: 'ai', diff: 'normal' },
      { type: 'lurk', diff: 'easy' }
    ]
  };
  const game = new GameEngine({
    mode: 'custom',
    difficulty: 'normal',
    players,
    customMatch,
    onFinish() {}
  });

  assert.ok(game.paddles.length >= 14);
  for (const paddle of game.paddles) {
    assert.ok(Number.isFinite(paddle.x));
    assert.ok(Number.isFinite(paddle.y));
    assert.ok(paddle.height > 0);
  }
  assert.equal(game.paddles.filter((paddle) => paddle.isRogy).length > 0, true);
});

test('long and negative ticks are bounded before updating simulation state', () => {
  const game = new GameEngine({ mode: '1v1', difficulty: 'normal', players, onFinish() {} });
  const paddle = game.paddles[0];
  const initialY = paddle.y;

  game.setInput(0, { direction: 1, y: null });
  game.tick(-10);
  game.tick(1000);

  assert.ok(Number.isFinite(paddle.y));
  assert.ok(paddle.y >= 8);
  assert.ok(paddle.y <= 560 - paddle.height - 8);
  assert.ok(paddle.y !== initialY);
});
