export async function getCurrentUser() {
  const response = await fetch('/api/auth/me', { cache: 'no-store' });
  if (!response.ok) return null;
  const data = await response.json();
  return data.user || null;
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

  return new Promise((resolve) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      error.textContent = '';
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
