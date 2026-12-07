const DATA_ENDPOINT = '/api/datos';
import { normalizeDataForRuntime, normalizeDataForStorage } from '../../shared/dataSchema.js';

export async function loadServerData() {
  try {
    const response = await fetch(DATA_ENDPOINT, { cache: 'no-store' });
    if (!response.ok) throw new Error(`GET ${DATA_ENDPOINT}: ${response.status}`);
    const data = normalizeDataForRuntime(await response.json());
    return { available: true, data };
  } catch (error) {
    return { available: false, error };
  }
}

export async function saveServerData(data) {
  const normalized = normalizeDataForStorage(data);
  const response = await fetch(DATA_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(normalized)
  });
  if (!response.ok) throw new Error(`POST ${DATA_ENDPOINT}: ${response.status}`);
  return response.json();
}

export function getProfileChoices(statsDB) {
  return Object.values(statsDB || {}).map((profile) => ({
    name: profile.name,
    color: profile.color,
    lurkSkin: Boolean(profile.lurkSkin),
    rogerSkin: Boolean(profile.rogerSkin),
    lurkUnlocked: Boolean(profile.lurkUnlocked),
    rogerUnlocked: Boolean(profile.rogerUnlocked)
  }));
}
