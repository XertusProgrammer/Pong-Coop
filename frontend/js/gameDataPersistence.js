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
      let settingsToApply = data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)
        ? data.settings
        : null;
      if (data.statsDB && typeof data.statsDB === 'object' && !Array.isArray(data.statsDB)) {
        setStatsDB(data.statsDB);
        if (ensureUniqueFriendCodes(getStatsDB())) saveStatsDB();
      }
      if (settingsToApply) {
        const sanitized = { ...settingsToApply };
        const profiles = getStatsDB();
        if (sanitized.p1Name && !profiles[String(sanitized.p1Name).trim().toUpperCase()]) {
          sanitized.p1Name = 'JUGADOR 1';
        }
        if (sanitized.p2Name && !profiles[String(sanitized.p2Name).trim().toUpperCase()]) {
          sanitized.p2Name = 'JUGADOR 2';
        }
        applyLoadedSettings(sanitized);
        if (sanitized.p1Name !== settingsToApply.p1Name || sanitized.p2Name !== settingsToApply.p2Name) {
          saveSettings();
        }
      }
      try {
        storage.setItem(settingsKey, JSON.stringify(getSettings()));
        storage.setItem(statsKey, JSON.stringify(getStatsDB()));
      } catch (error) {
        console.warn('No se pudo actualizar la caché local de la cuenta.', error);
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
