export const DATA_SCHEMA_VERSION = 2;

function cleanObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export function profileToRuntime(profile, key) {
  const source = cleanObject(profile);
  const identity = cleanObject(source.identity);
  const appearance = cleanObject(source.appearance);
  const lurk = cleanObject(appearance.lurk);
  const roger = cleanObject(appearance.roger);
  const unlocks = cleanObject(source.difficultyUnlocks);
  const resources = cleanObject(source.resources);
  const sounds = cleanObject(source.sounds);

  if (source.schemaVersion === undefined && !source.identity) return source;

  const modes = cleanObject(source.modes);
  for (const mode of ['2p_coop', '2p', 'custom']) {
    if (modes[mode]?.overall) modes[mode] = modes[mode].overall;
  }

  return {
    ...source,
    name: key,
    color: typeof appearance.color === 'string' ? appearance.color : '#00f3ff',
    age: typeof identity.age === 'number' ? identity.age : null,
    description: typeof identity.description === 'string' ? identity.description : '',
    friendCode: typeof identity.friendCode === 'string' ? identity.friendCode : '',
    friendCodeIssued: Boolean(identity.friendCodeIssued),
    avatar: typeof identity.avatar === 'string' ? identity.avatar : '',
    lurkStatus: typeof lurk.status === 'string' ? lurk.status : 'none',
    lurkUnlocked: Boolean(lurk.unlocked),
    lurkSkin: Boolean(lurk.equipped),
    rogerStatus: typeof roger.status === 'string' ? roger.status : 'none',
    rogerUnlocked: Boolean(roger.unlocked),
    rogerSkin: Boolean(roger.equipped),
    unlockedNormal: Boolean(unlocks.normal),
    unlockedHard: Boolean(unlocks.hard),
    gold: typeof resources.gold === 'number' ? resources.gold : 0,
    goalSound: typeof sounds.goal === 'string' ? sounds.goal : 'default',
    victorySound: typeof sounds.victory === 'string' ? sounds.victory : 'default',
    modes
  };
}

export function profileToStorage(profile, key) {
  const source = cleanObject(profile);
  const identity = cleanObject(source.identity);
  const appearance = cleanObject(source.appearance);
  const lurk = cleanObject(appearance.lurk);
  const roger = cleanObject(appearance.roger);
  const unlocks = cleanObject(source.difficultyUnlocks);
  const resources = cleanObject(source.resources);
  const sounds = cleanObject(source.sounds);
  const runtimeModes = cleanObject(source.modes);
  const storedModes = {
    '1p': cleanObject(runtimeModes['1p']),
    '2p_coop': cleanObject(cleanObject(runtimeModes['2p_coop']).overall ? runtimeModes['2p_coop'].overall : runtimeModes['2p_coop']),
    '2p': cleanObject(cleanObject(runtimeModes['2p']).overall ? runtimeModes['2p'].overall : runtimeModes['2p']),
    custom: cleanObject(cleanObject(runtimeModes.custom).overall ? runtimeModes.custom.overall : runtimeModes.custom)
  };
  for (const mode of ['2p_coop', '2p', 'custom']) {
    storedModes[mode] = { overall: storedModes[mode] };
  }

  return {
    identity: {
      age: typeof source.age === 'number' ? source.age : (typeof identity.age === 'number' ? identity.age : null),
      description: typeof source.description === 'string' ? source.description : (typeof identity.description === 'string' ? identity.description : ''),
      friendCode: typeof source.friendCode === 'string' ? source.friendCode : (typeof identity.friendCode === 'string' ? identity.friendCode : ''),
      friendCodeIssued: Object.prototype.hasOwnProperty.call(source, 'friendCodeIssued') ? Boolean(source.friendCodeIssued) : Boolean(identity.friendCodeIssued),
      avatar: typeof source.avatar === 'string' ? source.avatar : (typeof identity.avatar === 'string' ? identity.avatar : '')
    },
    appearance: {
      color: typeof source.color === 'string' ? source.color : (typeof appearance.color === 'string' ? appearance.color : '#00f3ff'),
      lurk: {
        status: typeof source.lurkStatus === 'string' ? source.lurkStatus : (typeof lurk.status === 'string' ? lurk.status : 'none'),
        unlocked: Object.prototype.hasOwnProperty.call(source, 'lurkUnlocked') ? Boolean(source.lurkUnlocked) : Boolean(lurk.unlocked),
        equipped: Object.prototype.hasOwnProperty.call(source, 'lurkSkin') ? Boolean(source.lurkSkin) : Boolean(lurk.equipped)
      },
      roger: {
        status: typeof source.rogerStatus === 'string' ? source.rogerStatus : (typeof roger.status === 'string' ? roger.status : 'none'),
        unlocked: Object.prototype.hasOwnProperty.call(source, 'rogerUnlocked') ? Boolean(source.rogerUnlocked) : Boolean(roger.unlocked),
        equipped: Object.prototype.hasOwnProperty.call(source, 'rogerSkin') ? Boolean(source.rogerSkin) : Boolean(roger.equipped)
      }
    },
    difficultyUnlocks: {
      normal: Object.prototype.hasOwnProperty.call(source, 'unlockedNormal') ? Boolean(source.unlockedNormal) : Boolean(unlocks.normal),
      hard: Object.prototype.hasOwnProperty.call(source, 'unlockedHard') ? Boolean(source.unlockedHard) : Boolean(unlocks.hard)
    },
    resources: {
      gold: typeof source.gold === 'number' ? source.gold : (typeof resources.gold === 'number' ? resources.gold : 0)
    },
    sounds: {
      goal: typeof source.goalSound === 'string' ? source.goalSound : (typeof sounds.goal === 'string' ? sounds.goal : 'default'),
      victory: typeof source.victorySound === 'string' ? source.victorySound : (typeof sounds.victory === 'string' ? sounds.victory : 'default')
    },
    modes: storedModes
  };
}

