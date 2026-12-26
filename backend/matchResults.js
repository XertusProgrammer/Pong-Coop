import { getOrCreateStatsBucket, recordMatchBucket } from '../shared/game/matchStats.js';
import { COIN_REWARDS } from '../shared/game/constants.js';

export function updatePlayerOnlineMatchStats(data, room, result, index) {
  if (room.debugUsed) return data;
  const player = room.players[index];
  if (!player) return data;
  const modeKey = room.mode === 'coop' ? '2p_coop' : room.mode === 'custom' ? 'custom' : '2p';
  if (room.mode === 'custom') {
    if (room.customMatch.spectator) return data;
    const playerType = index === 0 ? 'p1' : 'p2';
    const left = room.customMatch.leftTeam.some((slot) => slot.type === playerType);
    const right = room.customMatch.rightTeam.some((slot) => slot.type === playerType);
    if (!left && !right) return data;
    const record = data.statsDB?.[player.profile.name.toUpperCase()];
    if (!record) return data;
    if (!record.modes) record.modes = {};
    const bucket = getOrCreateStatsBucket(record.modes, modeKey);
    const won = result.winner === (left ? 'left' : 'right');
    recordMatchBucket(bucket, won, left ? result.leftScore : result.rightScore,
      left ? result.rightScore : result.leftScore, result.maxRally, true);
    return data;
  }

  const record = data.statsDB?.[player.profile.name.toUpperCase()];
  if (!record) return data;
  if (!record.modes) record.modes = {};
  const bucket = getOrCreateStatsBucket(record.modes, modeKey);
  const won = room.mode === 'coop' ? result.winner === 'left' : result.winner === (index === 0 ? 'left' : 'right');
  const goalsFor = index === 0 ? result.leftScore : (room.mode === 'coop' ? result.leftScore : result.rightScore);
  const goalsAgainst = index === 0 ? result.rightScore : (room.mode === 'coop' ? result.rightScore : result.leftScore);
  recordMatchBucket(bucket, won, goalsFor, goalsAgainst, result.maxRally, true);
  if (room.mode === 'coop' && won) {
    const reward = COIN_REWARDS[room.difficulty] || 0;
    record.gold = Math.max(0, Math.floor((Number.isFinite(record.gold) ? record.gold : 0) + reward));
    if (room.difficulty === 'easy') record.unlockedNormal = true;
    if (room.difficulty === 'normal') record.unlockedHard = true;
  }
  return data;
}

export function updateOnlineMatchStats(data, room, result) {
  room.players.forEach((player, index) => updatePlayerOnlineMatchStats(data, room, result, index));
  return data;
}
