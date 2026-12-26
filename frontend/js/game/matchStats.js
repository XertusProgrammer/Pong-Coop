import { recordMatchBucket } from '../../../shared/game/matchStats.js';
import { COIN_REWARDS } from '../../../shared/game/constants.js';

export function resolveLocalMatchFinish({
  leftWon,
  matchConfig,
  settings,
  usedDebugInCurrentMatch,
  debugMode,
  p1VictorySound = 'default',
  p2VictorySound = 'default'
}) {
  const matchUsedDebug = Boolean(usedDebugInCurrentMatch || debugMode);

  let title;
  let titleColor;
  if (matchConfig.isSpectator) {
    title = leftWon ? '¡GANA EQUIPO IZQUIERDO!' : '¡GANA EQUIPO DERECHO!';
    titleColor = leftWon ? '#00f3ff' : '#ff007f';
  } else if (matchConfig.isBossMatch && matchConfig.difficulty === 'roger') {
    title = leftWon ? '👾 ¡HAS DERROTADO A ROGER!' : '💀 ROGER TE HA SUPERADO';
    titleColor = leftWon ? '#e879f9' : '#a855f7';
  } else if (matchConfig.isBossMatch) {
    title = leftWon ? '👑 ¡HAS DERROTADO A LURK!' : '💀 LURK TE HA DESTRUIDO';
    titleColor = leftWon ? '#fbbf24' : '#ff1e2d';
  } else if (matchConfig.mode === '2p') {
    title = leftWon ? `¡GANA ${settings.p1Name}!` : `¡GANA ${settings.p2Name}!`;
    titleColor = leftWon ? settings.p1Color : settings.p2Color;
  } else {
    title = leftWon ? '¡VICTORIA!' : 'DERROTA';
    titleColor = leftWon ? '#39ff14' : '#ff007f';
  }

  let winningControls = [];
  if (matchConfig.mode === 'custom') {
    const customMatch = matchConfig.customMatch || settings.customMatch;
    const teamKey = leftWon ? 'leftTeam' : 'rightTeam';
    winningControls = (customMatch[teamKey] || [])
      .map((slot) => slot.type)
      .filter((control) => control === 'p1' || control === 'p2');
  } else if (matchConfig.mode === '2p_coop') {
    winningControls = leftWon ? ['p1', 'p2'] : [];
  } else if (matchConfig.mode === '2p') {
    winningControls = leftWon ? ['p1'] : ['p2'];
  } else {
    winningControls = leftWon ? ['p1'] : [];
  }

  const control = winningControls.includes(matchConfig.lastHitterControl)
    ? matchConfig.lastHitterControl
    : winningControls[0];
  const didWin = Boolean(control);
  const soundId = control === 'p1'
    ? p1VictorySound
    : control === 'p2'
      ? p2VictorySound
      : 'default';
  const equipmentUnlockedMessage = leftWon && matchConfig.isBossMatch && !matchUsedDebug
    ? matchConfig.difficulty === 'roger'
      ? '🆕 ¡NUEVO EQUIPAMIENTO DESBLOQUEADO! Skin y colores exclusivos de ROGER y ROGY.'
      : '🆕 ¡NUEVO EQUIPAMIENTO DESBLOQUEADO! Skin y color exclusivo de LURK.'
    : '';

  return {
    matchUsedDebug,
    shouldRecordStats: !matchUsedDebug && !matchConfig.isSpectator,
    title,
    titleColor,
    equipmentUnlockedMessage,
    leftScoreLabel: matchConfig.isBossMatch
      ? String(matchConfig.leftScore)
      : String(matchConfig.leftScore),
    rightScoreLabel: matchConfig.isBossMatch
      ? `${Math.max(0, 3 - matchConfig.rightScore)} ❤️`
      : String(matchConfig.rightScore),
    didWin,
    soundId,
    rightScoreColor: matchConfig.isBossMatch
      ? (matchConfig.difficulty === 'roger' ? '#a855f7' : '#dc143c')
      : '#ff007f'
  };
}

