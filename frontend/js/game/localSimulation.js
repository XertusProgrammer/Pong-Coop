import {
  BALL_BASE_SPEED,
  COOP_PASS_SPEED_MULTIPLIER,
  HUMAN_PADDLE_SPEED,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  LURK_SHOT_MULTIPLIER
} from '../../../shared/game/constants.js';
import { getPaddleBounce, getRallyBallSpeed } from '../../../shared/game/physics.js';

export function createLocalSimulation({
  getActivePaddles,
  getKeysPressed,
  getPointerControl,
  getMatchConfig,
  getBall,
  getSettings,
  countHumanPlayersInMatch,
  getSpeedFactorForMatch,
  getProfileSoundForControl,
  playWallSound,
  playPaddleSound,
  playScoreSound,
  spawnParticles,
  triggerShake,
  finishMatch,
  resetBall
}) {
  function updateHumanPaddles(dt) {
    const activePaddles = getActivePaddles();
    const keysPressed = getKeysPressed();
    const pointerControl = getPointerControl();
    const hasP2 = activePaddles.some((p) => p.control === 'p2');
    const allowMouseControl = countHumanPlayersInMatch() === 1;

    activePaddles.forEach((p) => {
      if (p.control !== 'p1' && p.control !== 'p2') return;

      let moveDir = 0;
      if (p.control === 'p1') {
        const up = Boolean(keysPressed.KeyW || (!hasP2 && keysPressed.ArrowUp));
        const down = Boolean(keysPressed.KeyS || (!hasP2 && keysPressed.ArrowDown));
        moveDir = up === down ? 0 : (up ? -1 : 1);
        if (up || down) pointerControl.leftActive = false;
      } else if (p.control === 'p2') {
        const up = Boolean(keysPressed.ArrowUp);
        const down = Boolean(keysPressed.ArrowDown);
        moveDir = up === down ? 0 : (up ? -1 : 1);
        if (up || down) pointerControl.rightActive = false;
      }

      if (moveDir !== 0) {
        p.vy = moveDir * HUMAN_PADDLE_SPEED;
        p.y += p.vy * dt;
      } else if (allowMouseControl && p.control === 'p1' && pointerControl.leftActive) {
        p.vy = 0;
        p.y = pointerControl.leftTargetY - p.height / 2;
      } else {
        p.vy = 0;
      }

      if (p.y <= 8) {
        p.y = 8;
        if (p.vy < 0) p.vy = 0;
      } else if (p.y >= LOGICAL_HEIGHT - p.height - 8) {
        p.y = LOGICAL_HEIGHT - p.height - 8;
        if (p.vy > 0) p.vy = 0;
      }
    });
  }

  function updateBallAndCollisions(dt) {
    const activePaddles = getActivePaddles();
    const matchConfig = getMatchConfig();
    const ball = getBall();
    const settings = getSettings();

    activePaddles.forEach((p) => {
      if (p.hitGlow > 0) p.hitGlow = Math.max(0, p.hitGlow - dt * 3.4);
    });

    if (matchConfig.serveDelayTimer > 0) {
      matchConfig.serveDelayTimer = Math.max(0, matchConfig.serveDelayTimer - dt);
      return;
    }

    ball.trail.push({ x: ball.x, y: ball.y, lurk: ball.lurkBoosted });
    if (ball.trail.length > 14) ball.trail.shift();

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    if (ball.y - ball.radius <= 6) {
      ball.y = 6 + ball.radius;
      ball.vy = Math.abs(ball.vy);
      playWallSound();
      spawnParticles(ball.x, ball.y - ball.radius, '#38bdf8', 7);
    } else if (ball.y + ball.radius >= LOGICAL_HEIGHT - 6) {
      ball.y = LOGICAL_HEIGHT - 6 - ball.radius;
      ball.vy = -Math.abs(ball.vy);
      playWallSound();
      spawnParticles(ball.x, ball.y + ball.radius, '#38bdf8', 7);
    }

    for (let i = 0; i < activePaddles.length; i++) {
      const paddle = activePaddles[i];
      const coopPassReceive = matchConfig.mode === '2p_coop' && paddle.control === 'p1' &&
        paddle.team === 'left' && ball.vx > 0 && matchConfig.coopPassPending;
      const movingTowardPaddle = (paddle.team === 'left' && ball.vx < 0) ||
        (paddle.team === 'right' && ball.vx > 0) || coopPassReceive;
      if (!movingTowardPaddle) continue;

      if (
        ball.x + ball.radius >= paddle.x &&
        ball.x - ball.radius <= paddle.x + paddle.width &&
        ball.y + ball.radius >= paddle.y &&
        ball.y - ball.radius <= paddle.y + paddle.height
      ) {
        matchConfig.rallyHits += 1;
        if (matchConfig.rallyHits > matchConfig.maxRally) {
          matchConfig.maxRally = matchConfig.rallyHits;
        }

        const incomingVx = ball.vx;
        const incomingVy = ball.vy;
        const baseRallySpeed = getRallyBallSpeed(matchConfig.rallyHits, getSpeedFactorForMatch());
        if (paddle.isLurk) {
          ball.lurkBoosted = true;
          ball.speed = baseRallySpeed * LURK_SHOT_MULTIPLIER;
        } else {
          ball.lurkBoosted = false;
          ball.speed = baseRallySpeed;
        }
        if (coopPassReceive) ball.speed *= COOP_PASS_SPEED_MULTIPLIER;

        const currentMult = ball.speed / BALL_BASE_SPEED;
        if (currentMult > matchConfig.maxSpeedMult) matchConfig.maxSpeedMult = currentMult;

        if (coopPassReceive) {
          const incomingMagnitude = Math.hypot(incomingVx, incomingVy);
          if (incomingMagnitude > 0) {
            const speedScale = ball.speed / incomingMagnitude;
            ball.vx = incomingVx * speedScale;
            ball.vy = incomingVy * speedScale;
          }
        } else {
          const bounce = getPaddleBounce(ball, paddle);
          ball.vx = bounce.vx;
          ball.vy = bounce.vy;
        }

        if (paddle.team === 'left') {
          ball.x = paddle.x + paddle.width + ball.radius + 1;
        } else {
          ball.x = paddle.x - ball.radius - 1;
        }

        paddle.hitGlow = 1.0;
        matchConfig.lastHitterControl = paddle.control;
        if (matchConfig.mode === '2p_coop' && paddle.control === 'p2' && paddle.team === 'left') {
          matchConfig.coopPassPending = true;
        } else if (coopPassReceive) {
          matchConfig.coopPassPending = false;
        } else if (paddle.team === 'right') {
          matchConfig.coopPassPending = false;
        }
        playPaddleSound(paddle.isLurk, matchConfig.rallyHits);
        spawnParticles(ball.x, ball.y, paddle.isLurk ? '#fbbf24' : paddle.color, paddle.isLurk ? 22 : 14);
        if (paddle.isLurk || matchConfig.rallyHits >= 8) {
          triggerShake(paddle.isLurk ? 7 : 3.5, 0.14);
        }
        break;
      }
    }

    if (ball.x + ball.radius < 0) {
      matchConfig.rightScore += 1;
      playScoreSound(false, getProfileSoundForControl(matchConfig.lastHitterControl, 'goalSound'));
      spawnParticles(24, ball.y, '#ff007f', 26);
      triggerShake(8, 0.22);

      if (matchConfig.rightScore >= matchConfig.winScoreRight) {
        finishMatch(false);
      } else {
        const rightLabel = matchConfig.isBossMatch
          ? (matchConfig.difficulty === 'roger' ? 'ROGER' : 'LURK')
          : 'EQUIPO DERECHO';
        matchConfig.lastPointMessage = `PUNTO PARA ${rightLabel}`;
        matchConfig.lastPointColor = '#ff007f';
        resetBall(true, true);
      }
    } else if (ball.x - ball.radius > LOGICAL_WIDTH) {
      matchConfig.leftScore += 1;
      playScoreSound(true, getProfileSoundForControl(matchConfig.lastHitterControl, 'goalSound'));
      spawnParticles(LOGICAL_WIDTH - 24, ball.y, settings.p1Color, 26);
      triggerShake(8, 0.22);

      if (matchConfig.leftScore >= matchConfig.winScoreLeft) {
        finishMatch(true);
      } else {
        matchConfig.lastPointMessage = `PUNTO PARA ${settings.p1Name}`;
        matchConfig.lastPointColor = settings.p1Color;
        resetBall(false, true);
      }
    }
  }

  return { updateHumanPaddles, updateBallAndCollisions };
}
