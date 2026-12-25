import {
  AI_FIXED_COLOR,
  AI_PROFILES,
  BALL_BASE_SPEED,
  COOP_PASS_SPEED_MULTIPLIER,
  HUMAN_PADDLE_SPEED,
  LURK_BOSS_COLOR,
  LURK_PADDLE_HEIGHT,
  LURK_PADDLE_WIDTH,
  LURK_SHOT_MULTIPLIER,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MAX_BOUNCE_ANGLE,
  ROGER_BOSS_COLOR,
  ROGER_PADDLE_HEIGHT,
  ROGER_PADDLE_WIDTH,
  ROGY_COMPANION_COLOR,
  ROGY_PADDLE_HEIGHT,
  ROGY_PADDLE_WIDTH,
  ROGY_SPEED_PROFILES,
  SERVE_DELAY_SECONDS
} from '../shared/game/constants.js';
import { clampPaddleY, getPaddleBounce, getRallyBallSpeed, predictBallYAtX } from '../shared/game/physics.js';

function makePaddle({
  id, team, control, name, x, height, color, y, width = 14, aiDiff,
  hasLurkSkin, hasRogerSkin, isLurk, isRoger, isRogy, networkPlayerIndex,
  rogyVy, rogyMinY, rogyMaxY
}) {
  return {
    id, team, control, name, x, y: y ?? LOGICAL_HEIGHT / 2 - height / 2,
    width, height, baseHeight: height, color, aiDiff: aiDiff || 'normal',
    hasLurkSkin: Boolean(hasLurkSkin),
    hasRogerSkin: Boolean(hasRogerSkin && !hasLurkSkin),
    isLurk: Boolean(isLurk),
    isRoger: Boolean(isRoger),
    isRogy: Boolean(isRogy),
    networkPlayerIndex,
    rogyVy: rogyVy || 0,
    rogyMinY: rogyMinY ?? 8,
    rogyMaxY: rogyMaxY ?? (LOGICAL_HEIGHT - 8),
    vy: 0, aiTimer: 0, aiTargetY: LOGICAL_HEIGHT / 2, aiLapse: false, hitGlow: 0
  };
}

export default class GameEngine {
  constructor({ mode, difficulty, players, customMatch, onFinish }) {
    this.mode = mode;
    this.difficulty = difficulty;
    this.customMatch = customMatch;
    this.onFinish = onFinish;
    this.events = [];
    this.ended = false;
    this.rallyHits = 0;
    this.maxRally = 0;
    this.coopPassPending = false;
    this.maxSpeedMult = 1;
    this.leftScore = 0;
    this.rightScore = 0;
    this.serveDelayTimer = 0;
    this.ball = {
      x: LOGICAL_WIDTH / 2, y: LOGICAL_HEIGHT / 2, radius: 9, speed: BALL_BASE_SPEED,
      vx: BALL_BASE_SPEED, vy: 0, lurkBoosted: false, trail: []
    };
    this.paddles = [];
    const height = ({ easy: 132, normal: 118, hard: 96 })[difficulty] || 132;
    if (mode === '1v1') {
      this.paddles = [
        makePaddle({
          id: 'left', team: 'left', control: 'player', name: players[0].name, x: 34, height: 118,
          color: players[0].color, hasLurkSkin: players[0].lurkSkin, hasRogerSkin: players[0].rogerSkin
        }),
        makePaddle({
          id: 'right', team: 'right', control: 'player', name: players[1].name, x: LOGICAL_WIDTH - 48, height: 118,
          color: players[1].color, hasLurkSkin: players[1].lurkSkin, hasRogerSkin: players[1].rogerSkin
        })
      ];
    } else if (mode === 'coop') {
      this.paddles = [
        makePaddle({
          id: 'front', team: 'left', control: 'player', name: players[0].name, x: 279, height,
          color: players[0].color, hasLurkSkin: players[0].lurkSkin, hasRogerSkin: players[0].rogerSkin
        }),
        makePaddle({
          id: 'back', team: 'left', control: 'player', name: players[1].name, x: 24, height,
          color: players[1].color, hasLurkSkin: players[1].lurkSkin, hasRogerSkin: players[1].rogerSkin
        }),
        makePaddle({
          id: 'ai', team: 'right', control: 'ai', name: `IA ${AI_PROFILES[difficulty].label.toUpperCase()}`,
          x: LOGICAL_WIDTH - 48, height: height + (difficulty === 'hard' ? 32 : 14), color: AI_FIXED_COLOR, aiDiff: difficulty
        })
      ];
    } else {
      this.buildCustomPaddles(players);
    }
    this.resetBall(Math.random() < 0.5, false);
  }

