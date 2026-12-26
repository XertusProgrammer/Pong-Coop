import {
  COLOR_PALETTE,
  LURK_BOSS_COLOR,
  ROGER_BOSS_COLOR,
  ROGY_COMPANION_COLOR
} from '../../../shared/game/constants.js';
import { FRIEND_CODE_PATTERN, generateFriendCode, normalizeFriendCode } from '../../../shared/friendCodes.js';
import { createEmptyStatsBucket } from '../../../shared/game/matchStats.js';

export function normalizeArenaBorderColor(color, options) {
  return options.find((option) => option.unlocked && option.color === color)?.color
    || options[0].color;
}

export function ensureUniqueFriendCodes(profiles, getRandomBytes) {
  const normalizedProfiles = { ...(profiles || {}) };
  const usedCodes = new Set();
  let changed = false;

  Object.entries(profiles || {}).forEach(([name, profile]) => {
    if (!profile || typeof profile !== 'object') return;

    const friendCode = normalizeFriendCode(profile.friendCode);
    if (!profile.friendCodeIssued || !FRIEND_CODE_PATTERN.test(friendCode) || usedCodes.has(friendCode)) {
      normalizedProfiles[name] = {
        ...profile,
        friendCode: generateFriendCode(usedCodes, getRandomBytes),
        friendCodeIssued: true
      };
      changed = true;
    } else if (profile.friendCode !== friendCode) {
      normalizedProfiles[name] = { ...profile, friendCode };
      changed = true;
    }
    usedCodes.add(normalizedProfiles[name].friendCode);
  });

  return { profiles: normalizedProfiles, changed };
}

export function getProfileSoundPreference(statsDB, profileName, preference) {
  const key = (profileName || '').trim().toUpperCase();
  return key && statsDB[key] && typeof statsDB[key][preference] === 'string'
    ? statsDB[key][preference]
    : 'default';
}

export function isRestrictedBossColor(hex) {
  const lower = (hex || '').toLowerCase();
  return lower === LURK_BOSS_COLOR.toLowerCase() ||
    lower === ROGER_BOSS_COLOR.toLowerCase() ||
    lower === ROGY_COMPANION_COLOR.toLowerCase();
}

export function getDefaultAvailableColor(preferredHex, forbiddenHex) {
  const forbidden = (forbiddenHex || '').toLowerCase();
  if (preferredHex &&
      preferredHex.toLowerCase() !== forbidden &&
      !isRestrictedBossColor(preferredHex)) {
    return preferredHex;
  }
  const found = COLOR_PALETTE.find((color) => color.hex.toLowerCase() !== forbidden);
  return found ? found.hex : COLOR_PALETTE[0].hex;
}

export function canProfileUseColor(profile, hex) {
  const lower = (hex || '').toLowerCase();
  if (lower === LURK_BOSS_COLOR.toLowerCase()) return Boolean(profile && profile.lurkUnlocked);
  if (lower === ROGER_BOSS_COLOR.toLowerCase() || lower === ROGY_COMPANION_COLOR.toLowerCase()) {
    return Boolean(profile && profile.rogerUnlocked);
  }
  return true;
}

export function ensurePlayerProfile(statsDB, playerName, playerColor) {
  const cleanName = (playerName || '').trim().toUpperCase() || 'JUGADOR 1';
  if (!statsDB[cleanName]) {
    const safeColor = (playerColor && !isRestrictedBossColor(playerColor))
      ? playerColor
      : '#00f3ff';
    statsDB[cleanName] = {
      name: cleanName,
      color: safeColor,
      gold: 0,
      lurkStatus: 'none',
      lurkUnlocked: false,
      lurkSkin: false,
      rogerStatus: 'none',
      rogerUnlocked: false,
      rogerSkin: false,
      age: null,
      description: '',
      friendCode: '',
      friendCodeIssued: false,
      avatar: '',
      unlockedNormal: false,
      unlockedHard: false,
      modes: {
        '1p': {
          easy: createEmptyStatsBucket(),
          normal: createEmptyStatsBucket(),
          hard: createEmptyStatsBucket(),
          impossible: createEmptyStatsBucket(),
          roger: createEmptyStatsBucket()
        },
        '2p_coop': createEmptyStatsBucket(),
        '2p': createEmptyStatsBucket(),
        custom: createEmptyStatsBucket()
      }
    };
  } else {
    const profile = statsDB[cleanName];
    profile.name = cleanName;
    if (typeof profile.gold !== 'number' || Number.isNaN(profile.gold)) profile.gold = 0;
    if (typeof profile.lurkUnlocked !== 'boolean') profile.lurkUnlocked = profile.lurkStatus === 'legit';
    if (!profile.lurkStatus) profile.lurkStatus = profile.lurkUnlocked ? 'legit' : 'none';
    if (typeof profile.lurkSkin !== 'boolean') profile.lurkSkin = false;

    if (typeof profile.rogerUnlocked !== 'boolean') profile.rogerUnlocked = profile.rogerStatus === 'legit';
    if (!profile.rogerStatus) profile.rogerStatus = profile.rogerUnlocked ? 'legit' : 'none';
    if (typeof profile.rogerSkin !== 'boolean') profile.rogerSkin = false;
    if (typeof profile.age !== 'number' || profile.age < 3 || profile.age > 120) profile.age = null;
    if (typeof profile.description !== 'string') profile.description = '';
    if (typeof profile.friendCode !== 'string') profile.friendCode = '';
    if (typeof profile.friendCodeIssued !== 'boolean') profile.friendCodeIssued = false;
    if (typeof profile.avatar !== 'string') profile.avatar = '';

    if (typeof profile.unlockedNormal !== 'boolean') profile.unlockedNormal = false;
    if (typeof profile.unlockedHard !== 'boolean') profile.unlockedHard = false;

    if (!profile.lurkUnlocked) {
      profile.lurkSkin = false;
      if ((profile.color || '').toLowerCase() === LURK_BOSS_COLOR.toLowerCase()) {
        profile.color = '#00f3ff';
      }
    }

    if (!profile.rogerUnlocked) {
      profile.rogerSkin = false;
      const color = (profile.color || '').toLowerCase();
      if (color === ROGER_BOSS_COLOR.toLowerCase() || color === ROGY_COMPANION_COLOR.toLowerCase()) {
        profile.color = '#00f3ff';
      }
    }

    if (playerColor && canProfileUseColor(profile, playerColor)) {
      profile.color = playerColor;
    }

    if (!profile.modes) profile.modes = {};
    if (!profile.modes['1p']) profile.modes['1p'] = {};
    ['easy', 'normal', 'hard', 'impossible', 'roger'].forEach((difficulty) => {
      if (!profile.modes['1p'][difficulty]) profile.modes['1p'][difficulty] = createEmptyStatsBucket();
    });
    ['2p_coop', '2p', 'custom'].forEach((mode) => {
      if (!profile.modes[mode]) profile.modes[mode] = createEmptyStatsBucket();
    });
  }
  return statsDB[cleanName];
}

