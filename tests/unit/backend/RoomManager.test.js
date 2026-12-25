import test from 'node:test';
import assert from 'node:assert/strict';
import RoomManager from '../../../backend/RoomManager.js';

function createSocket(id) {
  const handlers = new Map();
  const received = [];
  return {
    id,
    handlers,
    received,
    on(name, callback) { handlers.set(name, callback); },
    emit(name, payload) { received.push({ name, payload }); },
    join() {}
  };
}

function createHarness() {
  const data = {
    settings: { volume: 125 },
    statsDB: {
      XERTUS: { name: 'XERTUS', color: '#00f3ff', lurkUnlocked: true, lurkSkin: true },
      MONST: { name: 'MONST', color: '#ff6a00', rogerUnlocked: true, rogerSkin: true }
    }
  };
  const roomMessages = [];
  const io = { to: (room) => ({ emit: (name, payload) => roomMessages.push({ room, name, payload }) }) };
  const store = {
    async read() { return structuredClone(data); },
    async update(callback) { return callback(data); }
  };
  return { manager: new RoomManager(io, store), data, roomMessages, store };
}

test('room profiles cannot be resolved from another account', async () => {
  const accountStore = {
    getUserBySession(token) {
      if (token === 'host-session') return { id: 'host-user' };
      if (token === 'join-session') return { id: 'join-user' };
      return null;
    },
    readPlayerData(userId) {
      if (userId === 'host-user') return { settings: {}, statsDB: { HOSTONLY: { name: 'HOSTONLY', color: '#00f3ff' } } };
      if (userId === 'join-user') return { settings: {}, statsDB: { JOINONLY: { name: 'JOINONLY', color: '#ff6a00' } } };
      return null;
    }
  };
  const roomMessages = [];
  const manager = new RoomManager({ to: () => ({ emit: () => {} }) }, accountStore);
  const host = createSocket('host');
  host.handshake = { headers: { cookie: 'pong_session=host-session' } };
  const join = createSocket('join');
  join.handshake = { headers: { cookie: 'pong_session=join-session' } };

  await manager.createRoom(host, { mode: '1v1', profileName: 'HOSTONLY' });
  const code = host.received.find((message) => message.name === 'room-created')?.payload.code;
  assert.ok(code);
  await manager.joinRoom(join, { code, profileName: 'HOSTONLY' });
  assert.equal(join.received.at(-1).name, 'room-error');
  assert.equal(manager.rooms.get(code).players.length, 1);
});

test('pairs saved profiles and starts only after both clients are ready', async () => {
  const roomMessages = [];
  const io = { to: (room) => ({ emit: (name, payload) => roomMessages.push({ room, name, payload }) }) };
  const data = {
    settings: {},
    statsDB: {
      XERTUS: { name: 'XERTUS', color: '#00f3ff', lurkUnlocked: true, lurkSkin: true },
      MONST: { name: 'MONST', color: '#ff6a00', rogerUnlocked: true, rogerSkin: true }
    }
  };
  const store = {
    async read() { return structuredClone(data); },
    async update(callback) { return callback(data); }
  };
  const manager = new RoomManager(io, store);
  const first = createSocket('first');
  const second = createSocket('second');

  await manager.createRoom(first, {
    mode: 'coop',
    difficulty: 'normal',
    profileName: 'XERTUS',
    visuals: { arenaTheme: 'neon', arenaBorderColor: '#a1b2c3', ballStyle: 'simple' }
  });
  const code = first.received.find((message) => message.name === 'room-created').payload.code;
  await manager.joinRoom(second, {
    code,
    profileName: 'MONST',
    visuals: { arenaTheme: 'matrix', arenaBorderColor: '#ff0000', ballStyle: 'custom' }
  });
  assert.deepEqual(manager.rooms.get(code).visuals, {
    arenaTheme: 'neon',
    arenaBorderColor: '#a1b2c3',
    ballStyle: 'simple'
  });
  manager.setReady(first, { ready: true });
  assert.equal(roomMessages.some((message) => message.name === 'game-start'), false);
  manager.setReady(second, { ready: true });
  assert.equal(roomMessages.some((message) => message.name === 'game-start'), true);
  assert.equal(manager.rooms.get(code).engine.paddles[0].hasLurkSkin, true);
  assert.deepEqual(roomMessages.find((message) => message.name === 'game-start').payload.visuals, {
    arenaTheme: 'neon',
    arenaBorderColor: '#a1b2c3',
    ballStyle: 'simple'
  });
  manager.leaveRoom(first, 'test cleanup');
});