export function settingsToRuntime(settings) {
  const source = cleanObject(settings);
  if (source.activePlayers) {
    const left = cleanObject(source.activePlayers.left);
    const right = cleanObject(source.activePlayers.right);
    const arena = cleanObject(source.arena);
    const ball = cleanObject(source.ball);
    const audio = cleanObject(source.audio);
    return {
      ...source,
      p1Name: typeof left.profile === 'string' ? left.profile : 'JUGADOR 1',
      p2Name: typeof right.profile === 'string' ? right.profile : 'JUGADOR 2',
      p1Color: typeof left.color === 'string' ? left.color : '#00f3ff',
      p2Color: typeof right.color === 'string' ? right.color : '#39ff14',
      p1LurkSkin: Boolean(left.lurkSkin),
      p2LurkSkin: Boolean(right.lurkSkin),
      p1RogerSkin: Boolean(left.rogerSkin),
      p2RogerSkin: Boolean(right.rogerSkin),
      arenaTheme: typeof arena.theme === 'string' ? arena.theme : 'neon',
      arenaBorderColor: typeof arena.borderColor === 'string' ? arena.borderColor : '#00f3ff',
      ballStyle: typeof ball.style === 'string' ? ball.style : 'simple',
      ballColor: typeof ball.color === 'string' ? ball.color : '#ffffff',
      trailColor: typeof ball.trailColor === 'string' ? ball.trailColor : '#00f3ff',
      muted: Boolean(audio.muted),
      volume: typeof audio.volume === 'number' ? audio.volume : 100
    };
  }
  return source;
}

