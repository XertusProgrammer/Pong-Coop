import {
  AI_FIXED_COLOR,
  AI_PROFILES,
  BALL_BASE_SPEED,
  HUMAN_PADDLE_SIZES,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  LURK_BOSS_COLOR,
  LURK_PADDLE_HEIGHT,
  LURK_PADDLE_WIDTH,
  ROGER_BOSS_COLOR,
  ROGER_PADDLE_HEIGHT,
  ROGER_PADDLE_WIDTH,
  ROGY_COMPANION_COLOR,
  ROGY_PADDLE_HEIGHT,
  ROGY_PADDLE_WIDTH,
  ROGY_SPEED_PROFILES,
  SERVE_DELAY_SECONDS
} from '../../../shared/game/constants.js';

export function createInitialMatchConfig(settings, startTimeMs) {
  const isBoss = settings.mode === '1p' &&
    (settings.difficulty === 'impossible' || settings.difficulty === 'roger');

  return {
    mode: settings.mode,
    difficulty: settings.difficulty,
    winScoreLeft: isBoss ? 1 : 5,
    winScoreRight: isBoss ? 3 : 5,
    isBossMatch: isBoss,
    isSpectator: settings.mode === 'custom' && settings.customMatch.spectator,
    leftScore: 0,
    rightScore: 0,
    rallyHits: 0,
    maxRally: 0,
    maxSpeedMult: 1.0,
    serveDelayTimer: 0,
    lastPointMessage: '',
    lastPointColor: '#00f3ff',
    startTimeMs
  };
}

export function createBallReset(directionToRight, withDelay = false, randomValue = Math.random()) {
  const angle = (randomValue * 0.7 - 0.35);
  const dirX = directionToRight ? 1 : -1;

  return {
    ball: {
      x: LOGICAL_WIDTH / 2,
      y: LOGICAL_HEIGHT / 2,
      speed: BALL_BASE_SPEED,
      lurkBoosted: false,
      trail: [],
      vx: Math.cos(angle) * BALL_BASE_SPEED * dirX,
      vy: Math.sin(angle) * BALL_BASE_SPEED
    },
    matchConfig: {
      rallyHits: 0,
      lastHitterControl: null,
      coopPassPending: false,
      serveDelayTimer: withDelay ? SERVE_DELAY_SECONDS : 0
    }
  };
}

export function getSpeedFactorForMatch(matchConfig) {
  if (matchConfig.mode === 'custom') return 122;
  if (matchConfig.mode === '2p') return 108;
  if (matchConfig.difficulty === 'easy') return 84;
  if (matchConfig.difficulty === 'normal') return 108;
  if (matchConfig.difficulty === 'hard') return 122;
  if (matchConfig.difficulty === 'impossible' || matchConfig.difficulty === 'roger') return 114;
  return 108;
}

export function countHumanPlayersInMatch(activePaddles) {
  return activePaddles.filter((paddle) => paddle.control === 'p1' || paddle.control === 'p2').length;
}

export function createPaddle(opts) {
  return {
    id: opts.id,
    team: opts.team,
    control: opts.control,
    name: opts.name,
    x: opts.x,
    y: typeof opts.y === 'number' ? opts.y : (LOGICAL_HEIGHT / 2 - opts.height / 2),
    width: opts.width || 14,
    height: opts.height,
    baseHeight: opts.height,
    color: opts.color,
    isLurk: Boolean(opts.isLurk),
    hasLurkSkin: Boolean(opts.hasLurkSkin),
    isRoger: Boolean(opts.isRoger),
    hasRogerSkin: Boolean(opts.hasRogerSkin),
    isRogy: Boolean(opts.isRogy),
    rogyVy: opts.rogyVy || 0,
    rogyMinSpeed: opts.rogyMinSpeed || Math.abs(opts.rogyVy || 160),
    rogyMaxSpeed: opts.rogyMaxSpeed || Math.abs(opts.rogyVy || 320),
    rogyMinY: typeof opts.rogyMinY === 'number' ? opts.rogyMinY : 8,
    rogyMaxY: typeof opts.rogyMaxY === 'number' ? opts.rogyMaxY : (LOGICAL_HEIGHT - 8),
    aiDiff: opts.aiDiff || 'normal',
    slotIndex: opts.slotIndex || 0,
    teamSize: opts.teamSize || 1,
    hitGlow: 0,
    aiTimer: 0,
    aiTargetY: LOGICAL_HEIGHT / 2,
    aiLapse: false,
    vy: 0
  };
}