test('loads equipped appearances from schema v2 profiles for both room players', async () => {
  const data = {
    settings: {},
    statsDB: {
      XERTUS: {
        identity: {},
        appearance: {
          color: '#dc143c',
          lurk: { unlocked: true, equipped: true },
          roger: { unlocked: false, equipped: false }
        }
      },
      MONST: {
        identity: {},
        appearance: {
          color: '#ff6a00',
          lurk: { unlocked: false, equipped: false },
          roger: { unlocked: true, equipped: true }
        }
      }
    }
  };
  const store = { async read() { return structuredClone(data); } };
  const roomMessages = [];
  const io = { to: (room) => ({ emit: (name, payload) => roomMessages.push({ room, name, payload }) }) };
  const manager = new RoomManager(io, store);
  const first = createSocket('first');
  const second = createSocket('second');

  await manager.createRoom(first, { mode: '1v1', profileName: 'XERTUS' });
  const code = first.received.at(-1).payload.code;
  await manager.joinRoom(second, { code, profileName: 'MONST' });
  manager.setReady(first, { ready: true });
  manager.setReady(second, { ready: true });

  assert.deepEqual(manager.rooms.get(code).engine.paddles.map((paddle) => ({
    color: paddle.color,
    hasLurkSkin: paddle.hasLurkSkin,
    hasRogerSkin: paddle.hasRogerSkin
  })), [
    { color: '#dc143c', hasLurkSkin: true, hasRogerSkin: false },
    { color: '#ff6a00', hasLurkSkin: false, hasRogerSkin: true }
  ]);
  manager.leaveRoom(first, 'test cleanup');
});

test('only the room creator can use network debug and debug matches are not recorded', async () => {
  const { manager, roomMessages, store } = createHarness();
  let savedStats = false;
  store.update = async () => {
    savedStats = true;
  };
  const first = createSocket('first');
  const second = createSocket('second');

  await manager.createRoom(first, { mode: '1v1', profileName: 'XERTUS' });
  const code = first.received.at(-1).payload.code;
  await manager.joinRoom(second, { code, profileName: 'MONST' });
  manager.setReady(first, { ready: true });
  manager.setReady(second, { ready: true });

  const room = manager.rooms.get(code);
  const initialHeight = room.engine.paddles[0].height;
  manager.receiveDebugAction(second, { action: 'paddle-grow' });
  assert.equal(room.engine.paddles[0].height, initialHeight);
  manager.receiveDebugAction(first, { action: 'paddle-grow' });
  assert.equal(room.engine.paddles[0].height, initialHeight + 15);
  manager.receiveDebugAction(first, { action: 'rally-boost' });
  assert.equal(room.engine.rallyHits, 5);
  await manager.finishRoom(room, {
    winner: 'left', leftScore: 5, rightScore: 0, maxRally: 5, maxSpeedMult: 1.5
  });
  assert.equal(roomMessages.find((message) => message.name === 'game-over').payload.debug, true);
  assert.equal(savedStats, false);
  manager.leaveRoom(first, 'test cleanup');
});

test('rejects invalid profiles, duplicate room creation, and joining a full room', async () => {
  const { manager } = createHarness();
  const first = createSocket('first');
  const second = createSocket('second');
  const third = createSocket('third');

  await manager.createRoom(first, { mode: 'invalid', profileName: 'XERTUS' });
  assert.equal(first.received.at(-1).name, 'room-error');

  await manager.createRoom(first, { mode: '1v1', profileName: 'missing' });
  assert.equal(first.received.at(-1).name, 'room-error');
  assert.equal(manager.rooms.size, 0);

  await manager.createRoom(first, { mode: '1v1', profileName: ' xertus ' });
  const code = first.received.at(-1).payload.code;
  await manager.createRoom(first, { mode: 'coop', profileName: 'XERTUS' });
  assert.equal(first.received.at(-1).name, 'room-error');

  await manager.joinRoom(second, { code: ` ${code.toLowerCase()} `, profileName: 'MONST' });
  await manager.joinRoom(third, { code, profileName: 'XERTUS' });
  assert.equal(third.received.at(-1).name, 'room-error');
  assert.equal(manager.rooms.get(code).players.length, 2);

  manager.leaveRoom(first, 'test cleanup');
});

