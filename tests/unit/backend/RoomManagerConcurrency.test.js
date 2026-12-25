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
