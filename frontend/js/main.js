import { initializeNetwork } from './network.js';
import { configureAudio, ensureAudioContext, playTone, playPaddleSound, playWallSound, playScoreSound, playVictoryFanfare, playButtonSound } from './audio.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT, BALL_BASE_SPEED, SERVE_DELAY_SECONDS, LURK_PADDLE_HEIGHT, LURK_PADDLE_WIDTH, LURK_SHOT_MULTIPLIER, LURK_BOSS_COLOR, ROGER_PADDLE_HEIGHT, ROGER_PADDLE_WIDTH, ROGER_BOSS_COLOR, ROGY_COMPANION_COLOR, ROGY_PADDLE_HEIGHT, ROGY_PADDLE_WIDTH, MAX_ROGERS_PER_TEAM, AI_FIXED_COLOR, HUMAN_PADDLE_SIZES, AI_PROFILES, ROGY_SPEED_PROFILES } from '../../shared/game/constants.js';
import { loadServerData, saveServerData } from './state.js';
import { requireAuthentication, logout } from './authScreen.js';
import { createGameDataPersistence } from './gameDataPersistence.js';
import { FRIEND_CODE_PATTERN, generateFriendCode, normalizeFriendCode } from '../../shared/friendCodes.js';
import { normalizeRemoteSnapshot } from './game/renderer.js';
import { applyMatchStats } from './game/matchStats.js';
import {
  countHumanPlayersInMatch as countPlayersInMatch,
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
import {
  addPlayerGold as addGoldToProfile,
  createEmptyStatsBucket,
  ensurePlayerProfile as ensureProfile,
  enforceProfileOwnership,
  hasPlayerDefeatedLurk as profileHasDefeatedLurk,
  hasPlayerDefeatedRoger as profileHasDefeatedRoger,
  isDifficultyUnlocked as isProfileDifficultyUnlocked
} from './profiles/profileRules.js';

(function () {
      'use strict';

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

      let shakeTime = 0;
      let shakeIntensity = 0;
      let particles = [];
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

      let networkControlled = false;
      let networkPlayers = [];
      let networkSlot = 0;
      let networkVisuals = null;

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
        ball.x = LOGICAL_WIDTH / 2;
        ball.y = LOGICAL_HEIGHT / 2;
        ball.speed = BALL_BASE_SPEED;
        ball.lurkBoosted = false;
        ball.trail = [];
        matchConfig.rallyHits = 0;
        matchConfig.lastHitterControl = null;
        matchConfig.coopPassPending = false;

        const angle = (Math.random() * 0.7 - 0.35);
        const dirX = directionToRight ? 1 : -1;
        ball.vx = Math.cos(angle) * ball.speed * dirX;
        ball.vy = Math.sin(angle) * ball.speed;

        matchConfig.serveDelayTimer = withDelay ? SERVE_DELAY_SECONDS : 0;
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

      function getPlayerControlsOnTeam(team) {
        if (matchConfig.mode === 'custom') {
          const customMatch = matchConfig.customMatch || settings.customMatch;
          return (customMatch[`${team}Team`] || [])
            .map((slot) => slot.type)
            .filter((type) => type === 'p1' || type === 'p2');
        }
        if (matchConfig.mode === '2p_coop') return team === 'left' ? ['p1', 'p2'] : [];
        if (matchConfig.mode === '2p') return team === 'left' ? ['p1'] : ['p2'];
        return team === 'left' ? ['p1'] : [];
      }

      function getWinningProfileSound(team) {
        const controls = getPlayerControlsOnTeam(team);
        const control = controls.includes(matchConfig.lastHitterControl)
          ? matchConfig.lastHitterControl
          : controls[0];
        return {
          didWin: Boolean(control),
          soundId: control ? getProfileSoundForControl(control, 'victorySound') : 'default'
        };
      }

      function getNetworkProfileForSide(team) {
        if (matchConfig.mode === '2p') return networkPlayers[team === 'left' ? 0 : 1];
        if (matchConfig.mode === '2p_coop') {
          return team === 'left' ? networkPlayers[networkSlot] : null;
        }
        if (matchConfig.mode === 'custom') {
          const customMatch = matchConfig.customMatch;
          const slots = customMatch && customMatch[`${team}Team`] || [];
          const playerIndexes = slots
            .map((slot) => slot.type === 'p1' ? 0 : slot.type === 'p2' ? 1 : -1)
            .filter((index) => index >= 0);
          const preferredIndex = playerIndexes.includes(networkSlot) ? networkSlot : playerIndexes[0];
          return typeof preferredIndex === 'number' ? networkPlayers[preferredIndex] : null;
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
        shakeTime = 0;
        shakeIntensity = 0;
        particles = [];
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
        networkVisuals = null;
        arenaContainer.style.setProperty('--arena-border-color', settings.arenaBorderColor);
        shakeTime = 0;
        shakeIntensity = 0;
        particles = [];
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
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 70 + Math.random() * 260;
          particles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.32 + Math.random() * 0.25,
            maxLife: 0.55,
            size: 2 + Math.random() * 3.5,
            color
          });
        }
      }

      function triggerShake(intensity, duration) {
        shakeIntensity = Math.max(shakeIntensity, intensity);
        shakeTime = Math.max(shakeTime, duration);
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
        shakeTime = 0;
        shakeIntensity = 0;
        btnPause.disabled = true;

        const matchUsedDebug = Boolean(usedDebugInCurrentMatch || debugMode);
        usedDebugInCurrentMatch = matchUsedDebug;

        recordMatchStats(leftWon);
        const winnerSound = getWinningProfileSound(leftWon ? 'left' : 'right');
        playVictoryFanfare(winnerSound.didWin, winnerSound.soundId);

        if (matchConfig.isSpectator) {
          winnerTitle.textContent = leftWon ? '¡GANA EQUIPO IZQUIERDO!' : '¡GANA EQUIPO DERECHO!';
          winnerTitle.style.color = leftWon ? '#00f3ff' : '#ff007f';
        } else if (matchConfig.isBossMatch && matchConfig.difficulty === 'roger') {
          winnerTitle.textContent = leftWon ? '👾 ¡HAS DERROTADO A ROGER!' : '💀 ROGER TE HA SUPERADO';
          winnerTitle.style.color = leftWon ? '#e879f9' : '#a855f7';
        } else if (matchConfig.isBossMatch) {
          winnerTitle.textContent = leftWon ? '👑 ¡HAS DERROTADO A LURK!' : '💀 LURK TE HA DESTRUIDO';
          winnerTitle.style.color = leftWon ? '#fbbf24' : '#ff1e2d';
        } else if (matchConfig.mode === '2p') {
          winnerTitle.textContent = leftWon ? `¡GANA ${settings.p1Name}!` : `¡GANA ${settings.p2Name}!`;
          winnerTitle.style.color = leftWon ? settings.p1Color : settings.p2Color;
        } else {
          winnerTitle.textContent = leftWon ? '¡VICTORIA!' : 'DERROTA';
          winnerTitle.style.color = leftWon ? '#39ff14' : '#ff007f';
        }

        debugVictoryBanner.classList.toggle('hidden', !matchUsedDebug);

        if (matchConfig.isBossMatch) {
          finalScoreP1.textContent = matchConfig.leftScore;
          finalScoreP2.textContent = Math.max(0, 3 - matchConfig.rightScore) + ' ❤️';
        } else {
          finalScoreP1.textContent = matchConfig.leftScore;
          finalScoreP2.textContent = matchConfig.rightScore;
        }
        finalScoreP1.style.color = settings.p1Color;
        finalScoreP2.style.color = matchConfig.isBossMatch
          ? (matchConfig.difficulty === 'roger' ? '#a855f7' : '#dc143c')
          : '#ff007f';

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
          if (shakeTime > 0) {
            shakeTime = Math.max(0, shakeTime - dt);
          }
          for (let i = particles.length - 1; i >= 0; i--) {
            const pt = particles[i];
            pt.x += pt.vx * dt;
            pt.y += pt.vy * dt;
            pt.life -= dt;
            if (pt.life <= 0) particles.splice(i, 1);
          }

          if (!networkControlled) {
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
          canToggleDebug: () => !networkControlled || networkSlot === 0,
          getNetworkControlled: () => networkControlled,
          getNetworkSlot: () => networkSlot,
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
              if (networkControlled && networkSlot === 0) window.PongNetwork?.markDebugUsed();
            }
            debugPanel.classList.toggle('hidden', !debugMode);
          },
          onDebugAction: (action) => window.PongNetwork?.sendDebugAction(action),
          onPause: togglePause
        });
      }

      /* ------------------------------------------------------------------------
         14. INICIALIZACIÓN
         ------------------------------------------------------------------------ */
      function applyNetworkSnapshot(snapshot) {
        if (!networkControlled) return;
        const remoteState = normalizeRemoteSnapshot(snapshot);
        activePaddles = remoteState.paddles;
        Object.assign(ball, remoteState.ball);
        Object.assign(matchConfig, {
          mode: snapshot.mode === 'coop' ? '2p_coop' : snapshot.mode === 'custom' ? 'custom' : '2p',
          difficulty: snapshot.difficulty,
          leftScore: snapshot.leftScore,
          rightScore: snapshot.rightScore,
          rallyHits: snapshot.rallyHits,
          maxRally: snapshot.maxRally,
          maxSpeedMult: snapshot.maxSpeedMult,
          serveDelayTimer: snapshot.serveDelayTimer,
          winScoreLeft: 5,
          winScoreRight: 5,
          isBossMatch: false,
          isSpectator: Boolean(matchConfig.customMatch?.spectator)
        });
      }

      function beginNetworkMatch(match) {
        networkControlled = true;
        networkPlayers = match.players || [];
        networkSlot = match.slot || 0;
        const leaderVisuals = match.visuals || {};
        networkVisuals = {
          arenaTheme: 'neon',
          arenaBorderColor: /^#[\da-f]{6}$/i.test(leaderVisuals.arenaBorderColor || '')
            ? leaderVisuals.arenaBorderColor : '#00f3ff',
          ballStyle: 'simple',
          ballColor: '#ffffff',
          trailColor: '#00f3ff'
        };
        arenaContainer.style.setProperty('--arena-border-color', networkVisuals.arenaBorderColor);
        matchConfig = {
          mode: match.mode === 'coop' ? '2p_coop' : match.mode === 'custom' ? 'custom' : '2p',
          difficulty: match.difficulty || 'easy',
          customMatch: match.customMatch || null,
          winScoreLeft: 5,
          winScoreRight: 5,
          isBossMatch: false,
          isSpectator: Boolean(match.customMatch?.spectator),
          leftScore: 0,
          rightScore: 0,
          rallyHits: 0,
          maxRally: 0,
          maxSpeedMult: 1,
          serveDelayTimer: 0,
          lastPointMessage: '',
          lastPointColor: '#00f3ff',
          startTimeMs: performance.now()
        };
        particles = [];
        menuOverlay.classList.add('hidden');
        pauseOverlay.classList.add('hidden');
        victoryOverlay.classList.add('hidden');
        settingsOverlay.classList.add('hidden');
        statsOverlay.classList.add('hidden');
        customMatchOverlay.classList.add('hidden');
        btnPause.disabled = true;
        gameState = 'playing';
        modeBadge.textContent = match.mode === 'coop'
          ? '2 vs IA Coop'
          : match.mode === 'custom'
            ? 'PERSONALIZADO MULTIJUGADOR'
            : '1 vs 1';
        footerHint.textContent = 'Partida multijugador en red local. Usa W/S, las flechas, el raton o la pantalla tactil.';
      }

      function handleNetworkEvents(events = []) {
        events.forEach((event) => {
          if (event.type === 'wall') playWallSound();
          if (event.type === 'paddle') playPaddleSound(false, event.rallyHits || 0);
          if (event.type === 'score-left' || event.type === 'score-right') {
            const scoringSide = event.type === 'score-left' ? 'left' : 'right';
            const scoringProfile = getNetworkProfileForSide(scoringSide);
            playScoreSound(event.type === 'score-left', getProfileSoundPreference(scoringProfile?.name, 'goalSound'));
            triggerShake(8, 0.22);
          }
          if (Number.isFinite(event.x) && Number.isFinite(event.y)) {
            spawnParticles(event.x, event.y, event.color || '#00f3ff', event.count || 8);
          }
        });
      }

      function finishNetworkMatch(result) {
        gameState = 'gameover';
        matchConfig.leftScore = result.leftScore;
        matchConfig.rightScore = result.rightScore;
        matchConfig.maxRally = result.maxRally;
        matchConfig.maxSpeedMult = result.maxSpeedMult;
        const leftWon = result.winner === 'left';
        const customMatch = matchConfig.customMatch;
        const customSlot = networkSlot === 0 ? 'p1' : 'p2';
        const customSide = customMatch?.leftTeam.some((slot) => slot.type === customSlot)
          ? 'left'
          : customMatch?.rightTeam.some((slot) => slot.type === customSlot) ? 'right' : null;
        const localWon = matchConfig.mode === '2p_coop'
          ? leftWon
          : matchConfig.mode === 'custom'
            ? customSide === 'left' ? leftWon : customSide === 'right' ? !leftWon : false
            : networkSlot === 0 ? leftWon : !leftWon;
        const player = networkPlayers[networkSlot];
        if (matchConfig.mode === '2p') {
          const winner = networkPlayers[leftWon ? 0 : 1];
          winnerTitle.textContent = `GANA ${winner ? winner.name : 'EL JUGADOR'}`;
          winnerTitle.style.color = winner ? winner.color : '#00f3ff';
        } else if (matchConfig.mode === 'custom') {
          winnerTitle.textContent = customMatch?.spectator
            ? `GANA EQUIPO ${leftWon ? 'IZQUIERDO' : 'DERECHO'}`
            : localWon ? '¡VICTORIA!' : 'DERROTA';
          winnerTitle.style.color = localWon ? '#39ff14' : '#ff007f';
        } else {
          winnerTitle.textContent = localWon ? 'VICTORIA COOPERATIVA' : 'DERROTA';
          winnerTitle.style.color = localWon ? '#39ff14' : '#ff007f';
        }
        debugVictoryBanner.classList.toggle('hidden', !result.debug);
        finalScoreP1.textContent = result.leftScore;
        finalScoreP2.textContent = result.rightScore;
        finalScoreP1.style.color = networkPlayers[0]?.color || '#00f3ff';
        finalScoreP2.style.color = matchConfig.mode === '2p' ? (networkPlayers[1]?.color || '#ff007f') : '#ff007f';
        statMaxRally.textContent = result.maxRally;
        statMaxSpeed.textContent = `${Number(result.maxSpeedMult).toFixed(2)}x`;
        btnPause.disabled = true;
        const victorySound = localWon ? getProfileSoundPreference(player?.name, 'victorySound') : 'default';
        playVictoryFanfare(localWon, victorySound);
        victoryOverlay.classList.remove('hidden');
        if (player) footerHint.textContent = `Partida finalizada: ${player.name}`;
      }

      window.PongGameApi = {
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
        beginNetworkMatch,
        renderNetworkSnapshot: applyNetworkSnapshot,
        handleNetworkEvents,
        finishNetworkMatch,
        showToast,
        returnToMenu: () => {
          networkControlled = false;
          networkVisuals = null;
          arenaContainer.style.setProperty('--arena-border-color', settings.arenaBorderColor);
          returnToMenu();
        },
        setNetworkInactive: () => {
          networkControlled = false;
          networkVisuals = null;
          arenaContainer.style.setProperty('--arena-border-color', settings.arenaBorderColor);
        },
        isNetworkControlled: () => networkControlled
      };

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
            settings, networkVisuals, matchConfig, ball, activePaddles, shakeTime, gameState, shakeIntensity, particles, debugMode,
            networkControlled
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

      init().then(() => initializeNetwork(window.PongGameApi));
    })();