test('creates custom rooms with configured teams and rejects incomplete human assignments', async () => {
  const { manager, roomMessages } = createHarness();
  const first = createSocket('first');
  const second = createSocket('second');
  const customMatch = {
    spectator: false,
    leftTeam: [{ type: 'p1', diff: 'easy' }, { type: 'ai', diff: 'hard' }],
    rightTeam: [{ type: 'p2', diff: 'normal' }]
  };

  await manager.createRoom(first, {
    mode: 'custom',
    profileName: 'XERTUS',
    customMatch: { ...customMatch, rightTeam: [{ type: 'ai', diff: 'easy' }] }
  });
  assert.equal(first.received.at(-1).name, 'room-error');
  assert.equal(manager.rooms.size, 0);

  await manager.createRoom(first, { mode: 'custom', profileName: 'XERTUS', customMatch });
  const code = first.received.at(-1).payload.code;
  await manager.joinRoom(second, { code, profileName: 'MONST' });
  manager.setReady(first, { ready: true });
  manager.setReady(second, { ready: true });

  const room = manager.rooms.get(code);
  const gameStart = roomMessages.find((message) => message.name === 'game-start');
  assert.deepEqual(gameStart.payload.customMatch, customMatch);
  manager.receiveInput(second, { up: true });
  assert.equal(room.engine.paddles.find((paddle) => paddle.networkPlayerIndex === 1).input.direction, -1);
  assert.equal(room.engine.paddles.find((paddle) => paddle.networkPlayerIndex === 0).input, undefined);
  manager.leaveRoom(first, 'test cleanup');
});

test('normalizes inputs and removes room membership when a client disconnects', async () => {
  const { manager, roomMessages } = createHarness();
  const first = createSocket('first');
  const second = createSocket('second');
  const receivedInputs = [];

  await manager.createRoom(first, { mode: '1v1', profileName: 'XERTUS' });
  const code = first.received.at(-1).payload.code;
  await manager.joinRoom(second, { code, profileName: 'MONST' });
  const room = manager.rooms.get(code);
  room.started = true;
  room.engine = {
    ended: false,
    setInput(index, input) { receivedInputs.push({ index, input }); }
  };

  manager.receiveInput(first, { up: true, down: true, y: Number.NaN });
  manager.receiveInput(second, { up: true, down: false, y: 200 });
  assert.deepEqual(receivedInputs, [
    { index: 0, input: { direction: 0, y: null } },
    { index: 1, input: { direction: -1, y: 200 } }
  ]);

  manager.leaveRoom(first, 'Se perdió la conexión.');
  assert.equal(manager.rooms.has(code), false);
  assert.equal(manager.playerRooms.has(first.id), false);
  assert.equal(manager.playerRooms.has(second.id), false);
  assert.equal(roomMessages.at(-1).name, 'room-closed');
  manager.receiveInput(second, { down: true });
  assert.equal(receivedInputs.length, 2);
});

test('records online coop results and difficulty unlocks without replacing saved settings', async () => {
  const savedData = {
    settings: { volume: 125 },
    statsDB: {
      XERTUS: {
        name: 'XERTUS',
        unlockedNormal: false,
        unlockedHard: false,
        modes: { '2p_coop': { played: 0, wins: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, bestRally: 0 } }
      },
      MONST: {
        name: 'MONST',
        unlockedNormal: false,
        unlockedHard: false,
        modes: { '2p_coop': { played: 0, wins: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, bestRally: 0 } }
      }
    }
  };
  const emitted = [];
  const io = { to: (room) => ({ emit: (name, payload) => emitted.push({ room, name, payload }) }) };
  const store = {
    async read() { return savedData; },
    async update(callback) { return callback(savedData); }
  };
  const manager = new RoomManager(io, store);
  const room = {
    code: 'ABC123',
    mode: 'coop',
    difficulty: 'easy',
    players: [
      { profile: { name: 'XERTUS' } },
      { profile: { name: 'MONST' } }
    ],
    timer: null,
    closed: false
  };

  await manager.finishRoom(room, {
    winner: 'left', leftScore: 5, rightScore: 3, maxRally: 12, maxSpeedMult: 1.4
  });

  assert.equal(savedData.settings.volume, 125);
  assert.equal(savedData.statsDB.XERTUS.modes['2p_coop'].wins, 1);
  assert.equal(savedData.statsDB.MONST.modes['2p_coop'].goalsFor, 5);
  assert.equal(savedData.statsDB.XERTUS.unlockedNormal, true);
  assert.equal(emitted.at(-1).name, 'game-over');
});

