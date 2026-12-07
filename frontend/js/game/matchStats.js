import { recordMatchBucket } from '../../../shared/game/matchStats.js';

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
