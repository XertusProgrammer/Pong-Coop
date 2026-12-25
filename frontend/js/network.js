import { bindMultiplayerMenuEntry } from './ui/menuUI.js';
import { populateProfilePicker } from './ui/settingsUI.js';
import { applyNetworkStats } from './ui/statsUI.js';
import { renderLobbyPlayers } from './ui/customMatchUI.js';
import { getProfileChoices } from './state.js';

export function initializeNetwork(gameApi) {
  if (typeof window.io !== 'function') {
    throw new Error('Socket.IO no está disponible. Inicia el servidor desde npm start.');
  }

  const socket = window.io();
  const overlay = document.getElementById('multiplayerOverlay');
  const menuOverlay = document.getElementById('menuOverlay');
  const homeScreen = document.getElementById('multiplayerHomeScreen');
  const hostScreen = document.getElementById('multiplayerHostScreen');
  const joinScreen = document.getElementById('multiplayerJoinScreen');
  const modeSelect = document.getElementById('multiplayerMode');
  const difficultySelect = document.getElementById('multiplayerDifficulty');
  const difficultyField = document.getElementById('multiplayerDifficultyField');
  const customSettingsButton = document.getElementById('multiplayerCustomSettings');
  const hostProfileSelect = document.getElementById('multiplayerHostProfile');
  const joinProfileSelect = document.getElementById('multiplayerJoinProfile');
  const roomCodeInput = document.getElementById('multiplayerRoomCode');
  const roomCodeDisplay = document.getElementById('multiplayerRoomCodeDisplay');
  const copyRoomCodeButton = document.getElementById('multiplayerCopyRoomCode');
  const roomPanel = document.getElementById('multiplayerRoomPanel');
  const roomStatus = document.getElementById('multiplayerRoomStatus');
  const playerList = document.getElementById('multiplayerPlayers');
  const errorLabel = document.getElementById('multiplayerError');
  const readyButton = document.getElementById('multiplayerReady');
  const createButton = document.getElementById('multiplayerCreateRoom');
  const joinButton = document.getElementById('multiplayerJoinRoom');
  const closeButton = document.getElementById('multiplayerClose');
  const canvas = document.getElementById('gameCanvas');
  let activeLobbyScreen = hostScreen;
  let customSettingsFromMultiplayer = false;

  let roomInfo = null;
  let roomActive = false;
  let ready = false;
  let connected = false;
  let pointerY = null;
  const pressed = { up: false, down: false };

  function showError(message) {
    errorLabel.textContent = message || '';
  }

  function updateProfileOptions() {
    const data = gameApi.getProfiles();
    const profiles = getProfileChoices(data.statsDB);
    const preferredHost = hostProfileSelect.value || data.settings?.p1Name;
    const preferredJoin = joinProfileSelect.value || data.settings?.p1Name;
    populateProfilePicker(hostProfileSelect, profiles, preferredHost);
    populateProfilePicker(joinProfileSelect, profiles, preferredJoin);
    if (profiles.length === 0) showError('No hay perfiles guardados. Crea un perfil antes de jugar en multijugador.');
  }

  function showScreen(screen) {
    homeScreen.classList.toggle('hidden', screen !== homeScreen);
    hostScreen.classList.toggle('hidden', screen !== hostScreen);
    joinScreen.classList.toggle('hidden', screen !== joinScreen);
    roomPanel.classList.add('hidden');
    activeLobbyScreen = screen;
  }

  function updateModeOptions() {
    difficultyField.classList.toggle('hidden', modeSelect.value !== 'coop');
    customSettingsButton.classList.toggle('hidden', modeSelect.value !== 'custom');
  }

  function openLobby() {
    updateProfileOptions();
    showScreen(homeScreen);
    showError('');
    menuOverlay.classList.add('hidden');
    overlay.classList.remove('hidden');
  }

  function resetLobby() {
    roomInfo = null;
    ready = false;
    roomActive = false;
    roomPanel.classList.add('hidden');
    showScreen(activeLobbyScreen);
    readyButton.disabled = false;
    readyButton.textContent = 'MARCAR COMO LISTO';
    playerList.replaceChildren();
    roomCodeDisplay.textContent = '';
    copyRoomCodeButton.classList.add('hidden');
  }

  function enterRoom(payload) {
    roomInfo = { code: payload.code, mode: payload.mode, difficulty: payload.difficulty, slot: payload.slot };
    ready = false;
    homeScreen.classList.add('hidden');
    hostScreen.classList.add('hidden');
    joinScreen.classList.add('hidden');
    roomPanel.classList.remove('hidden');
    roomCodeDisplay.textContent = payload.code;
    copyRoomCodeButton.classList.toggle('hidden', payload.slot !== 0);
    copyRoomCodeButton.textContent = 'COPIAR CÓDIGO';
    roomStatus.textContent = 'Esperando al segundo jugador...';
    renderLobbyPlayers(playerList, payload.players || [], payload.slot);
    showError('');
  }

  function updateRoom(payload) {
    if (!roomInfo) return;
    renderLobbyPlayers(playerList, payload.players || [], roomInfo.slot);
    const ownPlayer = (payload.players || []).find((player) => player.slot === roomInfo.slot);
    ready = Boolean(ownPlayer && ownPlayer.ready);
    readyButton.textContent = ready ? 'CANCELAR LISTO' : 'MARCAR COMO LISTO';
    readyButton.disabled = payload.players.length < 2;
    if (payload.players.length < 2) roomStatus.textContent = 'Esperando al segundo jugador...';
    else if (payload.canStart) roomStatus.textContent = 'Ambos listos. Iniciando partida...';
    else roomStatus.textContent = 'Los dos dispositivos están conectados. Confirma que estás listo.';
  }

  function sendInput() {
    if (!roomActive || !gameApi.isNetworkControlled()) return;
    socket.emit('player-input', {
      up: pressed.up,
      down: pressed.down,
      y: pointerY
    });
  }

  function handlePointer(clientY) {
    if (!roomActive || !gameApi.isNetworkControlled()) return;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.height <= 0) return;
    pointerY = Math.max(0, Math.min(560, ((clientY - bounds.top) / bounds.height) * 560));
  }

  bindMultiplayerMenuEntry(openLobby);
  document.getElementById('multiplayerShowHost').addEventListener('click', () => {
    showScreen(hostScreen);
    showError('');
  });
  document.getElementById('multiplayerShowJoin').addEventListener('click', () => {
    showScreen(joinScreen);
    showError('');
  });
  document.getElementById('multiplayerHostBack').addEventListener('click', () => showScreen(homeScreen));
  document.getElementById('multiplayerJoinBack').addEventListener('click', () => showScreen(homeScreen));
  modeSelect.addEventListener('change', updateModeOptions);
  updateModeOptions();
  customSettingsButton.addEventListener('click', () => {
    customSettingsFromMultiplayer = true;
    overlay.classList.add('hidden');
    gameApi.openCustomMatch();
  });
  document.getElementById('btnCloseCustomMatch').addEventListener('click', () => {
    if (!customSettingsFromMultiplayer) return;
    customSettingsFromMultiplayer = false;
    overlay.classList.remove('hidden');
  });

  createButton.addEventListener('click', () => {
    if (!connected) return showError('No hay conexión con el servidor.');
    if (!hostProfileSelect.value) return showError('Selecciona un perfil guardado.');
    const payload = {
      mode: modeSelect.value,
      difficulty: difficultySelect.value,
      profileName: hostProfileSelect.value,
      visuals: gameApi.getMatchVisuals()
    };
    if (modeSelect.value === 'custom') {
      const customMatch = gameApi.getProfiles().settings.customMatch;
      const playerTypes = [...customMatch.leftTeam, ...customMatch.rightTeam].map((slot) => slot.type);
      if (!customMatch.spectator && (!playerTypes.includes('p1') || !playerTypes.includes('p2'))) {
        return showError('Asigna al anfitrión y al segundo jugador en el configurador, o activa el modo espectador.');
      }
      payload.customMatch = customMatch;
    }
    socket.emit('create-room', payload);
  });

  joinButton.addEventListener('click', () => {
    if (!connected) return showError('No hay conexión con el servidor.');
    if (!joinProfileSelect.value) return showError('Selecciona un perfil guardado.');
    socket.emit('join-room', {
      code: roomCodeInput.value,
      profileName: joinProfileSelect.value
    });
  });

  readyButton.addEventListener('click', () => {
    if (!roomInfo) return;
    socket.emit('player-ready', { ready: !ready });
  });

  copyRoomCodeButton.addEventListener('click', async () => {
    if (!roomInfo || roomInfo.slot !== 0) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(roomInfo.code);
      } else {
        const temporaryInput = document.createElement('textarea');
        temporaryInput.value = roomInfo.code;
        temporaryInput.setAttribute('readonly', '');
        temporaryInput.style.position = 'fixed';
        temporaryInput.style.opacity = '0';
        document.body.append(temporaryInput);
        let copied = false;
        try {
          temporaryInput.focus();
          temporaryInput.select();
          copied = document.execCommand('copy');
        } finally {
          temporaryInput.remove();
        }
        if (!copied) throw new Error('El navegador no permitió copiar el código.');
      }
      copyRoomCodeButton.textContent = 'CÓDIGO COPIADO';
      window.setTimeout(() => {
        if (roomInfo) copyRoomCodeButton.textContent = 'COPIAR CÓDIGO';
      }, 1600);
    } catch (error) {
      console.error('No se pudo copiar el código de la sala.', error);
      showError('No se pudo copiar el código. Selecciónalo y cópialo manualmente.');
    }
  });

  closeButton.addEventListener('click', () => {
    if (roomInfo) socket.emit('leave-room');
    resetLobby();
    overlay.classList.add('hidden');
    gameApi.setNetworkInactive();
    gameApi.returnToMenu();
  });

  document.getElementById('btnMenu').addEventListener('click', () => {
    if (roomInfo) socket.emit('leave-room');
    resetLobby();
  });

  socket.on('connect', () => {
    connected = true;
    if (errorLabel.textContent === 'No hay conexión con el servidor.') showError('');
  });
  socket.on('disconnect', () => {
    connected = false;
    if (roomInfo) {
      resetLobby();
      overlay.classList.add('hidden');
      if (gameApi.isNetworkControlled()) gameApi.returnToMenu();
      showError('Se perdió la conexión con el servidor.');
    }
  });

  socket.on('room-created', enterRoom);
  socket.on('room-joined', enterRoom);
  socket.on('room-state', updateRoom);
  socket.on('room-error', ({ message }) => showError(message));
  socket.on('room-closed', ({ message }) => {
    showError(message);
    resetLobby();
    overlay.classList.add('hidden');
    if (gameApi.isNetworkControlled()) gameApi.returnToMenu();
  });

  socket.on('game-start', (match) => {
    if (!roomInfo) return;
    roomActive = true;
    overlay.classList.add('hidden');
    gameApi.beginNetworkMatch({
      mode: match.mode,
      difficulty: match.difficulty,
      customMatch: match.customMatch,
      slot: roomInfo.slot,
      players: match.players,
      visuals: match.visuals
    });
  });

  socket.on('game-state', (snapshot) => {
    if (!roomActive) return;
    gameApi.handleNetworkEvents(snapshot.events);
    gameApi.renderNetworkSnapshot(snapshot);
  });

  socket.on('game-over', (result) => {
    roomActive = false;
    if (result.data) applyNetworkStats(result.data, gameApi);
    gameApi.finishNetworkMatch(result);
  });

  window.addEventListener('keydown', (event) => {
    if (!roomActive) return;
    if (event.code === 'KeyW' || event.code === 'ArrowUp') {
      pressed.up = true;
      pointerY = null;
    }
    if (event.code === 'KeyS' || event.code === 'ArrowDown') {
      pressed.down = true;
      pointerY = null;
    }
    if (event.code === 'ArrowUp' || event.code === 'ArrowDown') event.preventDefault();
    sendInput();
  });
  window.addEventListener('keyup', (event) => {
    if (!roomActive) return;
    if (event.code === 'KeyW' || event.code === 'ArrowUp') pressed.up = false;
    if (event.code === 'KeyS' || event.code === 'ArrowDown') pressed.down = false;
    sendInput();
  });
  window.addEventListener('blur', () => {
    pressed.up = false;
    pressed.down = false;
    sendInput();
  });
  canvas.addEventListener('mousemove', (event) => handlePointer(event.clientY));
  canvas.addEventListener('touchstart', (event) => {
    if (event.touches[0]) handlePointer(event.touches[0].clientY);
  }, { passive: true });
  canvas.addEventListener('touchmove', (event) => {
    if (event.touches[0]) handlePointer(event.touches[0].clientY);
  }, { passive: true });
  window.setInterval(sendInput, 1000 / 30);

  const networkApi = {
    socket,
    openLobby,
    markDebugUsed: () => {
      if (roomActive && roomInfo?.slot === 0) socket.emit('debug-action', { action: 'enabled' });
    },
    sendDebugAction: (action) => {
      if (roomActive && roomInfo?.slot === 0) socket.emit('debug-action', { action });
    },
    leave: () => {
      if (roomInfo) socket.emit('leave-room');
      resetLobby();
    }
  };
  if (window.__PONG_ENABLE_TEST_HOOKS__) {
    window.__testNetworkApi = { socket: networkApi.socket };
  }
  return networkApi;
}
