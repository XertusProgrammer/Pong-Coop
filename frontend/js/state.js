const DATA_ENDPOINT = '/api/datos';
import { normalizeDataForRuntime, normalizeDataForStorage } from '../../shared/dataSchema.js';
import { FRIEND_CODE_PATTERN } from '../../shared/friendCodes.js';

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

export async function requestFriendCode(profileName) {
  const response = await fetch('/api/friend-code', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profileName })
  });
  if (!response.ok) throw new Error(`POST /api/friend-code: ${response.status}`);
  const result = await response.json();
  if (!result || !FRIEND_CODE_PATTERN.test(result.friendCode || '')) {
    throw new Error('El servidor devolvió un código de amigo no válido.');
  }
  return result.friendCode;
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
