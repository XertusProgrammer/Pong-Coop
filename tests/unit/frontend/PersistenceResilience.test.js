import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameDataPersistence } from '../../../frontend/js/gameDataPersistence.js';

test('corrupt browser storage is isolated and does not stop the app', () => {
  const values = new Map([
    ['settings', '{malformed'],
    ['stats', '{malformed']
  ]);
  const state = { settings: { volume: 100 }, statsDB: { ORIGINAL: { name: 'ORIGINAL' } } };
  const persistence = createGameDataPersistence({
    storage: {
      getItem: (key) => values.get(key) || null,
      setItem: () => {}
    },
    settingsKey: 'settings',
    statsKey: 'stats',
    loadServerData: async () => ({ available: false }),
    saveServerData: async () => ({ ok: true }),
    getSettings: () => state.settings,
    getStatsDB: () => state.statsDB,
    setStatsDB: (statsDB) => { state.statsDB = statsDB; },
    applyLoadedSettings: (settings) => { state.settings = { ...state.settings, ...settings }; },
    ensureUniqueFriendCodes: () => false
  });

  persistence.loadSettings();
  persistence.loadStatsDB();

  assert.deepEqual(state.settings, { volume: 100 });
  assert.deepEqual(state.statsDB, {});
});

test('storage quota and server sync failures are non-fatal', async () => {
  const state = { settings: { volume: 75 }, statsDB: {} };
  const persistence = createGameDataPersistence({
    storage: {
      getItem: () => null,
      setItem: () => { throw new Error('storage quota exceeded'); }
    },
    settingsKey: 'settings',
    statsKey: 'stats',
    loadServerData: async () => { throw new Error('offline'); },
    saveServerData: async () => { throw new Error('offline'); },
    getSettings: () => state.settings,
    getStatsDB: () => state.statsDB,
    setStatsDB: (statsDB) => { state.statsDB = statsDB; },
    applyLoadedSettings: (settings) => { state.settings = { ...state.settings, ...settings }; },
    ensureUniqueFriendCodes: () => false
  });

  assert.doesNotThrow(() => persistence.saveSettings(false));
  assert.doesNotThrow(() => persistence.saveStatsDB(false));
  await assert.rejects(persistence.loadFromServer(), /offline/);
});