  buildCustomPaddles(players) {
    const config = this.customMatch;
    const leftTeam = config.leftTeam;
    const rightTeam = config.rightTeam;
    const leftPositions = [116, 72, 28];
    const rightPositions = [LOGICAL_WIDTH - 137, LOGICAL_WIDTH - 93, LOGICAL_WIDTH - 49];
    const diffColors = { easy: '#38bdf8', normal: '#f472b6', hard: '#ff007f' };

    [leftTeam, rightTeam].forEach((teamSlots, teamIndex) => {
      const team = teamIndex === 0 ? 'left' : 'right';
      const positions = team === 'left' ? leftPositions : rightPositions;
      const xPositions = positions.slice(3 - teamSlots.length);
      teamSlots.forEach((slot, slotIndex) => {
        const x = xPositions[slotIndex];
        const profileIndex = slot.type === 'p1' ? 0 : slot.type === 'p2' ? 1 : -1;
        if (profileIndex !== -1) {
          const player = players[profileIndex];
          this.paddles.push(makePaddle({
            id: `${team}_${slot.type}_${slotIndex}`,
            team,
            control: 'player',
            networkPlayerIndex: profileIndex,
            name: player.name,
            x,
            height: 110,
            color: player.color,
            hasLurkSkin: player.lurkSkin,
            hasRogerSkin: player.rogerSkin
          }));
          return;
        }

        if (slot.type === 'lurk' || slot.type === 'roger') {
          const isLurk = slot.type === 'lurk';
          this.paddles.push(makePaddle({
            id: `${team}_${slot.type}_${slotIndex}`,
            team,
            control: 'ai',
            name: isLurk ? 'LURK' : 'ROGER',
            x,
            width: isLurk ? LURK_PADDLE_WIDTH : ROGER_PADDLE_WIDTH,
            height: isLurk ? LURK_PADDLE_HEIGHT : ROGER_PADDLE_HEIGHT,
            color: isLurk ? LURK_BOSS_COLOR : ROGER_BOSS_COLOR,
            aiDiff: isLurk ? 'lurk' : 'roger',
            isLurk,
            isRoger: !isLurk,
            hasLurkSkin: isLurk,
            hasRogerSkin: !isLurk
          }));
          if (!isLurk) this.spawnCustomRogies(team, slotIndex, xPositions, teamSlots);
          return;
        }

        this.paddles.push(makePaddle({
          id: `${team}_ai_${slotIndex}`,
          team,
          control: 'ai',
          name: `IA ${AI_PROFILES[slot.diff].label.toUpperCase()}`,
          x,
          height: 110,
          color: team === 'right' && teamSlots.length === 1 ? AI_FIXED_COLOR : diffColors[slot.diff],
          aiDiff: slot.diff
        }));
      });
    });
  }

  spawnCustomRogies(team, rogerIndex, xPositions, teamSlots) {
    const totalRogers = teamSlots.filter((slot) => slot.type === 'roger').length;
    const front = teamSlots[0];
    const frontWidth = front.type === 'roger' ? ROGER_PADDLE_WIDTH : (front.type === 'lurk' ? LURK_PADDLE_WIDTH : 14);
    const minX = team === 'left' ? xPositions[0] + frontWidth + 12 : LOGICAL_WIDTH / 2 + 25;
    const maxX = team === 'left' ? LOGICAL_WIDTH / 2 - 25 : xPositions[0] - 12;
    const count = ROGY_SPEED_PROFILES.length * totalRogers;
    const stepX = Math.max(120, maxX - minX - ROGY_PADDLE_WIDTH) / (count - 1);
    ROGY_SPEED_PROFILES.forEach((profile, index) => {
      const lane = rogerIndex + index * totalRogers;
      const laneIndex = team === 'left' ? count - 1 - lane : lane;
      const direction = rogerIndex % 2 === 0 ? 1 : -1;
      const speed = profile.minSpeed + Math.random() * (profile.maxSpeed - profile.minSpeed);
      this.paddles.push(makePaddle({
        id: `${team}_rogy_${rogerIndex}_${index}`,
        team,
        control: 'rogy',
        name: 'ROGY',
        x: minX + stepX * laneIndex,
        y: profile.y,
        width: ROGY_PADDLE_WIDTH,
        height: ROGY_PADDLE_HEIGHT,
        color: ROGY_COMPANION_COLOR,
        hasRogerSkin: true,
        isRogy: true,
        rogyVy: speed * profile.dir * direction,
        rogyMinY: 8,
        rogyMaxY: LOGICAL_HEIGHT - 8
      }));
    });
  }

