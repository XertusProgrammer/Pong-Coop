import { normalizeRemoteSnapshot } from './renderer.js';
import { spawnParticles, triggerShake } from './effects.js';

export function createNetworkMatch({
  networkState,
  runtime,
  dom,
  effectsState,
  audio,
  getProfileSoundPreference
}) {
  function getNetworkProfileForSide(team) {
    if (runtime.matchConfig.mode === '2p') {
      return networkState.players[team === 'left' ? 0 : 1];
    }
    if (runtime.matchConfig.mode === '2p_coop') {
      return team === 'left' ? networkState.players[networkState.slot] : null;
    }
    if (runtime.matchConfig.mode === 'custom') {
      const customMatch = runtime.matchConfig.customMatch;
      const slots = customMatch && customMatch[`${team}Team`] || [];
      const playerIndexes = slots
        .map((slot) => slot.type === 'p1' ? 0 : slot.type === 'p2' ? 1 : -1)
        .filter((index) => index >= 0);
      const preferredIndex = playerIndexes.includes(networkState.slot) ? networkState.slot : playerIndexes[0];
      return typeof preferredIndex === 'number' ? networkState.players[preferredIndex] : null;
    }
    return null;
  }

  function applySnapshot(snapshot) {
    if (!networkState.controlled) return;
    const remoteState = normalizeRemoteSnapshot(snapshot);
    runtime.activePaddles = remoteState.paddles;
    Object.assign(runtime.ball, remoteState.ball);
    Object.assign(runtime.matchConfig, {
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
      isSpectator: Boolean(runtime.matchConfig.customMatch?.spectator)
    });
  }

  function beginMatch(match) {
    networkState.controlled = true;
    networkState.players = match.players || [];
    networkState.slot = match.slot || 0;
    const leaderVisuals = match.visuals || {};
    networkState.visuals = {
      arenaTheme: 'neon',
      arenaBorderColor: /^#[\da-f]{6}$/i.test(leaderVisuals.arenaBorderColor || '')
        ? leaderVisuals.arenaBorderColor : '#00f3ff',
      ballStyle: 'simple',
      ballColor: '#ffffff',
      trailColor: '#00f3ff'
    };
    dom.arenaContainer.style.setProperty('--arena-border-color', networkState.visuals.arenaBorderColor);
    runtime.matchConfig = {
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
    effectsState.particles = [];
    dom.menuOverlay.classList.add('hidden');
    dom.pauseOverlay.classList.add('hidden');
    dom.victoryOverlay.classList.add('hidden');
    dom.settingsOverlay.classList.add('hidden');
    dom.statsOverlay.classList.add('hidden');
    dom.customMatchOverlay.classList.add('hidden');
    dom.btnPause.disabled = true;
    runtime.gameState = 'playing';
    dom.modeBadge.textContent = match.mode === 'coop'
      ? '2 vs IA Coop'
      : match.mode === 'custom'
        ? 'PERSONALIZADO MULTIJUGADOR'
        : '1 vs 1';
    dom.footerHint.textContent = 'Partida multijugador en red local. Usa W/S, las flechas, el raton o la pantalla tactil.';
  }

  function handleEvents(events = []) {
    events.forEach((event) => {
      if (event.type === 'wall') audio.playWallSound();
      if (event.type === 'paddle') audio.playPaddleSound(false, event.rallyHits || 0);
      if (event.type === 'score-left' || event.type === 'score-right') {
        const scoringSide = event.type === 'score-left' ? 'left' : 'right';
        const scoringProfile = getNetworkProfileForSide(scoringSide);
        audio.playScoreSound(event.type === 'score-left', getProfileSoundPreference(scoringProfile?.name, 'goalSound'));
        triggerShake(effectsState, 8, 0.22);
      }
      if (Number.isFinite(event.x) && Number.isFinite(event.y)) {
        spawnParticles(effectsState.particles, event.x, event.y, event.color || '#00f3ff', event.count || 8);
      }
    });
  }

  function finishMatch(result) {
    runtime.gameState = 'gameover';
    runtime.matchConfig.leftScore = result.leftScore;
    runtime.matchConfig.rightScore = result.rightScore;
    runtime.matchConfig.maxRally = result.maxRally;
    runtime.matchConfig.maxSpeedMult = result.maxSpeedMult;
    const leftWon = result.winner === 'left';
    const customMatch = runtime.matchConfig.customMatch;
    const customSlot = networkState.slot === 0 ? 'p1' : 'p2';
    const customSide = customMatch?.leftTeam.some((slot) => slot.type === customSlot)
      ? 'left'
      : customMatch?.rightTeam.some((slot) => slot.type === customSlot) ? 'right' : null;
    const localWon = runtime.matchConfig.mode === '2p_coop'
      ? leftWon
      : runtime.matchConfig.mode === 'custom'
        ? customSide === 'left' ? leftWon : customSide === 'right' ? !leftWon : false
        : networkState.slot === 0 ? leftWon : !leftWon;
    const player = networkState.players[networkState.slot];
    if (runtime.matchConfig.mode === '2p') {
      const winner = networkState.players[leftWon ? 0 : 1];
      dom.winnerTitle.textContent = `GANA ${winner ? winner.name : 'EL JUGADOR'}`;
      dom.winnerTitle.style.color = winner ? winner.color : '#00f3ff';
    } else if (runtime.matchConfig.mode === 'custom') {
      dom.winnerTitle.textContent = customMatch?.spectator
        ? `GANA EQUIPO ${leftWon ? 'IZQUIERDO' : 'DERECHO'}`
        : localWon ? '¡VICTORIA!' : 'DERROTA';
      dom.winnerTitle.style.color = localWon ? '#39ff14' : '#ff007f';
    } else {
      dom.winnerTitle.textContent = localWon ? 'VICTORIA COOPERATIVA' : 'DERROTA';
      dom.winnerTitle.style.color = localWon ? '#39ff14' : '#ff007f';
    }
    dom.debugVictoryBanner.classList.toggle('hidden', !result.debug);
    dom.finalScoreP1.textContent = result.leftScore;
    dom.finalScoreP2.textContent = result.rightScore;
    dom.finalScoreP1.style.color = networkState.players[0]?.color || '#00f3ff';
    dom.finalScoreP2.style.color = runtime.matchConfig.mode === '2p'
      ? (networkState.players[1]?.color || '#ff007f')
      : '#ff007f';
    dom.statMaxRally.textContent = result.maxRally;
    dom.statMaxSpeed.textContent = `${Number(result.maxSpeedMult).toFixed(2)}x`;
    dom.btnPause.disabled = true;
    const victorySound = localWon ? getProfileSoundPreference(player?.name, 'victorySound') : 'default';
    audio.playVictoryFanfare(localWon, victorySound);
    dom.victoryOverlay.classList.remove('hidden');
    if (player) dom.footerHint.textContent = `Partida finalizada: ${player.name}`;
  }

  return { applySnapshot, beginMatch, handleEvents, finishMatch };
}