export function settingsToStorage(settings) {
  const source = cleanObject(settings);
  if (source.activePlayers) {
    if (Object.prototype.hasOwnProperty.call(source, 'p1Name') ||
        Object.prototype.hasOwnProperty.call(source, 'p1Color')) {
      return {
        ...source,
        activePlayers: {
          left: {
            profile: typeof source.p1Name === 'string' ? source.p1Name : 'JUGADOR 1',
            color: typeof source.p1Color === 'string' ? source.p1Color : '#00f3ff',
            lurkSkin: Boolean(source.p1LurkSkin),
            rogerSkin: Boolean(source.p1RogerSkin)
          },
          right: {
            profile: typeof source.p2Name === 'string' ? source.p2Name : 'JUGADOR 2',
            color: typeof source.p2Color === 'string' ? source.p2Color : '#39ff14',
            lurkSkin: Boolean(source.p2LurkSkin),
            rogerSkin: Boolean(source.p2RogerSkin)
          }
        },
        arena: {
          theme: typeof source.arenaTheme === 'string' ? source.arenaTheme : cleanObject(source.arena).theme || 'neon',
          borderColor: typeof source.arenaBorderColor === 'string'
            ? source.arenaBorderColor
            : cleanObject(source.arena).borderColor || '#00f3ff'
        },
        ball: {
          style: typeof source.ballStyle === 'string' ? source.ballStyle : cleanObject(source.ball).style || 'simple',
          color: typeof source.ballColor === 'string' ? source.ballColor : cleanObject(source.ball).color || '#ffffff',
          trailColor: typeof source.trailColor === 'string'
            ? source.trailColor
            : cleanObject(source.ball).trailColor || '#00f3ff'
        },
        audio: {
          muted: Boolean(source.muted),
          volume: typeof source.volume === 'number' ? source.volume : cleanObject(source.audio).volume ?? 100
        },
        schemaVersion: DATA_SCHEMA_VERSION
      };
    }
    return { ...source, schemaVersion: DATA_SCHEMA_VERSION };
  }
  if (!Object.prototype.hasOwnProperty.call(source, 'p1Name') &&
      !Object.prototype.hasOwnProperty.call(source, 'p1Color')) {
    return { ...source };
  }
  return {
    ...source,
    mode: typeof source.mode === 'string' ? source.mode : '2p_coop',
    difficulty: typeof source.difficulty === 'string' ? source.difficulty : 'easy',
    activePlayers: {
      left: {
        profile: typeof source.p1Name === 'string' ? source.p1Name : 'JUGADOR 1',
        color: typeof source.p1Color === 'string' ? source.p1Color : '#00f3ff',
        lurkSkin: Boolean(source.p1LurkSkin),
        rogerSkin: Boolean(source.p1RogerSkin)
      },
      right: {
        profile: typeof source.p2Name === 'string' ? source.p2Name : 'JUGADOR 2',
        color: typeof source.p2Color === 'string' ? source.p2Color : '#39ff14',
        lurkSkin: Boolean(source.p2LurkSkin),
        rogerSkin: Boolean(source.p2RogerSkin)
      }
    },
    arena: {
      theme: typeof source.arenaTheme === 'string' ? source.arenaTheme : 'neon',
      borderColor: typeof source.arenaBorderColor === 'string' ? source.arenaBorderColor : '#00f3ff'
    },
    ball: {
      style: typeof source.ballStyle === 'string' ? source.ballStyle : 'simple',
      color: typeof source.ballColor === 'string' ? source.ballColor : '#ffffff',
      trailColor: typeof source.trailColor === 'string' ? source.trailColor : '#00f3ff'
    },
    audio: {
      muted: Boolean(source.muted),
      volume: typeof source.volume === 'number' ? source.volume : 100
    },
    customMatch: cleanObject(source.customMatch)
  };
}

export function normalizeDataForRuntime(data) {
  const source = cleanObject(data);
  const statsDB = cleanObject(source.statsDB);
  const runtimeStats = {};
  for (const [key, profile] of Object.entries(statsDB)) {
    runtimeStats[key] = profileToRuntime(profile, key);
  }
  return {
    schemaVersion: typeof source.schemaVersion === 'number' ? source.schemaVersion : DATA_SCHEMA_VERSION,
    settings: settingsToRuntime(source.settings),
    statsDB: runtimeStats
  };
}

export function normalizeDataForStorage(data) {
  const source = cleanObject(data);
  const statsDB = cleanObject(source.statsDB);
  const storedStats = {};
  for (const [key, profile] of Object.entries(statsDB)) {
    storedStats[key] = profileToStorage(profile, key);
  }
  return {
    schemaVersion: DATA_SCHEMA_VERSION,
    settings: settingsToStorage(source.settings),
    statsDB: storedStats
  };
}