test('records opposing 1v1 results in each profile without changing settings', async () => {
  const savedData = {
    settings: { volume: 90 },
    statsDB: {
      XERTUS: { name: 'XERTUS', modes: {} },
      MONST: { name: 'MONST', modes: {} }
    }
  };
  const store = {
    async read() { return savedData; },
    async update(callback) { return callback(savedData); }
  };
  const manager = new RoomManager({ to: () => ({ emit() {} }) }, store);
  const room = {
    code: 'ABC123',
    mode: '1v1',
    difficulty: 'normal',
    players: [{ profile: { name: 'XERTUS' } }, { profile: { name: 'MONST' } }],
    timer: null,
    closed: false
  };

  await manager.finishRoom(room, {
    winner: 'right', leftScore: 2, rightScore: 5, maxRally: 8, maxSpeedMult: 1.3
  });

  assert.equal(savedData.settings.volume, 90);
  assert.deepEqual(savedData.statsDB.XERTUS.modes['2p'], {
    played: 1, wins: 0, losses: 1, goalsFor: 2, goalsAgainst: 5, bestRally: 8
  });
  assert.deepEqual(savedData.statsDB.MONST.modes['2p'], {
    played: 1, wins: 1, losses: 0, goalsFor: 5, goalsAgainst: 2, bestRally: 8
  });
});

test('records custom results for each profile according to its configured team', async () => {
  const savedData = {
    settings: {},
    statsDB: {
      XERTUS: { name: 'XERTUS', modes: {} },
      MONST: { name: 'MONST', modes: {} }
    }
  };
  const manager = new RoomManager({ to: () => ({ emit() {} }) }, {
    async update(callback) { return callback(savedData); }
  });
  const room = {
    code: 'ABC123',
    mode: 'custom',
    customMatch: {
      spectator: false,
      leftTeam: [{ type: 'p1', diff: 'easy' }],
      rightTeam: [{ type: 'p2', diff: 'hard' }]
    },
    players: [{ profile: { name: 'XERTUS' } }, { profile: { name: 'MONST' } }],
    timer: null,
    closed: false
  };

  await manager.finishRoom(room, {
    winner: 'left', leftScore: 5, rightScore: 3, maxRally: 12, maxSpeedMult: 1.4
  });

  assert.deepEqual(savedData.statsDB.XERTUS.modes.custom, {
    played: 1, wins: 1, losses: 0, goalsFor: 5, goalsAgainst: 3, bestRally: 12
  });
  assert.deepEqual(savedData.statsDB.MONST.modes.custom, {
    played: 1, wins: 0, losses: 1, goalsFor: 3, goalsAgainst: 5, bestRally: 12
  });
});

test('reports statistics persistence failure after an online match', async () => {
  const emitted = [];
  const store = {
    async update() { throw new Error('disk unavailable'); }
  };
  const manager = new RoomManager({
    to: (room) => ({ emit: (name, payload) => emitted.push({ room, name, payload }) })
  }, store);
  const result = {
    winner: 'left', leftScore: 5, rightScore: 2, maxRally: 4, maxSpeedMult: 1.2
  };
  const room = {
    code: 'ABC123',
    mode: 'coop',
    difficulty: 'easy',
    players: [{ profile: { name: 'XERTUS' } }, { profile: { name: 'MONST' } }],
    timer: null,
    closed: false
  };

  const loggedErrors = [];
  const originalConsoleError = console.error;
  console.error = (...args) => loggedErrors.push(args);
  try {
    await manager.finishRoom(room, result);
  } finally {
    console.error = originalConsoleError;
  }

  assert.equal(loggedErrors.length, 1);
  assert.equal(emitted[0].name, 'room-error');
  assert.equal(emitted[1].name, 'game-over');
  assert.deepEqual(emitted[1].payload, result);
});
