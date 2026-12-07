export function createEmptyStatsBucket() {
  return {
    played: 0,
    wins: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    bestRally: 0
  };
}

export function getOrCreateStatsBucket(modes, mode) {
  if (!modes[mode] || typeof modes[mode].played !== 'number') {
    modes[mode] = createEmptyStatsBucket();
  }
  return modes[mode];
}

export function recordMatchBucket(bucket, didWin, goalsFor, goalsAgainst, maxRally, online = false) {
  bucket.played += 1;
  if (didWin) bucket.wins += 1;
  else bucket.losses += 1;
  bucket.goalsFor += goalsFor;
  bucket.goalsAgainst += goalsAgainst;
  if (online) {
    bucket.bestRally = Math.max(bucket.bestRally || 0, maxRally);
  } else if (maxRally > bucket.bestRally) {
    bucket.bestRally = maxRally;
  }
}
