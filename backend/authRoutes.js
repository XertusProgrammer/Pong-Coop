export function parseCookies(cookieHeader) {
  const cookies = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return cookies;
}

export function sessionToken(request) {
  return parseCookies(request.headers.cookie).pong_session;
}

function sessionCookie(token, expiresAt) {
  return `pong_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))}`;
}

export function registerAuthRoutes(app, accountStore) {
  app.post('/api/auth/register', (request, response) => {
    const username = String(request.body?.username || '').trim().toLowerCase();
    const password = String(request.body?.password || '');
    if (username === 'teapot' && password === '418') {
      response.status(418).json({ ok: false, error: "I'm a teapot." });
      return;
    }
    try {
      const user = accountStore.register(request.body?.username, request.body?.password);
      const session = accountStore.createSession(user.id);
      response.setHeader('Set-Cookie', sessionCookie(session.token, session.expiresAt));
      response.status(201).json({ ok: true, user: { username: user.username } });
    } catch (error) {
      const status = error.code === 'USERNAME_EXISTS' ? 409 : error.code === 'VALIDATION' ? 400 : 500;
      response.status(status).json({ ok: false, error: status === 500 ? 'No se pudo crear la cuenta.' : error.message });
    }
  });

  app.post('/api/auth/login', (request, response) => {
    const user = accountStore.authenticate(request.body?.username, request.body?.password);
    if (!user) {
      response.status(401).json({ ok: false, error: 'Usuario o contraseña incorrectos.' });
      return;
    }
    const session = accountStore.createSession(user.id);
    response.setHeader('Set-Cookie', sessionCookie(session.token, session.expiresAt));
    response.json({ ok: true, user: { username: user.username } });
  });

  app.post('/api/auth/logout', (request, response) => {
    accountStore.deleteSession(sessionToken(request));
    response.setHeader('Set-Cookie', 'pong_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    response.json({ ok: true });
  });

  app.get('/api/auth/me', (request, response) => {
    const user = accountStore.getUserBySession(sessionToken(request));
    if (!user) {
      response.status(401).json({ ok: false });
      return;
    }
    response.json({ ok: true, user: { username: user.username } });
  });
}