  setInput(playerIndex, input) {
    const paddle = this.mode === 'custom'
      ? this.paddles.find((candidate) => candidate.networkPlayerIndex === playerIndex)
      : this.paddles[playerIndex];
    if (!paddle || paddle.control !== 'player') return;
    paddle.input = {
      direction: input.direction === -1 || input.direction === 1 ? input.direction : 0,
      y: Number.isFinite(input.y) ? Math.max(0, Math.min(LOGICAL_HEIGHT, input.y)) : null
    };
  }

  resetBall(toRight, delayed) {
    const ball = this.ball;
    ball.x = LOGICAL_WIDTH / 2;
    ball.y = LOGICAL_HEIGHT / 2;
    ball.speed = BALL_BASE_SPEED;
    ball.lurkBoosted = false;
    ball.trail = [];
    this.rallyHits = 0;
    this.coopPassPending = false;
    const angle = Math.random() * 0.7 - 0.35;
    const direction = toRight ? 1 : -1;
    ball.vx = Math.cos(angle) * ball.speed * direction;
    ball.vy = Math.sin(angle) * ball.speed;
    this.serveDelayTimer = delayed ? SERVE_DELAY_SECONDS : 0;
  }

  speedFactor() {
    if (this.mode === '1v1') return 108;
    if (this.mode === 'custom') return 122;
    return this.difficulty === 'easy' ? 84 : (this.difficulty === 'normal' ? 108 : 122);
  }

  updateHumanPaddles(dt) {
    this.paddles.forEach((paddle) => {
      if (paddle.control !== 'player') return;
      const input = paddle.input || { direction: 0, y: null };
      if (input.y !== null) {
        paddle.vy = 0;
        paddle.y = input.y - paddle.height / 2;
      } else if (input.direction) {
        paddle.vy = input.direction * HUMAN_PADDLE_SPEED;
        paddle.y += paddle.vy * dt;
      } else {
        paddle.vy = 0;
      }
      paddle.y = clampPaddleY(paddle.y, paddle.height);
    });
  }

  updateAI(dt) {
    this.paddles.filter((paddle) => paddle.control === 'ai').forEach((ai) => {
      const profile = AI_PROFILES[ai.aiDiff] || AI_PROFILES.normal;
      const toward = (ai.team === 'right' && this.ball.vx > 0) || (ai.team === 'left' && this.ball.vx < 0);
      ai.aiTimer -= dt;
      if (ai.aiTimer <= 0) {
        ai.aiTimer = profile.reactionInterval * (0.85 + Math.random() * 0.3);
        const threshold = ai.team === 'right' ? LOGICAL_WIDTH - profile.trackThresholdX : profile.trackThresholdX;
        if (toward && (ai.team === 'right' ? this.ball.x >= threshold : this.ball.x <= threshold)) {
          const predicted = profile.predictBounces
            ? predictBallYAtX(this.ball, ai.x + ai.width / 2, profile.maxPredictedBounces)
            : this.ball.y;
          ai.aiTargetY = predicted + (Math.random() * 2 - 1) * profile.errorRange +
            (Math.random() < 0.5 ? -1 : 1) * profile.cornerAimOffset;
          ai.aiLapse = false;
        } else {
          ai.aiTargetY = LOGICAL_HEIGHT / 2;
          ai.aiLapse = false;
        }
      }
      const difference = ai.aiTargetY - (ai.y + ai.height / 2);
      if (Math.abs(difference) > 7) {
        const speed = 560 * (profile.speedMult || 1);
        const step = Math.sign(difference) * speed * dt;
        ai.y = Math.abs(step) > Math.abs(difference)
          ? ai.aiTargetY - ai.height / 2
          : ai.y + step;
      }
      ai.y = clampPaddleY(ai.y, ai.height);
    });
  }

  updateRogies(dt) {
    this.paddles.filter((paddle) => paddle.isRogy).forEach((paddle) => {
      paddle.y += paddle.rogyVy * dt;
      if (paddle.y <= paddle.rogyMinY) {
        paddle.y = paddle.rogyMinY;
        paddle.rogyVy = Math.abs(paddle.rogyVy);
      } else if (paddle.y + paddle.height >= paddle.rogyMaxY) {
        paddle.y = paddle.rogyMaxY - paddle.height;
        paddle.rogyVy = -Math.abs(paddle.rogyVy);
      }
    });
  }