export function addPlayerGold(statsDB, playerName, amount) {
  const profile = ensurePlayerProfile(statsDB, playerName);
  profile.gold = Math.max(0, Math.floor((profile.gold || 0) + amount));
  return profile.gold;
}

export function spendPlayerGold(statsDB, playerName, amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0) return false;
  const profile = ensurePlayerProfile(statsDB, playerName);
  if (profile.gold < amount) return false;
  profile.gold -= amount;
  return true;
}

export function hasPlayerDefeatedLurk(statsDB, playerName) {
  const key = (playerName || '').trim().toUpperCase();
  return Boolean(statsDB[key] && statsDB[key].lurkUnlocked);
}

export function hasPlayerDefeatedRoger(statsDB, playerName) {
  const key = (playerName || '').trim().toUpperCase();
  return Boolean(statsDB[key] && statsDB[key].rogerUnlocked);
}

export function enforceProfileOwnership(statsDB, settings) {
  let changed = false;
  const p1CanLurk = hasPlayerDefeatedLurk(statsDB, settings.p1Name);
  const p2CanLurk = hasPlayerDefeatedLurk(statsDB, settings.p2Name);
  const p1CanRoger = hasPlayerDefeatedRoger(statsDB, settings.p1Name);
  const p2CanRoger = hasPlayerDefeatedRoger(statsDB, settings.p2Name);

  if (!p1CanLurk) {
    if (settings.p1LurkSkin) { settings.p1LurkSkin = false; changed = true; }
    if ((settings.p1Color || '').toLowerCase() === LURK_BOSS_COLOR.toLowerCase()) {
      settings.p1Color = getDefaultAvailableColor('#00f3ff');
      changed = true;
    }
  }
  if (!p1CanRoger) {
    if (settings.p1RogerSkin) { settings.p1RogerSkin = false; changed = true; }
    const color = (settings.p1Color || '').toLowerCase();
    if (color === ROGER_BOSS_COLOR.toLowerCase() || color === ROGY_COMPANION_COLOR.toLowerCase()) {
      settings.p1Color = getDefaultAvailableColor('#00f3ff');
      changed = true;
    }
  }

  if (!p2CanLurk) {
    if (settings.p2LurkSkin) { settings.p2LurkSkin = false; changed = true; }
    if ((settings.p2Color || '').toLowerCase() === LURK_BOSS_COLOR.toLowerCase()) {
      settings.p2Color = getDefaultAvailableColor('#39ff14');
      changed = true;
    }
  }
  if (!p2CanRoger) {
    if (settings.p2RogerSkin) { settings.p2RogerSkin = false; changed = true; }
    const color = (settings.p2Color || '').toLowerCase();
    if (color === ROGER_BOSS_COLOR.toLowerCase() || color === ROGY_COMPANION_COLOR.toLowerCase()) {
      settings.p2Color = getDefaultAvailableColor('#39ff14');
      changed = true;
    }
  }
  return changed;
}

export function isDifficultyUnlocked(statsDB, difficulty, settings, contextMode = settings.mode) {
  if (difficulty === 'easy' || difficulty === 'roger') return true;
  if (difficulty === 'impossible') return hasPlayerDefeatedRoger(statsDB, settings.p1Name);

  const p1Profile = statsDB[(settings.p1Name || '').trim().toUpperCase()];
  const p2Profile = statsDB[(settings.p2Name || '').trim().toUpperCase()];
  if (contextMode === '1p') {
    if (difficulty === 'normal') return Boolean(p1Profile && p1Profile.unlockedNormal);
    if (difficulty === 'hard') return Boolean(p1Profile && p1Profile.unlockedHard);
    return true;
  }

  if (difficulty === 'normal') {
    return Boolean((p1Profile && p1Profile.unlockedNormal) || (p2Profile && p2Profile.unlockedNormal));
  }
  if (difficulty === 'hard') {
    return Boolean((p1Profile && p1Profile.unlockedHard) || (p2Profile && p2Profile.unlockedHard));
  }
  return true;
}
