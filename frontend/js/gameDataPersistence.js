import { normalizeDataForRuntime } from '../../shared/dataSchema.js';

export function createGameDataPersistence({
  storage,
  settingsKey,
  statsKey,
  loadServerData,
  saveServerData,
  getSettings,
  getStatsDB,
  setStatsDB,
  applyLoadedSettings,
  ensureUniqueFriendCodes
}) {
  let serverSyncAvailable = false;

  function syncToServer() {
    if (!serverSyncAvailable) return;
    saveServerData({ settings: getSettings(), statsDB: getStatsDB() })
      .catch((error) => console.error('No se pudieron sincronizar los datos del juego.', error));
  }

  function loadSettings() {
    try {
      const raw = storage.getItem(settingsKey);
      if (raw) applyLoadedSettings(normalizeDataForRuntime({ settings: JSON.parse(raw), statsDB: {} }).settings);
    } catch (error) {
      // Ignorar errores de almacenamiento.
    }
  }

  function saveSettings(sync = true) {
    try {
      storage.setItem(settingsKey, JSON.stringify(getSettings()));
    } catch (error) {
      // Ignorar errores de almacenamiento.
    }
    if (sync) syncToServer();
  }

  function loadStatsDB() {
    try {
      const raw = storage.getItem(statsKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') setStatsDB(normalizeDataForRuntime({ settings: {}, statsDB: parsed }).statsDB);
      }
    } catch (error) {
      setStatsDB({});
    }
  }

  function saveStatsDB(sync = true) {
    try {
      storage.setItem(statsKey, JSON.stringify(getStatsDB()));
    } catch (error) {
      // Ignorar errores de almacenamiento.
    }
    if (sync) syncToServer();
  }

  function saveNetworkStatsDB() {
    try {
      storage.setItem(statsKey, JSON.stringify(getStatsDB()));
    } catch (error) {
      console.warn('No se pudieron actualizar las estadisticas locales.', error);
    }
  }

  async function loadFromServer() {
    const result = await loadServerData();
    serverSyncAvailable = result.available;
    if (!result.available) return;
    const data = result.data;
    if (data && typeof data === 'object') {
      if (data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)) {
        applyLoadedSettings(data.settings);
      }
      if (data.statsDB && typeof data.statsDB === 'object' && !Array.isArray(data.statsDB)) {
        setStatsDB(data.statsDB);
        if (ensureUniqueFriendCodes(getStatsDB())) saveStatsDB();
      }
    }
  }

  return {
    loadSettings,
    saveSettings,
    loadStatsDB,
    saveStatsDB,
    saveNetworkStatsDB,
    loadFromServer,
    isServerSyncAvailable: () => serverSyncAvailable
  };
}
