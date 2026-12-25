import { initializeNetwork } from './network.js';
import { configureAudio, ensureAudioContext, playTone, playPaddleSound, playWallSound, playScoreSound, playVictoryFanfare, playButtonSound } from './audio.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT, BALL_BASE_SPEED, LURK_PADDLE_HEIGHT, LURK_PADDLE_WIDTH, LURK_SHOT_MULTIPLIER, LURK_BOSS_COLOR, ROGER_PADDLE_HEIGHT, ROGER_PADDLE_WIDTH, ROGER_BOSS_COLOR, ROGY_COMPANION_COLOR, ROGY_PADDLE_HEIGHT, ROGY_PADDLE_WIDTH, MAX_ROGERS_PER_TEAM, AI_FIXED_COLOR, HUMAN_PADDLE_SIZES, AI_PROFILES, ROGY_SPEED_PROFILES } from '../../shared/game/constants.js';
import { loadServerData, saveServerData } from './state.js';
import { requireAuthentication, logout } from './authScreen.js';
import { createGameDataPersistence } from './gameDataPersistence.js';
import { FRIEND_CODE_PATTERN, generateFriendCode, normalizeFriendCode } from '../../shared/friendCodes.js';
import { applyMatchStats, resolveLocalMatchFinish } from './game/matchStats.js';
import { createNetworkMatch } from './game/networkMatch.js';
import {
  countHumanPlayersInMatch as countPlayersInMatch,
  createBallReset,
  createPaddleBuilder,
  getSpeedFactorForMatch as getSpeedFactorForConfig
} from './game/localMatch.js';
import { bindGameInputEvents } from './game/inputController.js';
import { createCanvasRenderer } from './game/canvasRenderer.js';
import { createMenuScreen } from './ui/menuScreen.js';
import { createSettingsScreen } from './ui/settingsScreen.js';
import { createStatsScreen } from './ui/statsScreen.js';
import { createCustomMatchScreen } from './ui/customMatchScreen.js';
import { updateAIPaddles, updateRogyPaddles } from './game/aiController.js';
import { createLocalSimulation } from './game/localSimulation.js';
import { spawnParticles as spawnEffectParticles, triggerShake as triggerEffectShake, updateEffects } from './game/effects.js';
import { createEmptyStatsBucket } from '../../shared/game/matchStats.js';
import {
  addPlayerGold as addGoldToProfile,
  ensurePlayerProfile as ensureProfile,
  enforceProfileOwnership,
  hasPlayerDefeatedLurk as profileHasDefeatedLurk,
  hasPlayerDefeatedRoger as profileHasDefeatedRoger,
  isDifficultyUnlocked as isProfileDifficultyUnlocked
} from './profiles/profileRules.js';

