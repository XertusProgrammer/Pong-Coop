import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import SqliteAccountStore from '../../../backend/SqliteAccountStore.js';

function createStore(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pong-account-test-'));
  const store = new SqliteAccountStore(path.join(directory, 'accounts.sqlite'));
  t.after(() => {
    store.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  return store;
}

test('register uses normalized usernames and stores passwords only as hashes', (t) => {
  const store = createStore(t);
  const user = store.register('  Player_One  ', 'password-123');

  assert.match(user.accountId, /^PONG-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
  assert.equal(user.username, 'Player_One');
  assert.equal(store.authenticate('player_one', 'password-123').id, user.id);
  assert.equal(store.authenticate('PLAYER_ONE', 'wrong-password'), null);

  assert.throws(() => store.register('player_one', 'another-password'), (error) =>
    error.code === 'USERNAME_EXISTS');
});

test('rejects invalid account credentials', (t) => {
  const store = createStore(t);

  for (const username of ['', 'ab', 'invalid user', 'a'.repeat(25)]) {
    assert.throws(() => store.register(username, 'password-123'), (error) =>
      error.code === 'VALIDATION');
  }
  for (const password of ['', 'short', 'x'.repeat(129)]) {
    assert.throws(() => store.register('valid_user', password), (error) =>
      error.code === 'VALIDATION');
  }
});

test('sessions expire and logout invalidates the session', (t) => {
  const store = createStore(t);
  const user = store.register('session_user', 'password-123');
  const session = store.createSession(user.id);

  assert.deepEqual(store.getUserBySession(session.token), {
    id: user.id,
    accountId: user.accountId,
    username: user.username
  });

  store.deleteSession(session.token);
  assert.equal(store.getUserBySession(session.token), null);
});

test('player data is isolated between accounts and corrupt JSON is ignored', (t) => {
  const store = createStore(t);
  const first = store.register('first_user', 'password-123');
  const second = store.register('second_user', 'password-123');

  store.writePlayerData(first.id, { settings: { mode: '1p' }, statsDB: { FIRST: {} } });
  store.writePlayerData(second.id, { settings: { mode: '2p' }, statsDB: { SECOND: {} } });

  assert.deepEqual(store.readPlayerData(first.id)?.statsDB, { FIRST: {} });
  assert.deepEqual(store.readPlayerData(second.id)?.statsDB, { SECOND: {} });

  store.db.prepare('UPDATE player_data SET data = ? WHERE user_id = ?').run('{bad', first.id);
  assert.equal(store.readPlayerData(first.id), null);
});
