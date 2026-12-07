import { AI_PADDLE_SPEED, AI_PROFILES, LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../../../shared/game/constants.js';
import { predictBallYAtX } from '../../../shared/game/physics.js';

export { predictBallYAtX };

export function updateAIPaddles(activePaddles, ball, dt) {
  const aiPaddles = activePaddles.filter((paddle) => paddle.control === 'ai');
  if (aiPaddles.length === 0) return;

  ['left', 'right'].forEach((teamSide) => {
    const teamBots = aiPaddles.filter((paddle) => paddle.team === teamSide);
    if (teamBots.length === 0) return;

    const ballHeadingToTeam = (teamSide === 'right' && ball.vx > 0) || (teamSide === 'left' && ball.vx < 0);
    let primaryBotId = teamBots[0].id;

    if (teamBots.length > 1 && ballHeadingToTeam) {
      let bestScore = Infinity;
      teamBots.forEach((bot) => {
        const profile = AI_PROFILES[bot.aiDiff] || AI_PROFILES.normal;
        const predictedY = predictBallYAtX(ball, bot.x + bot.width / 2, profile.maxPredictedBounces);
        const distanceY = Math.abs((bot.y + bot.height / 2) - predictedY);
        const distanceX = Math.abs(bot.x - ball.x) * 0.22;
        const score = distanceY + distanceX;
        if (score < bestScore) {
          bestScore = score;
          primaryBotId = bot.id;
        }
      });
    }

    teamBots.forEach((bot) => {
      const profile = AI_PROFILES[bot.aiDiff] || AI_PROFILES.normal;
      bot.aiTimer -= dt;

      if (bot.aiTimer <= 0) {
        bot.aiTimer = profile.reactionInterval * (0.85 + Math.random() * 0.3);

        const distFromCenter = teamSide === 'right'
          ? (ball.x - (LOGICAL_WIDTH - profile.trackThresholdX))
          : (profile.trackThresholdX - ball.x);
        const shouldTrack = ballHeadingToTeam && distFromCenter >= 0;

        if (shouldTrack) {
          const isPrimary = bot.id === primaryBotId;
          const coordinationStrength = teamBots.length > 1 ? profile.coordination : 1;

          if (isPrimary || Math.random() > coordinationStrength) {
            const predictedY = profile.predictBounces
              ? predictBallYAtX(ball, bot.x + bot.width / 2, profile.maxPredictedBounces)
              : ball.y;
            const randomError = (Math.random() * 2 - 1) * profile.errorRange;
            const cornerBias = (Math.random() < 0.5 ? -1 : 1) * profile.cornerAimOffset;
            bot.aiTargetY = predictedY + randomError + cornerBias;
            bot.aiLapse = false;
          } else {
            const zoneCount = teamBots.length;
            const zoneHeight = LOGICAL_HEIGHT / zoneCount;
            const laneCenter = zoneHeight * (bot.slotIndex + 0.5);
            const counterBallY = ball.y < LOGICAL_HEIGHT / 2 ? LOGICAL_HEIGHT * 0.72 : LOGICAL_HEIGHT * 0.28;
            bot.aiTargetY = laneCenter * 0.6 + counterBallY * 0.4;
            bot.aiLapse = true;
          }
        } else {
          const zoneHeight = LOGICAL_HEIGHT / bot.teamSize;
          bot.aiTargetY = zoneHeight * (bot.slotIndex + 0.5);
          bot.aiLapse = false;
        }
      }

      const center = bot.y + bot.height / 2;
      const diffY = bot.aiTargetY - center;
      if (Math.abs(diffY) > 7) {
        const botSpeed = AI_PADDLE_SPEED * (profile.speedMult || 1.0);
        const moveStep = Math.sign(diffY) * botSpeed * dt;
        bot.y = Math.abs(moveStep) > Math.abs(diffY)
          ? bot.aiTargetY - bot.height / 2
          : bot.y + moveStep;
      }
      bot.y = Math.max(8, Math.min(LOGICAL_HEIGHT - bot.height - 8, bot.y));
    });
  });
}

export function updateRogyPaddles(activePaddles, dt) {
  activePaddles.forEach((paddle) => {
    if (!paddle.isRogy) return;
    paddle.y += paddle.rogyVy * dt;
    if (paddle.y <= paddle.rogyMinY) {
      paddle.y = paddle.rogyMinY;
      paddle.rogyVy = paddle.rogyMinSpeed + Math.random() * (paddle.rogyMaxSpeed - paddle.rogyMinSpeed);
    } else if (paddle.y + paddle.height >= paddle.rogyMaxY) {
      paddle.y = paddle.rogyMaxY - paddle.height;
      paddle.rogyVy = -(paddle.rogyMinSpeed + Math.random() * (paddle.rogyMaxSpeed - paddle.rogyMinSpeed));
    }
  });
}