(function () {
      'use strict';
      let networkApi = null;

      /* ------------------------------------------------------------------------
         1. REFERENCIAS AL DOM Y CONSTANTES GLOBALES DEL MOTOR
         ------------------------------------------------------------------------ */
      const canvas = document.getElementById('gameCanvas');
      const ctx = canvas.getContext('2d');
      const arenaContainer = document.getElementById('arenaContainer');
      const modeBadge = document.getElementById('modeBadge');
      const btnMenu = document.getElementById('btnMenu');
      const btnPause = document.getElementById('btnPause');
      const labelPause = document.getElementById('labelPause');
      const btnAudio = document.getElementById('btnAudio');
      const iconSoundOn = document.getElementById('iconSoundOn');
      const iconSoundOff = document.getElementById('iconSoundOff');
      const btnVolDown = document.getElementById('btnVolDown');
      const volSlider = document.getElementById('volSlider');
      const btnVolUp = document.getElementById('btnVolUp');
      const volPctLabel = document.getElementById('volPctLabel');
      const btnFullscreen = document.getElementById('btnFullscreen');
      const iconFsEnter = document.getElementById('iconFsEnter');
      const iconFsExit = document.getElementById('iconFsExit');
      const labelFullscreen = document.getElementById('labelFullscreen');

      const debugPanel = document.getElementById('debugPanel');
      const dbgSpeed = document.getElementById('dbgSpeed');
      const dbgHits = document.getElementById('dbgHits');
      const dbgPhase = document.getElementById('dbgPhase');
      const dbgPaddleSize = document.getElementById('dbgPaddleSize');
      const dbgAILapse = document.getElementById('dbgAILapse');
      const toastMsg = document.getElementById('toastMsg');

      const menuOverlay = document.getElementById('menuOverlay');
      const mainDifficultySection = document.getElementById('mainDifficultySection');
      const diffUnlockHint = document.getElementById('diffUnlockHint');
      const difficultyGrid = document.getElementById('difficultyGrid');
      const btnDiffNormal = document.getElementById('btnDiffNormal');
      const btnDiffHard = document.getElementById('btnDiffHard');
      const btnDiffImpossible = document.getElementById('btnDiffImpossible');
      const btnDiffRoger = document.getElementById('btnDiffRoger');
      const customModePreviewBox = document.getElementById('customModePreviewBox');
      const customBannerTitle = document.getElementById('customBannerTitle');
      const customBannerDetails = document.getElementById('customBannerDetails');
      const btnOpenCustomMatch = document.getElementById('btnOpenCustomMatch');
      const bossScoreRuleBox = document.getElementById('bossScoreRuleBox');
      const bossScoreRuleInner = document.getElementById('bossScoreRuleInner');
      const bossScoreRuleText = document.getElementById('bossScoreRuleText');
      const playersPreviewBar = document.getElementById('playersPreviewBar');
      const btnOpenSettings = document.getElementById('btnOpenSettings');
      const btnOpenStats = document.getElementById('btnOpenStats');
      const btnStartGame = document.getElementById('btnStartGame');

      const menuDebugBox = document.getElementById('menuDebugBox');
      const menuDebugPlayerSelect = document.getElementById('menuDebugPlayerSelect');
      const btnMenuDebugToggleSkin = document.getElementById('btnMenuDebugToggleSkin');
      const btnMenuDebugUnlockDiffs = document.getElementById('btnMenuDebugUnlockDiffs');
      const btnMenuDebugToggleRoger = document.getElementById('btnMenuDebugToggleRoger');
      const btnMenuDebugAddGold = document.getElementById('btnMenuDebugAddGold');
      const btnMenuDebugResetGold = document.getElementById('btnMenuDebugResetGold');
      const controlsSummary = document.getElementById('controlsSummary');

      const settingsOverlay = document.getElementById('settingsOverlay');
      const nameP1Input = document.getElementById('nameP1');
      const swatchesP1 = document.getElementById('swatchesP1');
      const settingsTabs = document.querySelectorAll('[data-settings-tab]');
      const settingsPlayerButtons = document.querySelectorAll('[data-settings-player]');
      const settingsPanes = document.querySelectorAll('[data-settings-pane]');
      const settingsSectionEyebrow = document.getElementById('settingsSectionEyebrow');
      const settingsSectionTitle = document.getElementById('settingsSectionTitle');
      const settingsPlayerChip = document.getElementById('settingsPlayerChip');
      const profileAgeInput = document.getElementById('profileAge');
      const profileFriendCodeInput = document.getElementById('profileFriendCode');
      const btnCopyFriendCode = document.getElementById('btnCopyFriendCode');
      const profileDescriptionInput = document.getElementById('profileDescription');
      const profileGoalSound = document.getElementById('profileGoalSound');
      const profileVictorySound = document.getElementById('profileVictorySound');
      const btnPreviewGoalSound = document.getElementById('btnPreviewGoalSound');
      const btnPreviewVictorySound = document.getElementById('btnPreviewVictorySound');
      const settingsSoundPlayerName = document.getElementById('settingsSoundPlayerName');
      const profileAvatarInput = document.getElementById('profileAvatarInput');
      const profileAvatarPreview = document.getElementById('profileAvatarPreview');
      const btnRemoveAvatar = document.getElementById('btnRemoveAvatar');
      const paddleChoices = document.getElementById('paddleChoices');
      const arenaChoices = document.getElementById('arenaChoices');
      const arenaBorderChoices = document.getElementById('arenaBorderChoices');
      const ballChoices = document.getElementById('ballChoices');
      const settingsMatchPreview = document.getElementById('settingsMatchPreview');
      const settingsPreviewPaddle = settingsMatchPreview.querySelector('[data-battle-paddle-preview]');
      const settingsPreviewCaption = document.getElementById('settingsPreviewCaption');
      const settingsAvatarP1 = document.getElementById('settingsAvatarP1');
      const settingsAvatarP2 = document.getElementById('settingsAvatarP2');
      const btnCloseSettings = document.getElementById('btnCloseSettings');
      const btnCancelSettings = document.getElementById('btnCancelSettings');

      const statsOverlay = document.getElementById('statsOverlay');
      const statsMasterDetailContainer = document.getElementById('statsMasterDetailContainer');
      const btnCloseStats = document.getElementById('btnCloseStats');
      const confirmDeleteBackdrop = document.getElementById('confirmDeleteBackdrop');
      const confirmDeleteText = document.getElementById('confirmDeleteText');
      const btnConfirmDeleteNo = document.getElementById('btnConfirmDeleteNo');
      const btnConfirmDeleteYes = document.getElementById('btnConfirmDeleteYes');

      const customMatchOverlay = document.getElementById('customMatchOverlay');
      const btnToggleSpectator = document.getElementById('btnToggleSpectator');
      const customLeftSlotsList = document.getElementById('customLeftSlotsList');
      const customRightSlotsList = document.getElementById('customRightSlotsList');
      const btnCloseCustomMatch = document.getElementById('btnCloseCustomMatch');

      const pauseOverlay = document.getElementById('pauseOverlay');
      const btnResume = document.getElementById('btnResume');
      const btnRestartFromPause = document.getElementById('btnRestartFromPause');
      const btnMenuFromPause = document.getElementById('btnMenuFromPause');

      const victoryOverlay = document.getElementById('victoryOverlay');
      const winnerTitle = document.getElementById('winnerTitle');
      const debugVictoryBanner = document.getElementById('debugVictoryBanner');
      const finalScoreP1 = document.getElementById('finalScoreP1');
      const finalScoreP2 = document.getElementById('finalScoreP2');
      const statMaxRally = document.getElementById('statMaxRally');
      const statMaxSpeed = document.getElementById('statMaxSpeed');
      const btnPlayAgain = document.getElementById('btnPlayAgain');
      const btnStatsFromVictory = document.getElementById('btnStatsFromVictory');
      const btnMenuFromVictory = document.getElementById('btnMenuFromVictory');
      const footerHint = document.getElementById('footerHint');

      const STORAGE_SETTINGS_KEY = 'pong_arcade_neon_settings_v5';
      const STORAGE_STATS_KEY = 'pong_arcade_neon_stats_v5';
      const PROFILE_COLOR_NAMES = new Map([
        ['#00f3ff', 'Celeste'],
        ['#39ff14', 'Verde lima'],
        ['#ffe600', 'Amarillo'],
        ['#ff6a00', 'Naranja'],
        ['#3b82f6', 'Azul'],
        ['#f1f5f9', 'Blanco'],
        [LURK_BOSS_COLOR.toLowerCase(), 'Rojo'],
        [ROGER_BOSS_COLOR.toLowerCase(), 'Morado'],
        [ROGY_COMPANION_COLOR.toLowerCase(), 'Rosa'],
        [AI_FIXED_COLOR, 'Fucsia'],
        ['#000000', 'Negro'],
        ['#050811', 'Negro']
      ]);

      /* ------------------------------------------------------------------------
         2. ESTADO DEL JUEGO, CONFIGURACIÓN Y PERSISTENCIA
         ------------------------------------------------------------------------ */
      let settings = {
        mode: '2p_coop',
        difficulty: 'easy',
        p1Name: 'JUGADOR 1',
        p2Name: 'JUGADOR 2',
        p1Color: '#00f3ff',
        p2Color: '#39ff14',
        p1LurkSkin: false,
        p2LurkSkin: false,
        p1RogerSkin: false,
        p2RogerSkin: false,
        arenaTheme: 'neon',
        arenaBorderColor: '#00f3ff',
        ballStyle: 'simple',
        ballColor: '#ffffff',
        trailColor: '#00f3ff',
        muted: false,
        volume: 100,
        customMatch: {
          spectator: false,
          leftTeam: [
            { type: 'p1', diff: 'normal' },
            { type: 'ai', diff: 'easy' }
          ],
          rightTeam: [
            { type: 'ai', diff: 'easy' },
            { type: 'ai', diff: 'easy' }
          ]
        }
      };

      configureAudio(() => settings);
      let statsDB = {};
      let menuScreen = null;
      let settingsScreen = null;
      let statsScreen = null;
      let customMatchScreen = null;

      let menuDebugMode = false;
      let debugMode = false;
      let usedDebugInCurrentMatch = false;
      let gameState = 'menu';

      const effectsState = {
        shakeTime: 0,
        shakeIntensity: 0,
        particles: []
      };
      let activePaddles = [];
      let toastTimeoutId = null;

      let matchConfig = {
        mode: '2p_coop',
        difficulty: 'easy',
        winScoreLeft: 5,
        winScoreRight: 5,
        isBossMatch: false,
        isSpectator: false,
        leftScore: 0,
        rightScore: 0,
        rallyHits: 0,
        lastHitterControl: null,
        maxRally: 0,
        maxSpeedMult: 1.0,
        serveDelayTimer: 0,
        lastPointMessage: '',
        lastPointColor: '#00f3ff',
        startTimeMs: 0
      };

      const ball = {
        x: LOGICAL_WIDTH / 2,
        y: LOGICAL_HEIGHT / 2,
        radius: 9,
        speed: BALL_BASE_SPEED,
        vx: BALL_BASE_SPEED,
        vy: 0,
        lurkBoosted: false,
        trail: []
      };

      const keysPressed = {};
      const pointerControl = {
        leftActive: false,
        leftTargetY: LOGICAL_HEIGHT / 2,
        rightActive: false,
        rightTargetY: LOGICAL_HEIGHT / 2
      };

      const networkState = {
        controlled: false,
        players: [],
        slot: 0,
        visuals: null
      };

      const runtime = {
        ball,
        get matchConfig() { return matchConfig; },
        set matchConfig(value) { matchConfig = value; },
        get activePaddles() { return activePaddles; },
        set activePaddles(value) { activePaddles = value; },
        get gameState() { return gameState; },
        set gameState(value) { gameState = value; }
      };

      function applyLoadedSettings(parsed) {
        if (!parsed || typeof parsed !== 'object') return;
        settings = Object.assign({}, settings, parsed);
        settings.arenaTheme = 'neon';
        settings.arenaBorderColor = normalizeArenaBorderColor(settings.arenaBorderColor);
        settings.ballStyle = 'simple';
        settings.ballColor = '#ffffff';
        settings.trailColor = '#00f3ff';
        arenaContainer.style.setProperty('--arena-border-color', settings.arenaBorderColor);
        delete settings.unlockedNormal;
        delete settings.unlockedHard;
        if (parsed.customMatch) {
          settings.customMatch = Object.assign({}, settings.customMatch, parsed.customMatch);
        }
      }

      const persistence = createGameDataPersistence({
        storage: localStorage,
        settingsKey: STORAGE_SETTINGS_KEY,
        statsKey: STORAGE_STATS_KEY,
        loadServerData,
        saveServerData,
        getSettings: () => settings,
        getStatsDB: () => statsDB,
        setStatsDB: (value) => { statsDB = value; },
        applyLoadedSettings,
        ensureUniqueFriendCodes
      });
      const saveSettings = (sync = true) => persistence.saveSettings(sync);
      const saveStatsDB = (sync = true) => persistence.saveStatsDB(sync);
      const loadFromLocalServer = () => persistence.loadFromServer();

      /* ------------------------------------------------------------------------
         3. GESTIÓN DE PERFILES, DESBLOQUEOS Y NOTIFICACIONES
         ------------------------------------------------------------------------ */
      function ensurePlayerProfile(playerName, playerColor) {
        const profile = ensureProfile(statsDB, playerName, playerColor);
        if (ensureUniqueFriendCodes(statsDB)) saveStatsDB();
        return profile;
      }

      function addPlayerGold(playerName, amount) {
        const total = addGoldToProfile(statsDB, playerName, amount);
        saveStatsDB();
        return total;
      }

      function hasPlayerDefeatedLurk(playerName) {
        return profileHasDefeatedLurk(statsDB, playerName);
      }

      function hasPlayerDefeatedRoger(playerName) {
        return profileHasDefeatedRoger(statsDB, playerName);
      }

      function enforceLurkOwnership() {
        if (enforceProfileOwnership(statsDB, settings)) saveSettings();
      }

      function canUseLurkInCustom() {
        return hasPlayerDefeatedLurk(settings.p1Name) || hasPlayerDefeatedLurk(settings.p2Name);
      }

      function canUseRogerInCustom() {
        return hasPlayerDefeatedRoger(settings.p1Name) || hasPlayerDefeatedRoger(settings.p2Name);
      }

      function isDifficultyUnlocked(diff, contextMode = settings.mode) {
        return isProfileDifficultyUnlocked(statsDB, diff, settings, contextMode);
      }

      function showToast(message) {
        if (!toastMsg) return;
        toastMsg.textContent = message;
        toastMsg.classList.remove('hidden');
        if (toastTimeoutId) clearTimeout(toastTimeoutId);
        toastTimeoutId = setTimeout(() => {
          toastMsg.classList.add('hidden');
        }, 2600);
      }

      persistence.loadSettings();
      persistence.loadStatsDB();
      arenaContainer.style.setProperty('--arena-border-color', settings.arenaBorderColor);
      if (ensureUniqueFriendCodes(statsDB)) saveStatsDB(false);

      /* ------------------------------------------------------------------------
         4. SINTETIZADOR DE AUDIO WEB (SONIDO ARCADE CLÁSICO + VOLUMEN)
         ------------------------------------------------------------------------ */
      function updateAudioUI() {
        const effectivelyMuted = settings.muted || settings.volume <= 0;
        btnAudio.classList.toggle('is-muted', effectivelyMuted);
        iconSoundOn.style.display = effectivelyMuted ? 'none' : 'block';
        iconSoundOff.style.display = effectivelyMuted ? 'block' : 'none';
        volSlider.value = settings.volume;
        volPctLabel.textContent = `${settings.volume}%`;
      }

      function setVolume(newVol) {
        const clamped = Math.max(0, Math.min(150, Math.round(newVol)));
        settings.volume = clamped;
        if (clamped > 0 && settings.muted) {
          settings.muted = false;
        }
        saveSettings();
        updateAudioUI();
        playButtonSound(false);
      }

      /* ------------------------------------------------------------------------
         5. PANTALLA COMPLETA Y ADAPTACIÓN RESPONSIVA DEL CANVAS
         ------------------------------------------------------------------------ */
      function updateFullscreenUI() {
        const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
        iconFsEnter.style.display = isFs ? 'none' : 'block';
        iconFsExit.style.display = isFs ? 'block' : 'none';
        labelFullscreen.textContent = isFs ? 'Salir Pantalla' : 'Pantalla Completa';
      }

      function toggleFullscreen() {
        const docEl = document.documentElement;
        const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
        if (!isFs) {
          if (docEl.requestFullscreen) {
            docEl.requestFullscreen().catch(() => showToast('Pantalla completa no disponible en este visor'));
          } else if (docEl.webkitRequestFullscreen) {
            docEl.webkitRequestFullscreen();
          }
        } else {
          if (document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
          } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
          }
        }
      }

      function resizeCanvas() {
        if (!arenaContainer || !canvas) return;
        const maxW = Math.min(window.innerWidth - 28, 1280);
        const maxH = Math.max(300, window.innerHeight - 135);
        const aspect = LOGICAL_WIDTH / LOGICAL_HEIGHT;

        let displayW = maxW;
        let displayH = displayW / aspect;
        if (displayH > maxH) {
          displayH = maxH;
          displayW = displayH * aspect;
        }

        arenaContainer.style.width = `${Math.floor(displayW)}px`;
        arenaContainer.style.height = `${Math.floor(displayH)}px`;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(LOGICAL_WIDTH * dpr);
        canvas.height = Math.floor(LOGICAL_HEIGHT * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      /* ------------------------------------------------------------------------
         6. ACTUALIZACIÓN DE INTERFAZ DE MENÚ Y SUBMENÚS
         ------------------------------------------------------------------------ */
      function renderStarSVG(status, bossLabel = 'LURK') {
        return menuScreen.renderStarSVG(status, bossLabel);
      }

      function updateMenuUI() {
        menuScreen.updateMenuUI();
      }

      function refreshMenuDebugPanel() {
        menuScreen.refreshMenuDebugPanel();
      }

      /* ------------------------------------------------------------------------
         7. CONFIGURACIÓN DE PERFILES Y PERSONALIZACIÓN DE PARTIDA
         ------------------------------------------------------------------------ */
      const settingsTabHeadings = {
        profile: ['IDENTIDAD', 'Datos del jugador'],
        color: ['ASPECTO', 'Color del jugador'],
        paddle: ['ASPECTO', 'Pala'],
        arena: ['AMBIENTE', 'Mapa'],
        ball: ['EFECTOS', 'Pelota y estela'],
        sound: ['AUDIO', 'Sonidos del jugador']
      };
      const arenaOptions = [
        { id: 'neon', name: 'Clásico', description: 'La arena original', background: '#080d1a', accent: '#00f3ff', grid: 'rgba(56, 189, 248, 0.04)', ring: 'rgba(0, 243, 255, 0.12)' }
      ];
      const arenaBorderOptions = [
        { id: 'classic-cyan', name: 'Cian clásico', color: '#00f3ff', unlocked: true }
      ];

      function normalizeArenaBorderColor(color) {
        return arenaBorderOptions.find((option) => option.unlocked && option.color === color)?.color
          || arenaBorderOptions[0].color;
      }

      function ensureUniqueFriendCodes(profiles) {
        const usedCodes = new Set();
        let changed = false;
        Object.entries(profiles || {}).forEach(([name, profile]) => {
          if (!profile || typeof profile !== 'object') return;
          const friendCode = normalizeFriendCode(profile.friendCode);
          if (!profile.friendCodeIssued || !FRIEND_CODE_PATTERN.test(friendCode) || usedCodes.has(friendCode)) {
            profile.friendCode = generateFriendCode(usedCodes, (size) => {
              const bytes = new Uint8Array(size);
              window.crypto.getRandomValues(bytes);
              return bytes;
            });
            profile.friendCodeIssued = true;
            changed = true;
          } else if (profile.friendCode !== friendCode) {
            profile.friendCode = friendCode;
            changed = true;
          }
          usedCodes.add(profile.friendCode);
        });
        return changed;
      }

      async function requestFriendCode(playerName) {
        const response = await fetch('/api/friend-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileName: playerName })
        });
        if (!response.ok) throw new Error(`POST /api/friend-code: ${response.status}`);
        const result = await response.json();
        if (!result || !FRIEND_CODE_PATTERN.test(result.friendCode || '')) {
          throw new Error('El servidor devolvió un código de amigo no válido.');
        }
        return result.friendCode;
      }

      /* ------------------------------------------------------------------------
         8. MODAL DE MODO PERSONALIZADO (HASTA 3 vs 3 Y ESPECTADOR)
         ------------------------------------------------------------------------ */
      function sanitizeCustomMatchConfig() {
        customMatchScreen.sanitizeCustomMatchConfig();
      }

      function openCustomMatchModal() {
        customMatchScreen.openCustomMatchModal();
      }

      /* ------------------------------------------------------------------------
         9. VISOR MAESTRO-DETALLE DE ESTADÍSTICAS
         ------------------------------------------------------------------------ */
      function getSpeedFactorForMatch() {
        return getSpeedFactorForConfig(matchConfig);
      }

      function countHumanPlayersInMatch() {
        return countPlayersInMatch(activePaddles);
      }

      let buildPaddlesForMatch;

      function buildMatchPaddles() {
        activePaddles = buildPaddlesForMatch();
      }

      function resetBall(directionToRight, withDelay = false) {
        const reset = createBallReset(directionToRight, withDelay);
        Object.assign(ball, reset.ball);
        Object.assign(matchConfig, reset.matchConfig);
      }

      const localSimulation = createLocalSimulation({
        getActivePaddles: () => activePaddles,
        getKeysPressed: () => keysPressed,
        getPointerControl: () => pointerControl,
        getMatchConfig: () => matchConfig,
        getBall: () => ball,
        getSettings: () => settings,
        countHumanPlayersInMatch,
        getSpeedFactorForMatch,
        getProfileSoundForControl,
        playWallSound,
        playPaddleSound,
        playScoreSound,
        spawnParticles,
        triggerShake,
        finishMatch,
        resetBall
      });

      function getProfileSoundPreference(profileName, preference) {
        const key = (profileName || '').trim().toUpperCase();
        return key && statsDB[key] && typeof statsDB[key][preference] === 'string'
          ? statsDB[key][preference]
          : 'default';
      }

      function getProfileSoundForControl(control, preference) {
        if (control !== 'p1' && control !== 'p2') return 'default';
        return getProfileSoundPreference(settings[`${control}Name`], preference);
      }

      function getNetworkProfileForSide(team) {
        if (matchConfig.mode === '2p') return networkState.players[team === 'left' ? 0 : 1];
        if (matchConfig.mode === '2p_coop') {
          return team === 'left' ? networkState.players[networkState.slot] : null;
        }
        if (matchConfig.mode === 'custom') {
          const customMatch = matchConfig.customMatch;
          const slots = customMatch && customMatch[`${team}Team`] || [];
          const playerIndexes = slots
            .map((slot) => slot.type === 'p1' ? 0 : slot.type === 'p2' ? 1 : -1)
            .filter((index) => index >= 0);
          const preferredIndex = playerIndexes.includes(networkState.slot) ? networkState.slot : playerIndexes[0];
          return typeof preferredIndex === 'number' ? networkState.players[preferredIndex] : null;
        }
        return null;
      }

      function startNewMatch() {
        ensureAudioContext();
        const isBoss = settings.mode === '1p' && (settings.difficulty === 'impossible' || settings.difficulty === 'roger');

        matchConfig = {
          mode: settings.mode,
          difficulty: settings.difficulty,
          winScoreLeft: isBoss ? 1 : 5,
          winScoreRight: isBoss ? 3 : 5,
          isBossMatch: isBoss,
          isSpectator: settings.mode === 'custom' && settings.customMatch.spectator,
          leftScore: 0,
          rightScore: 0,
          rallyHits: 0,
          maxRally: 0,
          maxSpeedMult: 1.0,
          serveDelayTimer: 0,
          lastPointMessage: '',
          lastPointColor: '#00f3ff',
          startTimeMs: performance.now()
        };

        usedDebugInCurrentMatch = Boolean(debugMode);
        effectsState.shakeTime = 0;
        effectsState.shakeIntensity = 0;
        effectsState.particles = [];
        pointerControl.leftActive = false;
        pointerControl.rightActive = false;

        buildMatchPaddles();
        resetBall(Math.random() < 0.5, false);

        menuOverlay.classList.add('hidden');
        pauseOverlay.classList.add('hidden');
        victoryOverlay.classList.add('hidden');
        settingsOverlay.classList.add('hidden');
        statsOverlay.classList.add('hidden');
        customMatchOverlay.classList.add('hidden');

        btnPause.disabled = false;
        labelPause.textContent = 'Pausa';
        gameState = 'playing';

        if (isBoss && settings.difficulty === 'roger') {
          footerHint.textContent = '👾 DUELO CONTRA ROGER: ¡Cuidado con sus ocho compañeros ROGY en pista!';
        } else if (isBoss) {
          footerHint.textContent = '👑 DUELO CONTRA LURK: ¡Cuidado con sus disparos +42% de velocidad!';
        } else {
          footerHint.textContent = countHumanPlayersInMatch() >= 2
            ? 'Modo 2 Jugadores: Ratón bloqueado • Usa W/S y ↑/↓'
            : 'Mueve tu pala con W/S, ↑/↓ o el ratón • Espacio para pausar';
        }
      }

      function returnToMenu() {
        gameState = 'menu';
        networkState.visuals = null;
        arenaContainer.style.setProperty('--arena-border-color', settings.arenaBorderColor);
        effectsState.shakeTime = 0;
        effectsState.shakeIntensity = 0;
        effectsState.particles = [];
        btnPause.disabled = true;
        labelPause.textContent = 'Pausa';
        pauseOverlay.classList.add('hidden');
        victoryOverlay.classList.add('hidden');
        menuOverlay.classList.remove('hidden');
        updateMenuUI();
        footerHint.textContent = 'Usa el menú para configurar la partida y desafía tus reflejos en la arena.';
      }

      function togglePause() {
        if (gameState === 'playing') {
          gameState = 'paused';
          labelPause.textContent = 'Reanudar';
          pauseOverlay.classList.remove('hidden');
        } else if (gameState === 'paused') {
          gameState = 'playing';
          labelPause.textContent = 'Pausa';
          pauseOverlay.classList.add('hidden');
        }
      }

      /* ------------------------------------------------------------------------
         11. FÍSICA, INTELIGENCIA ARTIFICIAL COORDINADA Y COLISIONES
         ------------------------------------------------------------------------ */
      function spawnParticles(x, y, color, count = 14) {
        spawnEffectParticles(effectsState.particles, x, y, color, count);
      }

      function triggerShake(intensity, duration) {
        triggerEffectShake(effectsState, intensity, duration);
      }

      function recordMatchStats(leftWon) {
        const recorded = applyMatchStats({
          statsDB,
          settings,
          matchConfig,
          leftWon,
          usedDebug: usedDebugInCurrentMatch,
          debugMode,
          ensurePlayerProfile
        });
        if (!recorded) return;
        saveSettings();
        saveStatsDB();
      }

      function finishMatch(leftWon) {
        gameState = 'gameover';
        effectsState.shakeTime = 0;
        effectsState.shakeIntensity = 0;
        btnPause.disabled = true;

        const finish = resolveLocalMatchFinish({
          leftWon,
          matchConfig,
          settings,
          usedDebugInCurrentMatch,
          debugMode,
          p1VictorySound: getProfileSoundPreference(settings.p1Name, 'victorySound'),
          p2VictorySound: getProfileSoundPreference(settings.p2Name, 'victorySound')
        });
        const matchUsedDebug = finish.matchUsedDebug;
        usedDebugInCurrentMatch = matchUsedDebug;

        if (finish.shouldRecordStats) recordMatchStats(leftWon);
        playVictoryFanfare(finish.didWin, finish.soundId);

        winnerTitle.textContent = finish.title;
        winnerTitle.style.color = finish.titleColor;

        debugVictoryBanner.classList.toggle('hidden', !matchUsedDebug);

        finalScoreP1.textContent = finish.leftScoreLabel;
        finalScoreP2.textContent = finish.rightScoreLabel;
        finalScoreP1.style.color = settings.p1Color;
        finalScoreP2.style.color = finish.rightScoreColor;

        statMaxRally.textContent = matchConfig.maxRally;
        statMaxSpeed.textContent = `${matchConfig.maxSpeedMult.toFixed(2)}x`;

        victoryOverlay.classList.remove('hidden');
      }

      /* ------------------------------------------------------------------------
         12. RENDERIZADO GRÁFICO EN CANVAS
         ------------------------------------------------------------------------ */
      let canvasRenderer;

      function drawPaddle(paddle, targetContext = ctx) {
        canvasRenderer.drawPaddle(paddle, targetContext);
      }

      function refreshPaddlePreviewCanvases() {
        canvasRenderer.refreshPaddlePreviewCanvases();
      }

      function updateDebugTelemetry() {
        canvasRenderer.updateDebugTelemetry();
      }

      function renderFrame() {
        canvasRenderer.renderFrame();
      }

      let lastFrameTime = 0;

      function gameLoop(timestamp) {
        if (!lastFrameTime) lastFrameTime = timestamp;
        const rawDt = (timestamp - lastFrameTime) / 1000;
        lastFrameTime = timestamp;
        const dt = Math.min(rawDt, 0.05);

        if (debugMode && (gameState === 'playing' || gameState === 'paused')) {
          usedDebugInCurrentMatch = true;
        }

        if (gameState === 'playing') {
          updateEffects(effectsState, dt);

          if (!networkState.controlled) {
            localSimulation.updateHumanPaddles(dt);
            updateRogyPaddles(activePaddles, dt);
            updateAIPaddles(activePaddles, ball, dt);
            localSimulation.updateBallAndCollisions(dt);
            updateDebugTelemetry();
          }
        }

        renderFrame();
        refreshPaddlePreviewCanvases();
        requestAnimationFrame(gameLoop);
      }

      /* ------------------------------------------------------------------------
         13. EVENTOS DE INTERFAZ, TECLADO Y PUNTERO
         ------------------------------------------------------------------------ */
      function setupEventListeners() {
        window.addEventListener('resize', resizeCanvas);

        // Sonido arcade al pulsar cualquier botón activo de la interfaz
        document.addEventListener('click', (e) => {
          const btn = e.target.closest('button');
          if (!btn || btn.disabled || btn.classList.contains('disabled') || btn.classList.contains('is-lurk-locked')) {
            return;
          }
          playButtonSound(btn.classList.contains('primary-cta'));
        });

        document.addEventListener('fullscreenchange', updateFullscreenUI);
        document.addEventListener('webkitfullscreenchange', updateFullscreenUI);

        btnMenu.addEventListener('click', returnToMenu);
        btnPause.addEventListener('click', togglePause);
        btnFullscreen.addEventListener('click', toggleFullscreen);

        btnAudio.addEventListener('click', () => {
          settings.muted = !settings.muted;
          saveSettings();
          updateAudioUI();
        });

        btnVolDown.addEventListener('click', () => setVolume(settings.volume - 10));
        btnVolUp.addEventListener('click', () => setVolume(settings.volume + 10));
        volSlider.addEventListener('input', (e) => setVolume(Number(e.target.value)));

        menuScreen.bindEvents();
        settingsScreen.bindEvents();
        statsScreen.bindEvents();
        customMatchScreen.bindEvents();

        btnStartGame.addEventListener('click', startNewMatch);
        btnResume.addEventListener('click', togglePause);
        btnRestartFromPause.addEventListener('click', startNewMatch);
        btnMenuFromPause.addEventListener('click', returnToMenu);
        btnPlayAgain.addEventListener('click', startNewMatch);
        btnMenuFromVictory.addEventListener('click', returnToMenu);

        bindGameInputEvents({
          canvas,
          keysPressed,
          pointerControl,
          getGameState: () => gameState,
          getDebugMode: () => debugMode,
          canToggleDebug: () => !networkState.controlled || networkState.slot === 0,
          getNetworkControlled: () => networkState.controlled,
          getNetworkSlot: () => networkState.slot,
          getActivePaddles: () => activePaddles,
          getMatchConfig: () => matchConfig,
          getBall: () => ball,
          getSpeedFactorForMatch,
          countHumanPlayersInMatch,
          onMenuDebugToggle: () => {
            menuDebugMode = !menuDebugMode;
            menuDebugBox.classList.toggle('hidden', !menuDebugMode);
            if (menuDebugMode) refreshMenuDebugPanel();
          },
          onDebugToggle: () => {
            debugMode = !debugMode;
            if (debugMode && (gameState === 'playing' || gameState === 'paused')) {
              usedDebugInCurrentMatch = true;
              if (networkState.controlled && networkState.slot === 0) networkApi?.markDebugUsed();
            }
            debugPanel.classList.toggle('hidden', !debugMode);
          },
          onDebugAction: (action) => networkApi?.sendDebugAction(action),
          onPause: togglePause
        });
      }

      /* ------------------------------------------------------------------------
         14. INICIALIZACIÓN
         ------------------------------------------------------------------------ */
      const networkMatch = createNetworkMatch({
        networkState,
        runtime,
        dom: {
          arenaContainer, menuOverlay, pauseOverlay, victoryOverlay, settingsOverlay,
          statsOverlay, customMatchOverlay, btnPause, modeBadge, footerHint,
          winnerTitle, debugVictoryBanner, finalScoreP1, finalScoreP2, statMaxRally, statMaxSpeed
        },
        effectsState,
        audio: { playWallSound, playPaddleSound, playScoreSound, playVictoryFanfare },
        getNetworkProfileForSide,
        getProfileSoundPreference
      });

      const gameApi = {
        getProfiles: () => ({ settings, statsDB }),
        openCustomMatch: openCustomMatchModal,
        getMatchVisuals: () => ({
          arenaTheme: 'neon',
          arenaBorderColor: settings.arenaBorderColor,
          ballStyle: 'simple'
        }),
        updateNetworkProfiles: (data) => {
          if (!data || !data.statsDB) return;
          statsDB = data.statsDB;
          if (menuScreen) menuScreen.setStatsDB(statsDB);
          if (settingsScreen) settingsScreen.setStatsDB(statsDB);
          if (statsScreen) statsScreen.setStatsDB(statsDB);
          persistence.saveNetworkStatsDB();
          updateMenuUI();
        },
        beginNetworkMatch: networkMatch.beginMatch,
        renderNetworkSnapshot: networkMatch.applySnapshot,
        handleNetworkEvents: networkMatch.handleEvents,
        finishNetworkMatch: networkMatch.finishMatch,
        showToast,
        returnToMenu: () => {
          networkState.controlled = false;
          networkState.visuals = null;
          arenaContainer.style.setProperty('--arena-border-color', settings.arenaBorderColor);
          returnToMenu();
        },
        setNetworkInactive: () => {
          networkState.controlled = false;
          networkState.visuals = null;
          arenaContainer.style.setProperty('--arena-border-color', settings.arenaBorderColor);
        },
        isNetworkControlled: () => networkState.controlled
      };
      if (window.__PONG_ENABLE_TEST_HOOKS__) {
        window.__testGameApi = {
          getProfiles: gameApi.getProfiles,
          isNetworkControlled: gameApi.isNetworkControlled
        };
      }

      async function init() {
        const authenticatedUser = await requireAuthentication();
        const accountName = document.getElementById('accountName');
        if (accountName) accountName.textContent = authenticatedUser.username || 'Cuenta';
        document.getElementById('btnLogout')?.addEventListener('click', logout);
        await loadFromLocalServer();
        menuScreen = createMenuScreen({
          settings,
          statsDB,
          profileColorNames: PROFILE_COLOR_NAMES,
          ensurePlayerProfile,
          enforceLurkOwnership,
          isDifficultyUnlocked,
          hasPlayerDefeatedRoger,
          hasPlayerDefeatedLurk,
          refreshPaddlePreviewCanvases,
          isMenuDebugMode: () => menuDebugMode,
          addPlayerGold,
          saveSettings,
          saveStatsDB,
          showToast,
          elements: {
            playersPreviewBar, customBannerTitle, customBannerDetails, modeBadge,
            btnDiffNormal, btnDiffHard, btnDiffRoger, btnDiffImpossible, difficultyGrid,
            diffUnlockHint, mainDifficultySection, customModePreviewBox, bossScoreRuleBox,
            bossScoreRuleInner, bossScoreRuleText, controlsSummary, menuDebugPlayerSelect,
            btnMenuDebugToggleSkin, btnMenuDebugToggleRoger, btnMenuDebugUnlockDiffs,
            btnMenuDebugAddGold, btnMenuDebugResetGold
          }
        });
        settingsScreen = createSettingsScreen({
          settings,
          statsDB,
          serverSyncAvailable: persistence.isServerSyncAvailable(),
          arenaContainer,
          saveSettings,
          saveStatsDB,
          saveServerData,
          ensurePlayerProfile,
          enforceLurkOwnership,
          hasPlayerDefeatedLurk,
          hasPlayerDefeatedRoger,
          showToast,
          updateMenuUI,
          refreshPaddlePreviewCanvases,
          normalizeArenaBorderColor,
          ensureUniqueFriendCodes,
          requestFriendCode,
          settingsTabHeadings,
          arenaOptions,
          arenaBorderOptions,
          friendCodePattern: FRIEND_CODE_PATTERN,
          elements: {
            nameP1Input, swatchesP1, settingsTabs, settingsPlayerButtons, settingsPanes,
            settingsSectionEyebrow, settingsSectionTitle, settingsPlayerChip, profileAgeInput,
            profileFriendCodeInput, btnCopyFriendCode, profileDescriptionInput, profileGoalSound, profileVictorySound,
            btnPreviewGoalSound, btnPreviewVictorySound, settingsSoundPlayerName,
            profileAvatarInput, profileAvatarPreview, btnRemoveAvatar, paddleChoices,
            arenaChoices, arenaBorderChoices, ballChoices, settingsMatchPreview,
            settingsPreviewPaddle, settingsPreviewCaption, settingsAvatarP1, settingsAvatarP2,
            settingsOverlay, btnOpenSettings, btnCloseSettings, btnCancelSettings
          }
        });
        statsScreen = createStatsScreen({
          settings,
          statsDB,
          createEmptyStatsBucket,
          ensurePlayerProfile,
          renderStarSVG: (status, bossLabel) => menuScreen.renderStarSVG(status, bossLabel),
          saveStatsDB,
          showToast,
          updateMenuUI,
          elements: {
            statsOverlay, statsMasterDetailContainer, btnCloseStats, confirmDeleteBackdrop,
            confirmDeleteText, btnConfirmDeleteNo, btnConfirmDeleteYes, btnOpenStats,
            btnStatsFromVictory, victoryOverlay
          }
        });
        customMatchScreen = createCustomMatchScreen({
          settings,
          canUseLurkInCustom,
          canUseRogerInCustom,
          isDifficultyUnlocked,
          saveSettings,
          updateMenuUI,
          elements: {
            btnToggleSpectator, customLeftSlotsList, customRightSlotsList,
            customMatchOverlay, btnCloseCustomMatch, btnOpenCustomMatch
          }
        });
        canvasRenderer = createCanvasRenderer({
          ctx,
          arenaOptions,
          debugElements: { dbgSpeed, dbgHits, dbgPhase, dbgPaddleSize, dbgAILapse },
          getState: () => ({
            settings, networkVisuals: networkState.visuals, matchConfig, ball, activePaddles,
            shakeTime: effectsState.shakeTime, gameState, shakeIntensity: effectsState.shakeIntensity,
            particles: effectsState.particles, debugMode,
            networkControlled: networkState.controlled
          })
        });
        buildPaddlesForMatch = createPaddleBuilder({
          settings,
          enforceLurkOwnership,
          hasPlayerDefeatedLurk,
          hasPlayerDefeatedRoger,
          sanitizeCustomMatchConfig
        });
        ensurePlayerProfile(settings.p1Name, settings.p1Color);
        ensurePlayerProfile(settings.p2Name, settings.p2Color);
        enforceLurkOwnership();
        updateAudioUI();
        updateFullscreenUI();
        resizeCanvas();
        setupEventListeners();
        updateMenuUI();
        buildMatchPaddles();
        resetBall(true, false);
        requestAnimationFrame(gameLoop);
      }

      init().then(() => {
        networkApi = initializeNetwork(gameApi);
      });
    })();