export function applyMatchStats({
  statsDB,
  settings,
  matchConfig,
  leftWon,
  usedDebug,
  debugMode,
  ensurePlayerProfile
}) {
  if (usedDebug || debugMode || matchConfig.isSpectator) return false;

  const p1Prof = ensurePlayerProfile(settings.p1Name, settings.p1Color);

  if (matchConfig.mode === '1p') {
    const sub = matchConfig.difficulty;
    recordMatchBucket(p1Prof.modes['1p'][sub], leftWon, matchConfig.leftScore, matchConfig.rightScore, matchConfig.maxRally);

    if (leftWon) {
      p1Prof.gold += COIN_REWARDS[sub] || 0;
      if (sub === 'easy') {
        p1Prof.unlockedNormal = true;
      } else if (sub === 'normal') {
        p1Prof.unlockedHard = true;
      } else if (sub === 'impossible') {
        p1Prof.lurkStatus = 'legit';
        p1Prof.lurkUnlocked = true;
      } else if (sub === 'roger') {
        p1Prof.rogerStatus = 'legit';
        p1Prof.rogerUnlocked = true;
      }
    }
  } else if (matchConfig.mode === '2p_coop') {
    const p2Prof = ensurePlayerProfile(settings.p2Name, settings.p2Color);
    recordMatchBucket(p1Prof.modes['2p_coop'], leftWon, matchConfig.leftScore, matchConfig.rightScore, matchConfig.maxRally);
    recordMatchBucket(p2Prof.modes['2p_coop'], leftWon, matchConfig.leftScore, matchConfig.rightScore, matchConfig.maxRally);

    if (leftWon) {
      const reward = COIN_REWARDS[matchConfig.difficulty] || 0;
      p1Prof.gold += reward;
      p2Prof.gold += reward;
      if (matchConfig.difficulty === 'easy') {
        p1Prof.unlockedNormal = true;
        p2Prof.unlockedNormal = true;
      } else if (matchConfig.difficulty === 'normal') {
        p1Prof.unlockedHard = true;
        p2Prof.unlockedHard = true;
      }
    }
  } else if (matchConfig.mode === '2p') {
    const p2Prof = ensurePlayerProfile(settings.p2Name, settings.p2Color);
    recordMatchBucket(p1Prof.modes['2p'], leftWon, matchConfig.leftScore, matchConfig.rightScore, matchConfig.maxRally);
    recordMatchBucket(p2Prof.modes['2p'], !leftWon, matchConfig.rightScore, matchConfig.leftScore, matchConfig.maxRally);
  } else if (matchConfig.mode === 'custom') {
    const p1SlotLeft = settings.customMatch.leftTeam.some((slot) => slot.type === 'p1');
    const p1SlotRight = settings.customMatch.rightTeam.some((slot) => slot.type === 'p1');
    if (p1SlotLeft || p1SlotRight) {
      const p1Won = p1SlotLeft ? leftWon : !leftWon;
      const goalsFor = p1SlotLeft ? matchConfig.leftScore : matchConfig.rightScore;
      const goalsAgainst = p1SlotLeft ? matchConfig.rightScore : matchConfig.leftScore;
      recordMatchBucket(p1Prof.modes.custom, p1Won, goalsFor, goalsAgainst, matchConfig.maxRally);
    }

    const p2SlotLeft = settings.customMatch.leftTeam.some((slot) => slot.type === 'p2');
    const p2SlotRight = settings.customMatch.rightTeam.some((slot) => slot.type === 'p2');
    if (p2SlotLeft || p2SlotRight) {
      const p2Prof = ensurePlayerProfile(settings.p2Name, settings.p2Color);
      const p2Won = p2SlotLeft ? leftWon : !leftWon;
      const goalsFor = p2SlotLeft ? matchConfig.leftScore : matchConfig.rightScore;
      const goalsAgainst = p2SlotLeft ? matchConfig.rightScore : matchConfig.leftScore;
      recordMatchBucket(p2Prof.modes.custom, p2Won, goalsFor, goalsAgainst, matchConfig.maxRally);
    }
  }

  return true;
}
