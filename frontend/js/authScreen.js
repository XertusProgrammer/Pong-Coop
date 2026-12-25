export async function getCurrentUser() {
  try {
    const response = await fetch('/api/auth/me', { cache: 'no-store' });
    if (!response.ok) return null;
    const data = await response.json();
    return data.user || null;
  } catch {
    return null;
  }
}

export function isTeapotCredentials(username, password) {
  return String(username).trim().toLowerCase() === 'teapot' && String(password) === '418';
}

export async function requireAuthentication() {
  const overlay = document.getElementById('authOverlay');
  const form = document.getElementById('authForm');
  const loginTab = document.getElementById('authLoginTab');
  const registerTab = document.getElementById('authRegisterTab');
  const title = document.getElementById('authTitle');
  const submit = document.getElementById('authSubmit');
  const password = document.getElementById('authPassword');
  const error = document.getElementById('authError');
  const username = document.getElementById('authUsername');
  const teapotOverlay = document.getElementById('teapotOverlay');
  const teapotFigure = document.getElementById('teapotFigure');
  const pinkCup = document.getElementById('pinkCup');
  const neonCup = document.getElementById('neonCup');
  const teapotStage = teapotOverlay.querySelector('.teapot-stage');
  const teapotBack = document.getElementById('teapotBack');
  let mode = 'login';

  const current = await getCurrentUser();
  if (current) {
    overlay.classList.add('hidden');
    return current;
  }

  overlay.classList.remove('hidden');
  function setMode(nextMode) {
    mode = nextMode;
    const registering = mode === 'register';
    loginTab.classList.toggle('active', !registering);
    registerTab.classList.toggle('active', registering);
    title.textContent = registering ? 'CREAR CUENTA' : 'INICIAR SESIÓN';
    submit.textContent = registering ? 'CREAR CUENTA' : 'ENTRAR';
    password.autocomplete = registering ? 'new-password' : 'current-password';
    error.textContent = '';
  }
  loginTab.addEventListener('click', () => setMode('login'));
  registerTab.addEventListener('click', () => setMode('register'));
  let teapotPourTimer;
  let teapotTurnTimer;
  const serveToCup = (faceRight) => {
    window.clearTimeout(teapotPourTimer);
    window.clearTimeout(teapotTurnTimer);
    teapotStage.classList.remove('pouring');
    teapotStage.classList.remove('face-left-target', 'face-right-target');
    const needsTurn = teapotStage.classList.contains('face-right') !== faceRight;
    teapotStage.classList.toggle('face-right', faceRight);
    teapotStage.classList.add(faceRight ? 'face-right-target' : 'face-left-target');

    const startPouring = () => {
      void teapotStage.offsetWidth;
      teapotStage.classList.add('pouring');
      teapotPourTimer = window.setTimeout(() => {
        teapotStage.classList.remove('pouring');
        teapotStage.classList.remove('face-left-target', 'face-right-target');
      }, 1400);
    };

    if (needsTurn) {
      teapotTurnTimer = window.setTimeout(startPouring, 650);
    } else {
      startPouring();
    }
  };
  pinkCup.addEventListener('click', () => serveToCup(false));
  neonCup.addEventListener('click', () => serveToCup(true));
  teapotFigure.addEventListener('click', (event) => event.preventDefault());
  teapotBack.addEventListener('click', () => teapotOverlay.classList.add('hidden'));

  return new Promise((resolve) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      error.textContent = '';
      if (mode === 'register' && isTeapotCredentials(username.value, password.value)) {
        await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: username.value, password: password.value })
        });
        teapotOverlay.classList.remove('hidden');
        return;
      }
      submit.disabled = true;
      const response = await fetch(mode === 'register' ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.value, password: password.value })
      });
      const data = await response.json().catch(() => ({}));
      submit.disabled = false;
      if (!response.ok) {
        error.textContent = data.error || 'No se pudo completar la operación.';
        return;
      }
      overlay.classList.add('hidden');
      resolve(data.user);
    });
  });
}

export async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' });
  window.location.reload();
}