export function createPaddleBuilder({
  settings,
  enforceLurkOwnership,
  hasPlayerDefeatedLurk,
  hasPlayerDefeatedRoger,
  sanitizeCustomMatchConfig
}) {
  let activePaddles = [];
  function spawnRogySquadForCustom(side, rogerIndex, totalRogersInTeam, minX, maxX) {
  const rogyPerRoger = ROGY_SPEED_PROFILES.length;
  const totalRogys = Math.max(rogyPerRoger, totalRogersInTeam * rogyPerRoger);
  const usableSpan = Math.max(120, (maxX - minX) - ROGY_PADDLE_WIDTH);
  const stepX = usableSpan / (totalRogys - 1);
  const minY = 8;
  const maxY = LOGICAL_HEIGHT - 8;
  const usableHeight = Math.max(60, (maxY - minY) - ROGY_PADDLE_HEIGHT);

  const dirMult = rogerIndex % 2 === 0 ? 1 : -1;

  ROGY_SPEED_PROFILES.forEach((cfg, i) => {
    const laneIdx = rogerIndex + i * totalRogersInTeam;
    const effectiveLane = side === 'left' ? (totalRogys - 1 - laneIdx) : laneIdx;
    const rawOffsetY = (cfg.y - minY + rogerIndex * 85) % usableHeight;
    const startY = minY + rawOffsetY;
    const minSpd = cfg.minSpeed + rogerIndex * 10;
    const maxSpd = cfg.maxSpeed + rogerIndex * 12;
    const initialSpeed = minSpd + Math.random() * (maxSpd - minSpd);

    activePaddles.push(createPaddle({
      id: `${side}_rogy_${rogerIndex}_${i}`,
      team: side,
      control: 'rogy',
      name: 'ROGY',
      x: minX + stepX * effectiveLane,
      y: startY,
      width: ROGY_PADDLE_WIDTH,
      height: ROGY_PADDLE_HEIGHT,
      color: ROGY_COMPANION_COLOR,
      hasRogerSkin: true,
      isRogy: true,
      rogyVy: initialSpeed * cfg.dir * dirMult,
      rogyMinSpeed: minSpd,
      rogyMaxSpeed: maxSpd,
      rogyMinY: minY,
      rogyMaxY: maxY
    }));
  });
    }

  function spawnRogyBossSquad(side, minX, maxX) {
    // 5 ROGY distribuidos por el campo de ROGER con rangos de velocidad individuales
    const count = ROGY_SPEED_PROFILES.length;
    const usableSpan = Math.max(120, (maxX - minX) - ROGY_PADDLE_WIDTH);
    const stepX = usableSpan / (count - 1);
    const minY = 8;
    const maxY = LOGICAL_HEIGHT - 8;

    ROGY_SPEED_PROFILES.forEach((cfg, i) => {
      const initialSpeed = cfg.minSpeed + Math.random() * (cfg.maxSpeed - cfg.minSpeed);
      activePaddles.push(createPaddle({
        id: `${side}_rogy_boss_${i}`,
        team: side,
        control: 'rogy',
        name: 'ROGY',
        x: minX + stepX * i,
        y: cfg.y,
        width: ROGY_PADDLE_WIDTH,
        height: ROGY_PADDLE_HEIGHT,
        color: ROGY_COMPANION_COLOR,
        hasRogerSkin: true,
        isRogy: true,
        rogyVy: initialSpeed * cfg.dir,
        rogyMinSpeed: cfg.minSpeed,
        rogyMaxSpeed: cfg.maxSpeed,
        rogyMinY: minY,
        rogyMaxY: maxY
      }));
    });
  }

  function buildMatchPaddles() {
    enforceLurkOwnership();
    activePaddles = [];
    const mode = settings.mode;
    const diff = settings.difficulty;
    const humanH = HUMAN_PADDLE_SIZES[diff] || 118;
    const p1LurkActive = Boolean(settings.p1LurkSkin && hasPlayerDefeatedLurk(settings.p1Name));
    const p2LurkActive = Boolean(settings.p2LurkSkin && hasPlayerDefeatedLurk(settings.p2Name));
    const p1RogerActive = Boolean(settings.p1RogerSkin && hasPlayerDefeatedRoger(settings.p1Name));
    const p2RogerActive = Boolean(settings.p2RogerSkin && hasPlayerDefeatedRoger(settings.p2Name));

    if (mode === '1p') {
      activePaddles.push(createPaddle({
        id: 'left_p1',
        team: 'left',
        control: 'p1',
        name: settings.p1Name,
        x: 34,
        height: humanH,
        color: settings.p1Color,
        hasLurkSkin: p1LurkActive,
        hasRogerSkin: p1RogerActive
      }));

      if (diff === 'impossible') {
        activePaddles.push(createPaddle({
          id: 'right_lurk',
          team: 'right',
          control: 'ai',
          name: 'LURK',
          x: LOGICAL_WIDTH - 52,
          width: LURK_PADDLE_WIDTH,
          height: LURK_PADDLE_HEIGHT,
          color: LURK_BOSS_COLOR,
          isLurk: true,
          hasLurkSkin: true,
          aiDiff: 'lurk'
        }));
      } else if (diff === 'roger') {
      activePaddles.push(createPaddle({
        id: 'right_roger',
        team: 'right',
        control: 'ai',
        name: 'ROGER',
        x: LOGICAL_WIDTH - 56,
        width: ROGER_PADDLE_WIDTH,
        height: ROGER_PADDLE_HEIGHT,
        color: ROGER_BOSS_COLOR,
        isRoger: true,
        hasRogerSkin: true,
        aiDiff: 'roger'
      }));
      spawnRogyBossSquad('right', LOGICAL_WIDTH / 2 + 25, LOGICAL_WIDTH - 68);
    } else {
        const aiHeight1P = diff === 'hard' ? humanH + 22 : humanH;
        activePaddles.push(createPaddle({
          id: 'right_ai',
          team: 'right',
          control: 'ai',
          name: `IA ${AI_PROFILES[diff].label.toUpperCase()}`,
          x: LOGICAL_WIDTH - 48,
          height: aiHeight1P,
          color: AI_FIXED_COLOR,
          aiDiff: diff
        }));
      }
    } else if (mode === '2p_coop') {
      activePaddles.push(createPaddle({
        id: 'left_p1',
        team: 'left',
        control: 'p1',
        name: settings.p1Name,
        x: 279,
        height: humanH,
        color: settings.p1Color,
        hasLurkSkin: p1LurkActive,
        hasRogerSkin: p1RogerActive,
        slotIndex: 0,
        teamSize: 2
      }));
      activePaddles.push(createPaddle({
        id: 'left_p2',
        team: 'left',
        control: 'p2',
        name: settings.p2Name,
        x: 24,
        height: humanH,
        color: settings.p2Color,
        hasLurkSkin: p2LurkActive,
        hasRogerSkin: p2RogerActive,
        slotIndex: 1,
        teamSize: 2
      }));
      const aiHeightCoop = diff === 'hard' ? humanH + 32 : humanH + 14;
      activePaddles.push(createPaddle({
        id: 'right_ai',
        team: 'right',
        control: 'ai',
        name: `IA ${AI_PROFILES[diff].label.toUpperCase()}`,
        x: LOGICAL_WIDTH - 48,
        height: aiHeightCoop,
        color: AI_FIXED_COLOR,
        aiDiff: diff
      }));
    } else if (mode === '2p') {
      activePaddles.push(createPaddle({
        id: 'left_p1',
        team: 'left',
        control: 'p1',
        name: settings.p1Name,
        x: 34,
        height: 118,
        color: settings.p1Color,
        hasLurkSkin: p1LurkActive,
        hasRogerSkin: p1RogerActive
      }));
      activePaddles.push(createPaddle({
        id: 'right_p2',
        team: 'right',
        control: 'p2',
        name: settings.p2Name,
        x: LOGICAL_WIDTH - 48,
        height: 118,
        color: settings.p2Color,
        hasLurkSkin: p2LurkActive,
        hasRogerSkin: p2RogerActive
      }));
    } else {
      // Modo Personalizado (con separación garantizada para hasta 3 ROGERs por equipo)
      sanitizeCustomMatchConfig();
      const cm = settings.customMatch;
      const leftXPositions = [116, 72, 28];
      const rightXPositions = [LOGICAL_WIDTH - 137, LOGICAL_WIDTH - 93, LOGICAL_WIDTH - 49];

      const buildTeam = (teamArr, side) => {
        const xList = side === 'left'
          ? leftXPositions.slice(3 - teamArr.length)
          : rightXPositions.slice(3 - teamArr.length);
        const totalRogersInTeam = teamArr.filter((s) => s.type === 'roger').length;
        let rogerOrdinal = 0;

        teamArr.forEach((slot, idx) => {
          const xPos = xList[idx];
          if (slot.type === 'p1') {
            activePaddles.push(createPaddle({
              id: `${side}_p1_${idx}`,
              team: side,
              control: 'p1',
              name: settings.p1Name,
              x: xPos,
              height: 110,
              color: settings.p1Color,
              hasLurkSkin: p1LurkActive,
              hasRogerSkin: p1RogerActive,
              slotIndex: idx,
              teamSize: teamArr.length
            }));
          } else if (slot.type === 'p2') {
            activePaddles.push(createPaddle({
              id: `${side}_p2_${idx}`,
              team: side,
              control: 'p2',
              name: settings.p2Name,
              x: xPos,
              height: 110,
              color: settings.p2Color,
              hasLurkSkin: p2LurkActive,
              hasRogerSkin: p2RogerActive,
              slotIndex: idx,
              teamSize: teamArr.length
            }));
          } else if (slot.type === 'lurk') {
            activePaddles.push(createPaddle({
              id: `${side}_lurk_${idx}`,
              team: side,
              control: 'ai',
              name: 'LURK',
              x: xPos,
              width: LURK_PADDLE_WIDTH,
              height: LURK_PADDLE_HEIGHT,
              color: LURK_BOSS_COLOR,
              isLurk: true,
              hasLurkSkin: true,
              aiDiff: 'lurk',
              slotIndex: idx,
              teamSize: teamArr.length
            }));
          }
           else if (slot.type === 'roger') {
          activePaddles.push(createPaddle({
            id: `${side}_roger_${idx}`,
            team: side,
            control: 'ai',
            name: 'ROGER',
            x: xPos,
            width: ROGER_PADDLE_WIDTH,
            height: ROGER_PADDLE_HEIGHT,
            color: ROGER_BOSS_COLOR,
            isRoger: true,
            hasRogerSkin: true,
            aiDiff: 'roger',
            slotIndex: idx,
            teamSize: teamArr.length
          }));
          const frontSlot = teamArr[0];
          const frontWidth = frontSlot.type === 'roger'
            ? ROGER_PADDLE_WIDTH
            : (frontSlot.type === 'lurk' ? LURK_PADDLE_WIDTH : 14);
          const patrolMinX = side === 'left'
            ? (xList[0] + frontWidth + 12)
            : (LOGICAL_WIDTH / 2 + 25);
          const patrolMaxX = side === 'left'
            ? (LOGICAL_WIDTH / 2 - 25)
            : (xList[0] - 12);
          spawnRogySquadForCustom(side, rogerOrdinal, totalRogersInTeam, patrolMinX, patrolMaxX);
          rogerOrdinal += 1;
        } else {
            const diffColors = { easy: '#38bdf8', normal: '#f472b6', hard: '#ff007f' };
            activePaddles.push(createPaddle({
              id: `${side}_ai_${idx}`,
              team: side,
              control: 'ai',
              name: `IA ${AI_PROFILES[slot.diff].label.toUpperCase()}`,
              x: xPos,
              height: 110,
              color: side === 'right' && teamArr.length === 1 ? AI_FIXED_COLOR : diffColors[slot.diff],
              aiDiff: slot.diff,
              slotIndex: idx,
              teamSize: teamArr.length
            }));
          }
        });
      };

      buildTeam(cm.leftTeam, 'left');
      buildTeam(cm.rightTeam, 'right');
    }
          return activePaddles;
  }



  return buildMatchPaddles;
}