  tick(dt = 1 / 60) {
    if (!Number.isFinite(dt) || dt < 0) return this.snapshot();
    if (this.ended) return this.snapshot();
    this.events = [];
    this.paddles.forEach((paddle) => {
      paddle.hitGlow = Math.max(0, paddle.hitGlow - dt * 3.4);
    });
    if (this.serveDelayTimer > 0) {
      this.serveDelayTimer = Math.max(0, this.serveDelayTimer - dt);
      return this.snapshot();
    }

    this.updateHumanPaddles(dt);
    this.updateAI(dt);
    this.updateRogies(dt);
    const ball = this.ball;
    ball.trail.push({ x: ball.x, y: ball.y, lurk: ball.lurkBoosted });
    if (ball.trail.length > 14) ball.trail.shift();
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.y - ball.radius <= 6) {
      ball.y = 6 + ball.radius;
      ball.vy = Math.abs(ball.vy);
      this.events.push({ type: 'wall', x: ball.x, y: ball.y - ball.radius, color: '#38bdf8', count: 7 });
    } else if (ball.y + ball.radius >= LOGICAL_HEIGHT - 6) {
      ball.y = LOGICAL_HEIGHT - 6 - ball.radius;
      ball.vy = -Math.abs(ball.vy);
      this.events.push({ type: 'wall', x: ball.x, y: ball.y + ball.radius, color: '#38bdf8', count: 7 });
    }

    for (const paddle of this.paddles) {
      const coopPassReceive = this.mode === 'coop' && paddle.id === 'front' &&
        ball.vx > 0 && this.coopPassPending;
      const movingToward = ((paddle.team === 'left' && ball.vx < 0) ||
        (paddle.team === 'right' && ball.vx > 0) || coopPassReceive);
      if (!movingToward || ball.x + ball.radius < paddle.x || ball.x - ball.radius > paddle.x + paddle.width ||
          ball.y + ball.radius < paddle.y || ball.y - ball.radius > paddle.y + paddle.height) continue;

      this.rallyHits += 1;
      this.maxRally = Math.max(this.maxRally, this.rallyHits);
      const incomingVx = ball.vx;
      const incomingVy = ball.vy;
      ball.speed = getRallyBallSpeed(this.rallyHits, this.speedFactor());
      if (coopPassReceive) {
        ball.speed *= COOP_PASS_SPEED_MULTIPLIER;
        this.coopPassPending = false;
      }
      ball.lurkBoosted = Boolean(paddle.isLurk);
      if (paddle.isLurk) ball.speed *= LURK_SHOT_MULTIPLIER;
      if (paddle.id === 'back') this.coopPassPending = true;
      if (paddle.id === 'ai') this.coopPassPending = false;
      this.maxSpeedMult = Math.max(this.maxSpeedMult, ball.speed / BALL_BASE_SPEED);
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
      ball.x = paddle.team === 'left' ? paddle.x + paddle.width + ball.radius + 1 : paddle.x - ball.radius - 1;
      paddle.hitGlow = 1;
      this.events.push({ type: 'paddle', x: ball.x, y: ball.y, color: paddle.color, count: 14, rallyHits: this.rallyHits });
      break;
    }

    if (ball.x + ball.radius < 0) {
      this.rightScore += 1;
      this.events.push({ type: 'score-right', x: 24, y: ball.y, color: '#ff007f', count: 26 });
      if (this.rightScore >= 5) this.finish('right');
      else this.resetBall(true, true);
    } else if (ball.x - ball.radius > LOGICAL_WIDTH) {
      this.leftScore += 1;
      this.events.push({ type: 'score-left', x: LOGICAL_WIDTH - 24, y: ball.y, color: this.paddles[0].color, count: 26 });
      if (this.leftScore >= 5) this.finish('left');
      else this.resetBall(false, true);
    }
    return this.snapshot();
  }

  finish(winner) {
    this.ended = true;
    this.onFinish({
      winner,
      leftScore: this.leftScore,
      rightScore: this.rightScore,
      maxRally: this.maxRally,
      maxSpeedMult: this.maxSpeedMult,
      mode: this.mode,
      difficulty: this.difficulty
    });
  }

  snapshot() {
    return {
      mode: this.mode,
      difficulty: this.difficulty,
      paddles: this.paddles.map(({ input, ...paddle }) => ({ ...paddle })),
      ball: { ...this.ball, trail: this.ball.trail.map((point) => ({ ...point })) },
      leftScore: this.leftScore,
      rightScore: this.rightScore,
      rallyHits: this.rallyHits,
      maxRally: this.maxRally,
      maxSpeedMult: this.maxSpeedMult,
      serveDelayTimer: this.serveDelayTimer,
      events: this.events,
      ended: this.ended
    };
  }
}
