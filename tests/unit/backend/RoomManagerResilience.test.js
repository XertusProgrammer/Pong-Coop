import test from 'node:test';
import assert from 'node:assert/strict';
import RoomManager from '../../../backend/RoomManager.js';

function createSocket(id) {
  const handlers = new Map();
  const emitted = [];
  return {
    id,
    emitted,
    handlers,
    on(name, callback) { handlers.set(name, callback); },
    emit(name, payload) { emitted.push({ name, payload }); },
    join() {}
  };
}

test('socket handlers reject malformed room payloads instead of throwing', async () => {
  const manager = new RoomManager({ to: () => ({ emit() {} }) }, {
    async read() { return { settings: {}, statsDB: {} }; }
  });
  const socket = createSocket('resilience');
  manager.attach(socket);

  socket.handlers.get('create-room')(null);
  socket.handlers.get('create-room')([]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(socket.emitted.at(-1).name, 'room-error');

  socket.handlers.get('join-room')(null);
  socket.handlers.get('join-room')({ code: 'A'.repeat(10000), profileName: {} });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(socket.emitted.at(-1).name, 'room-error');

  assert.doesNotThrow(() => socket.handlers.get('player-ready')(null));
  assert.doesNotThrow(() => socket.handlers.get('player-ready')({ ready: 'true' }));
  assert.doesNotThrow(() => socket.handlers.get('player-input')(null));
  assert.doesNotThrow(() => socket.handlers.get('player-input')({ up: 'true', down: {}, y: Infinity }));
  assert.doesNotThrow(() => socket.handlers.get('debug-action')(null));
});

test('rapid leave and stale input cleanup remain consistent', () => {
  const manager = new RoomManager({ to: () => ({ emit() {} }) }, {
    async read() { return { settings: {}, statsDB: {} }; }
  });
  const socket = createSocket('first');
  const room = {
    code: 'ABC123',
    players: [{ socketId: socket.id, profile: { name: 'A' }, ready: false }],
    started: true,
    closed: false,
    engine: { ended: false, setInput() {} }
  };
  manager.rooms.set(room.code, room);
  manager.playerRooms.set(socket.id, { room, index: 0 });

  manager.leaveRoom(socket, 'disconnect');
  manager.receiveInput(socket, { up: true });
  manager.receiveDebugAction(socket, { action: 'paddle-grow' });

  assert.equal(manager.rooms.has(room.code), false);
  assert.equal(manager.playerRooms.has(socket.id), false);
});

test('failed finish can be retried without duplicate concurrent persistence', async () => {
  const emitted = [];
  let attempts = 0;
  const accountStore = {
    getUserBySession() { return { id: 'u1' }; },
    readPlayerData() { return { settings: {}, statsDB: { ALFA: { name: 'ALFA', modes: {} } } }; },
    writePlayerData() {
      attempts += 1;
      if (attempts === 1) throw new Error('temporary disk failure');
    }
  };
  const manager = new RoomManager({
    to: () => ({ emit: (name, payload) => emitted.push({ name, payload }) })
  }, accountStore);
  const room = {
    code: 'ABC123',
    mode: '1v1',
    difficulty: 'easy',
    players: [
      { socketId: 'first', userId: 'u1', profile: { name: 'ALFA' } },
      { socketId: 'second', userId: 'u2', profile: { name: 'ALFA' } }
    ],
    timer: null,
    closed: false
  };
  const result = { winner: 'left', leftScore: 5, rightScore: 2, maxRally: 4 };
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    await manager.finishRoom(room, result);
  } finally {
    console.error = originalConsoleError;
  }

  assert.equal(room.closed, false);
  assert.equal(emitted.filter((message) => message.name === 'room-error').length, 1);

  await manager.finishRoom(room, result);
  assert.equal(attempts, 3);
  assert.equal(room.closed, true);
});

test('full rooms reject a third authenticated participant', async () => {
  const accountStore = {
    getUserBySession(token) { return token ? { id: token } : null; },
    readPlayerData(userId) {
      return { settings: {}, statsDB: { [userId.toUpperCase()]: { name: userId.toUpperCase(), color: '#00f3ff' } } };
    }
  };
  const emitted = [];
  const manager = new RoomManager({
    to: (room) => ({ emit: (name, payload) => emitted.push({ room, name, payload }) })
  }, accountStore);
  const first = createSocket('first');
  first.handshake = { headers: { cookie: 'pong_session=alfa' } };
  const second = createSocket('second');
  second.handshake = { headers: { cookie: 'pong_session=beta' } };
  const third = createSocket('third');
  third.handshake = { headers: { cookie: 'pong_session=gamma' } };

  await manager.createRoom(first, { mode: '1v1', profileName: 'ALFA' });
  const code = first.emitted.find((message) => message.name === 'room-created').payload.code;
  await manager.joinRoom(second, { code, profileName: 'BETA' });
  await manager.joinRoom(third, { code, profileName: 'GAMMA' });

  assert.equal(manager.rooms.get(code).players.length, 2);
  assert.equal(third.emitted.at(-1).name, 'room-error');
});

test('leaving a room closes it and stale participant events are inert', async () => {
  const accountStore = {
    getUserBySession(token) { return token ? { id: token } : null; },
    readPlayerData(userId) {
      return { settings: {}, statsDB: { [userId.toUpperCase()]: { name: userId.toUpperCase(), color: '#00f3ff' } } };
    }
  };
  const emitted = [];
  const manager = new RoomManager({
    to: (room) => ({ emit: (name, payload) => emitted.push({ room, name, payload }) })
  }, accountStore);
  const creator = createSocket('creator');
  creator.handshake = { headers: { cookie: 'pong_session=alfa' } };
  const other = createSocket('other');
  other.handshake = { headers: { cookie: 'pong_session=beta' } };

  await manager.createRoom(creator, { mode: '1v1', profileName: 'ALFA' });
  const code = creator.emitted.find((message) => message.name === 'room-created').payload.code;
  await manager.joinRoom(other, { code, profileName: 'BETA' });

  manager.leaveRoom(creator, 'El creador salió.');
  assert.equal(manager.rooms.has(code), false);
  assert.equal(manager.playerRooms.has(creator.id), false);
  assert.equal(manager.playerRooms.has(other.id), false);
  assert.equal(emitted.some((message) => message.name === 'room-closed'), true);

  assert.doesNotThrow(() => manager.setReady(creator, { ready: true }));
  assert.doesNotThrow(() => manager.receiveInput(creator, { up: true }));
  assert.doesNotThrow(() => manager.receiveDebugAction(creator, { action: 'paddle-grow' }));
  assert.doesNotThrow(() => manager.leaveRoom(creator, 'desconexión repetida'));
});
