import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMatchStats, resolveLocalMatchFinish } from '../../../frontend/js/game/matchStats.js';

test('local finish resolves player and debug outcomes', () => {
  const settings = { p1Name: 'P1', p2Name: 'P2', p1Color: '#00f3ff', p2Color: '#ff007f', customMatch: {} };
  const baseMatch = { mode: '2p', isSpectator: false, isBossMatch: false, leftScore: 5, rightScore: 3, lastHitterControl: 'p1' };

  const p1Result = resolveLocalMatchFinish({
    leftWon: true,
    matchConfig: baseMatch,
    settings,
    usedDebugInCurrentMatch: false,
    debugMode: false,
    p1VictorySound: 'p1-victory',
    p2VictorySound: 'p2-victory'
  });
  assert.equal(p1Result.title, '¡GANA P1!');
  assert.equal(p1Result.didWin, true);
  assert.equal(p1Result.soundId, 'p1-victory');
  assert.equal(p1Result.shouldRecordStats, true);

  const p2Result = resolveLocalMatchFinish({
    leftWon: false,
    matchConfig: { ...baseMatch, lastHitterControl: 'p2' },
    settings,
    usedDebugInCurrentMatch: false,
    debugMode: false,
    p1VictorySound: 'p1-victory',
    p2VictorySound: 'p2-victory'
  });
  assert.equal(p2Result.title, '¡GANA P2!');
  assert.equal(p2Result.soundId, 'p2-victory');

  const debugResult = resolveLocalMatchFinish({
    leftWon: true,
    matchConfig: baseMatch,
    settings,
    usedDebugInCurrentMatch: true,
    debugMode: false
  });
  assert.equal(debugResult.matchUsedDebug, true);
  assert.equal(debugResult.shouldRecordStats, false);

  const aiResult = resolveLocalMatchFinish({
    leftWon: false,
    matchConfig: { ...baseMatch, mode: '1p', lastHitterControl: null },
    settings,
    usedDebugInCurrentMatch: false,
    debugMode: false
  });
  assert.equal(aiResult.title, 'DERROTA');
  assert.equal(aiResult.didWin, false);
  assert.equal(aiResult.soundId, 'default');
});

function createProfile(name) {
  const bucket = () => ({ played: 0, wins: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, bestRally: 0 });
  return {
    name,
    unlockedNormal: false,
    unlockedHard: false,
    lurkStatus: 'none',
    lurkUnlocked: false,
    rogerStatus: 'none',
    rogerUnlocked: false,
    modes: {
      '1p': {
        easy: bucket(),
        normal: bucket(),
        hard: bucket(),
        impossible: bucket(),
        roger: bucket()
      },
      '2p_coop': bucket(),
      '2p': bucket(),
      custom: bucket()
    }
  };
}

function runMatch({ difficulty, leftWon, usedDebug = false, debugMode = false, spectator = false }) {
  const profile = createProfile('TESTER');
  const statsDB = { TESTER: profile };
  let ensureCalls = 0;
  const recorded = applyMatchStats({
    statsDB,
    settings: { mode: '1p', difficulty, p1Name: 'TESTER', p1Color: '#00f3ff' },
    matchConfig: {
      mode: '1p',
      difficulty,
      isSpectator: spectator,
      leftScore: leftWon ? 5 : 2,
      rightScore: leftWon ? 2 : 5,
      maxRally: 11
    },
    leftWon,
    usedDebug,
    debugMode,
    ensurePlayerProfile(name) {
      ensureCalls += 1;
      return statsDB[name];
    }
  });
  return { profile, recorded, ensureCalls };
}

function runLocalMatch({ mode, difficulty = 'easy', leftWon, customMatch }) {
  const statsDB = {
    TESTER: createProfile('TESTER'),
    PARTNER: createProfile('PARTNER')
  };
  const ensuredProfiles = [];
  const recorded = applyMatchStats({
    statsDB,
    settings: {
      p1Name: 'TESTER',
      p1Color: '#00f3ff',
      p2Name: 'PARTNER',
      p2Color: '#39ff14',
      customMatch
    },
    matchConfig: {
      mode,
      difficulty,
      isSpectator: false,
      leftScore: 5,
      rightScore: 2,
      maxRally: 11
    },
    leftWon,
    usedDebug: false,
    debugMode: false,
    ensurePlayerProfile(name) {
      ensuredProfiles.push(name);
      return statsDB[name];
    }
  });
  return { statsDB, recorded, ensuredProfiles };
}

