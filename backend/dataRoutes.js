import { randomBytes } from 'node:crypto';
import { FRIEND_CODE_PATTERN, generateFriendCode, normalizeFriendCode } from '../shared/friendCodes.js';
import { normalizeDataForRuntime, normalizeDataForStorage } from '../shared/dataSchema.js';
import { sessionToken } from './authRoutes.js';

function normalizeFriendCodes(statsDB) {
  const usedCodes = new Set();
  for (const profile of Object.values(statsDB)) {
    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) continue;
    const code = normalizeFriendCode(profile.friendCode);
    if (!profile.friendCodeIssued || !FRIEND_CODE_PATTERN.test(code) || usedCodes.has(code)) {
      profile.friendCode = generateFriendCode(usedCodes, randomBytes);
      profile.friendCodeIssued = true;
    } else {
      profile.friendCode = code;
    }
    usedCodes.add(profile.friendCode);
  }
}

function validateData(payload) {
  return payload && typeof payload === 'object' &&
    payload.settings && typeof payload.settings === 'object' && !Array.isArray(payload.settings) &&
    payload.statsDB && typeof payload.statsDB === 'object' &&
    !Array.isArray(payload.statsDB);
}

export function registerDataRoutes(app, accountStore) {
  function authenticatedUser(request, response) {
    const user = accountStore.getUserBySession(sessionToken(request));
    if (!user) {
      response.status(401).json({ ok: false, error: 'Debes iniciar sesión.' });
      return null;
    }
    return user;
  }

  app.use('/api/datos', async (request, response, next) => {
    try {
      const user = authenticatedUser(request, response);
      if (!user) return;
      if (request.method === 'GET') {
        response.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
        const data = accountStore.readPlayerData(user.id);
        if (!data || (!data.settings && !data.statsDB)) {
          response.json({});
          return;
        }
        response.json(normalizeDataForRuntime(data));
        return;
      }
      if (request.method === 'POST') {
        if (!validateData(request.body)) {
          response.status(400).json({ ok: false, error: 'El cuerpo debe contener settings y statsDB.' });
          return;
        }
        const normalized = normalizeDataForStorage(request.body);
        const runtime = normalizeDataForRuntime(normalized);
        normalizeFriendCodes(runtime.statsDB);
        accountStore.writePlayerData(user.id, normalizeDataForStorage(runtime));
        response.json({ ok: true });
        return;
      }
      response.set('Allow', 'GET, POST').sendStatus(405);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/friend-code', async (request, response, next) => {
    try {
      const user = authenticatedUser(request, response);
      if (!user) return;
      const profileName = typeof request.body?.profileName === 'string'
        ? request.body.profileName.trim().toUpperCase().slice(0, 12)
        : '';
      if (!profileName) {
        response.status(400).json({ ok: false, error: 'El perfil es obligatorio.' });
        return;
      }
      const data = accountStore.readPlayerData(user.id) || {};
      const runtime = normalizeDataForRuntime(data);
      const profiles = runtime.statsDB;
      if (!profiles || !Object.prototype.hasOwnProperty.call(profiles, profileName)) {
        response.status(404).json({ ok: false, error: 'No se encontró el perfil.' });
        return;
      }
      const profile = profiles[profileName];
      if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
        response.status(404).json({ ok: false, error: 'No se encontró el perfil.' });
        return;
      }
      const usedCodes = new Set(Object.values(profiles)
        .filter((other) => other && other !== profile && FRIEND_CODE_PATTERN.test(other.friendCode || ''))
        .map((other) => other.friendCode));
      const current = normalizeFriendCode(profile.friendCode);
      let friendCode;
      if (profile.friendCodeIssued && FRIEND_CODE_PATTERN.test(current) && !usedCodes.has(current)) {
        friendCode = current;
      } else {
        friendCode = generateFriendCode(usedCodes, randomBytes);
      }
      profile.friendCode = friendCode;
      profile.friendCodeIssued = true;
      accountStore.writePlayerData(user.id, normalizeDataForStorage(runtime));
      if (!friendCode) {
        response.status(404).json({ ok: false, error: 'No se encontró el perfil.' });
        return;
      }
      response.json({ ok: true, friendCode });
    } catch (error) {
      next(error);
    }
  });
}
