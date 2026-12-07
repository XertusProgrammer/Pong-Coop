import { BALL_BASE_SPEED, LOGICAL_HEIGHT, MAX_BOUNCE_ANGLE } from './constants.js';

export function getRallyBallSpeed(rallyHits, speedFactor) {
  return BALL_BASE_SPEED + Math.log1p(rallyHits) * speedFactor;
}

export function predictBallYAtX(ball, targetX, maxBounces) {
  let simY = ball.y;
  let simVy = ball.vy;
  let bounces = 0;

  if ((targetX > ball.x && ball.vx <= 0) || (targetX < ball.x && ball.vx >= 0)) {
    return LOGICAL_HEIGHT / 2;
  }

  const timeToReach = (targetX - ball.x) / ball.vx;
  if (timeToReach <= 0 || timeToReach > 4.5) return simY;

  let remaining = timeToReach;
  const minY = ball.radius;
  const maxY = LOGICAL_HEIGHT - ball.radius;

  while (remaining > 0 && bounces <= maxBounces) {
    if (simVy === 0) break;
    const wallTime = simVy > 0 ? (maxY - simY) / simVy : (minY - simY) / simVy;
    if (wallTime >= remaining) {
      simY += simVy * remaining;
      break;
    }

    simY += simVy * wallTime;
    simVy = -simVy;
    remaining -= wallTime;
    bounces += 1;
  }

  return Math.max(minY, Math.min(maxY, simY));
}

export function clampPaddleY(y, paddleHeight) {
  return Math.max(8, Math.min(LOGICAL_HEIGHT - paddleHeight - 8, y));
}

export function getPaddleBounce(ball, paddle) {
  const relative = Math.max(-1, Math.min(1, (ball.y - (paddle.y + paddle.height / 2)) / (paddle.height / 2)));
  const angle = relative * MAX_BOUNCE_ANGLE;
  const direction = paddle.team === 'left' ? 1 : -1;
  return {
    vx: Math.cos(angle) * ball.speed * direction,
    vy: Math.sin(angle) * ball.speed
  };
}