test('single-player wins unlock only the next earned difficulty or boss', async (t) => {
  const cases = [
    { difficulty: 'easy', unlocked: 'unlockedNormal' },
    { difficulty: 'normal', unlocked: 'unlockedHard' },
    { difficulty: 'impossible', unlocked: 'lurkUnlocked', status: 'lurkStatus' },
    { difficulty: 'roger', unlocked: 'rogerUnlocked', status: 'rogerStatus' }
  ];

  for (const { difficulty, unlocked, status } of cases) {
    await t.test(`${difficulty} victory updates its bucket and progression`, () => {
      const { profile, recorded, ensureCalls } = runMatch({ difficulty, leftWon: true });

      assert.equal(recorded, true);
      assert.equal(ensureCalls, 1);
      assert.equal(profile.modes['1p'][difficulty].played, 1);
      assert.equal(profile.modes['1p'][difficulty].wins, 1);
      assert.equal(profile.modes['1p'][difficulty].goalsFor, 5);
      assert.equal(profile.modes['1p'][difficulty].goalsAgainst, 2);
      assert.equal(profile.modes['1p'][difficulty].bestRally, 11);
      assert.equal(profile[unlocked], true);
      if (status) assert.equal(profile[status], 'legit');
    });
  }
});

test('single-player losses record results but grant no progression', () => {
  const { profile, recorded } = runMatch({ difficulty: 'easy', leftWon: false });

  assert.equal(recorded, true);
  assert.deepEqual(profile.modes['1p'].easy, {
    played: 1,
    wins: 0,
    losses: 1,
    goalsFor: 2,
    goalsAgainst: 5,
    bestRally: 11
  });
  assert.equal(profile.unlockedNormal, false);
  assert.equal(profile.unlockedHard, false);
});

test('debugged and spectator matches do not create or change single-player stats', () => {
  for (const options of [
    { difficulty: 'easy', leftWon: true, usedDebug: true },
    { difficulty: 'normal', leftWon: true, debugMode: true },
    { difficulty: 'roger', leftWon: true, spectator: true }
  ]) {
    const { profile, recorded, ensureCalls } = runMatch(options);

    assert.equal(recorded, false);
    assert.equal(ensureCalls, 0);
    assert.equal(profile.modes['1p'][options.difficulty].played, 0);
    assert.equal(profile.unlockedNormal, false);
    assert.equal(profile.unlockedHard, false);
    assert.equal(profile.lurkUnlocked, false);
    assert.equal(profile.rogerUnlocked, false);
  }
});

test('local coop results update both profiles and unlock difficulty only on victory', () => {
  const victory = runLocalMatch({ mode: '2p_coop', difficulty: 'easy', leftWon: true });

  assert.equal(victory.recorded, true);
  assert.deepEqual(victory.ensuredProfiles, ['TESTER', 'PARTNER']);
  for (const profile of Object.values(victory.statsDB)) {
    assert.deepEqual(profile.modes['2p_coop'], {
      played: 1, wins: 1, losses: 0, goalsFor: 5, goalsAgainst: 2, bestRally: 11
    });
    assert.equal(profile.unlockedNormal, true);
  }

  const defeat = runLocalMatch({ mode: '2p_coop', difficulty: 'normal', leftWon: false });
  for (const profile of Object.values(defeat.statsDB)) {
    assert.equal(profile.modes['2p_coop'].losses, 1);
    assert.equal(profile.unlockedHard, false);
  }
});

test('local 1v1 results record opposite outcomes and score perspectives', () => {
  const { statsDB, recorded } = runLocalMatch({ mode: '2p', leftWon: true });

  assert.equal(recorded, true);
  assert.deepEqual(statsDB.TESTER.modes['2p'], {
    played: 1, wins: 1, losses: 0, goalsFor: 5, goalsAgainst: 2, bestRally: 11
  });
  assert.deepEqual(statsDB.PARTNER.modes['2p'], {
    played: 1, wins: 0, losses: 1, goalsFor: 2, goalsAgainst: 5, bestRally: 11
  });
});

test('local custom results follow each player assigned to the opposite team', () => {
  const { statsDB, ensuredProfiles } = runLocalMatch({
    mode: 'custom',
    leftWon: false,
    customMatch: {
      spectator: false,
      leftTeam: [{ type: 'p2', diff: 'easy' }],
      rightTeam: [{ type: 'p1', diff: 'easy' }]
    }
  });

  assert.deepEqual(ensuredProfiles, ['TESTER', 'PARTNER']);
  assert.deepEqual(statsDB.TESTER.modes.custom, {
    played: 1, wins: 1, losses: 0, goalsFor: 2, goalsAgainst: 5, bestRally: 11
  });
  assert.deepEqual(statsDB.PARTNER.modes.custom, {
    played: 1, wins: 0, losses: 1, goalsFor: 5, goalsAgainst: 2, bestRally: 11
  });
});
