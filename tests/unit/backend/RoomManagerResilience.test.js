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
