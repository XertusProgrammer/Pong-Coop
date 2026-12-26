import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPlayerGold,
  ensurePlayerProfile,
  ensureUniqueFriendCodes,
  enforceProfileOwnership,
  getProfileSoundPreference,
  isDifficultyUnlocked,
  normalizeArenaBorderColor,
  spendPlayerGold
} from '../../../frontend/js/profiles/profileRules.js';

test('profile sound lookup normalizes profile names and falls back for missing preferences', () => {
  const statsDB = {
    PLAYER: { goalSound: 'laser', victorySound: 'fanfare' }
  };

  assert.equal(getProfileSoundPreference(statsDB, ' player ', 'goalSound'), 'laser');
  assert.equal(getProfileSoundPreference(statsDB, 'PLAYER', 'victorySound'), 'fanfare');
  assert.equal(getProfileSoundPreference(statsDB, 'missing', 'goalSound'), 'default');
  assert.equal(getProfileSoundPreference(statsDB, 'PLAYER', 'unknown'), 'default');
});

test('profile helpers normalize arena borders and friend codes without mutating input', () => {
  const options = [
    { color: '#00f3ff', unlocked: true },
    { color: '#ff0000', unlocked: false }
  ];
  assert.equal(normalizeArenaBorderColor('#ff0000', options), '#00f3ff');
  assert.equal(normalizeArenaBorderColor('#00f3ff', options), '#00f3ff');

  const profiles = {
    ALPHA: { friendCode: 'PONG-AAAA-AAAA', friendCodeIssued: true },
    BETA: { friendCode: '', friendCodeIssued: false },
    GAMMA: { friendCode: ' pong-wxyz-2345 ', friendCodeIssued: true }
  };
  const originalBeta = profiles.BETA;
  const bytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);
  const result = ensureUniqueFriendCodes(profiles, () => bytes);

  assert.equal(result.changed, true);
  assert.equal(result.profiles.BETA.friendCode, 'PONG-ABCD-EFGH');
  assert.equal(result.profiles.BETA.friendCodeIssued, true);
  assert.equal(result.profiles.GAMMA.friendCode, 'PONG-WXYZ-2345');
  assert.equal(profiles.BETA, originalBeta);
  assert.equal(profiles.BETA.friendCode, '');
  assert.equal(profiles.GAMMA.friendCode, ' pong-wxyz-2345 ');
});

test('new profiles receive default progression, balance and mode statistics', () => {
  const statsDB = {};
  const profile = ensurePlayerProfile(statsDB, '  player one ', '#39ff14');

  assert.equal(profile.name, 'PLAYER ONE');
  assert.equal(profile.color, '#39ff14');
  assert.equal(profile.gold, 0);
  assert.equal(profile.modes['1p'].easy.played, 0);
  assert.equal(profile.modes.custom.bestRally, 0);
});

test('profile normalization repairs legacy values and keeps locked boss cosmetics unavailable', () => {
  const statsDB = {
    PLAYER: {
      name: 'player',
      color: '#dc143c',
      gold: 'invalid',
      lurkStatus: 'none',
      lurkSkin: true,
      rogerStatus: 'none',
      rogerSkin: true,
      age: 2,
      modes: {}
    }
  };

  const profile = ensurePlayerProfile(statsDB, 'player');

  assert.equal(profile.gold, 0);
  assert.equal(profile.color, '#00f3ff');
  assert.equal(profile.lurkSkin, false);
  assert.equal(profile.rogerSkin, false);
  assert.equal(profile.age, null);
  assert.equal(profile.modes['1p'].hard.played, 0);
  assert.equal(profile.modes['2p_coop'].played, 0);
});

test('gold updates are clamped and difficulty unlocks follow profile progression', () => {
  const statsDB = {};
  const profile = ensurePlayerProfile(statsDB, 'PLAYER');
  const settings = { mode: '1p', p1Name: 'PLAYER', p2Name: 'OTHER' };

  assert.equal(addPlayerGold(statsDB, 'PLAYER', 12.8), 12);
  assert.equal(addPlayerGold(statsDB, 'PLAYER', -40), 0);
  assert.equal(isDifficultyUnlocked(statsDB, 'normal', settings), false);

  profile.unlockedNormal = true;
  assert.equal(isDifficultyUnlocked(statsDB, 'normal', settings), true);
});

test('boss challenge costs are deducted only when the profile can afford them', () => {
  const statsDB = {};
  addPlayerGold(statsDB, 'PLAYER', 10);

  assert.equal(spendPlayerGold(statsDB, 'PLAYER', 6), true);
  assert.equal(statsDB.PLAYER.gold, 4);
  assert.equal(spendPlayerGold(statsDB, 'PLAYER', 10), false);
  assert.equal(statsDB.PLAYER.gold, 4);
  assert.equal(spendPlayerGold(statsDB, 'PLAYER', 0), false);
  assert.equal(statsDB.PLAYER.gold, 4);
});

test('ownership enforcement removes locked skins and restricted colors', () => {
  const statsDB = {};
  const settings = {
    p1Name: 'PLAYER ONE',
    p2Name: 'PLAYER TWO',
    p1LurkSkin: true,
    p1RogerSkin: false,
    p1Color: '#dc143c',
    p2LurkSkin: false,
    p2RogerSkin: false,
    p2Color: '#00f3ff'
  };

  assert.equal(enforceProfileOwnership(statsDB, settings), true);
  assert.equal(settings.p1LurkSkin, false);
  assert.equal(settings.p1Color, '#00f3ff');
  assert.equal(settings.p2Color, '#00f3ff');
});
