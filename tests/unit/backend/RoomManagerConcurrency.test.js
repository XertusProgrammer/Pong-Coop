import test from 'node:test';
import assert from 'node:assert/strict';
import RoomManager from '../../../backend/RoomManager.js';

function socket(id) {
  const emitted = [];
  return {
    id,
    emitted,
    join() {},
    emit(name, payload) { emitted.push({ name, payload }); },
    on() {}
  };
}

test('concurrent room requests from one socket create only one room', async () => {
  const manager = new RoomManager({ to: () => ({ emit() {} }) }, {
    async read() {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { settings: {}, statsDB: { ALFA: { name: 'ALFA' } } };
    }
  });
  const first = socket('same');

  await Promise.all([
    manager.createRoom(first, { mode: '1v1', profileName: 'ALFA' }),
    manager.createRoom(first, { mode: '1v1', profileName: 'ALFA' })
  ]);

  assert.equal(manager.rooms.size, 1);
  assert.equal(first.emitted.filter((message) => message.name === 'room-created').length, 1);
  assert.equal(first.emitted.filter((message) => message.name === 'room-error').length, 1);
});

test('concurrent joins cannot overfill a room', async () => {
  const manager = new RoomManager({ to: () => ({ emit() {} }) }, {
    async read() {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { settings: {}, statsDB: { ALFA: { name: 'ALFA' }, BETA: { name: 'BETA' } } };
    }
  });
  const creator = socket('creator');
  await manager.createRoom(creator, { mode: '1v1', profileName: 'ALFA' });
  const code = creator.emitted.find((message) => message.name === 'room-created').payload.code;
  const second = socket('second');
  const third = socket('third');

  await Promise.all([
    manager.joinRoom(second, { code, profileName: 'BETA' }),
    manager.joinRoom(third, { code, profileName: 'BETA' })
  ]);

  assert.equal(manager.rooms.get(code).players.length, 2);
  assert.equal([...second.emitted, ...third.emitted].filter((message) => message.name === 'room-error').length, 1);
});

test('concurrent finish requests persist and emit only once', async () => {
  let updates = 0;
  const data = { settings: {}, statsDB: { ALFA: { name: 'ALFA', modes: {} } } };
  const emitted = [];
  const manager = new RoomManager({
    to: () => ({ emit: (name, payload) => emitted.push({ name, payload }) })
  }, {
    async update(callback) {
      updates += 1;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return callback(data);
    }
  });
  const room = {
    code: 'ABC123',
    mode: '1v1',
    difficulty: 'easy',
    players: [{ profile: { name: 'ALFA' } }, { profile: { name: 'ALFA' } }],
    timer: null,
    closed: false
  };
  const result = { winner: 'left', leftScore: 5, rightScore: 2, maxRally: 3 };

  await Promise.all([
    manager.finishRoom(room, result),
    manager.finishRoom(room, result)
  ]);

  assert.equal(updates, 1);
  assert.equal(emitted.filter((message) => message.name === 'game-over').length, 1);
  assert.equal(room.closed, true);
});
