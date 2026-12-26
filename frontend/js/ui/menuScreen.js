import {
  AI_PROFILES,
  BOSS_CHALLENGE_COSTS,
  LURK_BOSS_COLOR,
  ROGER_BOSS_COLOR,
  ROGY_COMPANION_COLOR
} from '../../../shared/game/constants.js';

export function createMenuScreen(dependencies) {
  const { settings, profileColorNames, ensurePlayerProfile, enforceLurkOwnership, isDifficultyUnlocked, hasPlayerDefeatedRoger, hasPlayerDefeatedLurk, refreshPaddlePreviewCanvases, isMenuDebugMode, addPlayerGold, saveSettings, saveStatsDB, showToast, elements } = dependencies;
  let statsDB = dependencies.statsDB;
  const { playersPreviewBar, customBannerTitle, customBannerDetails, modeBadge, btnDiffNormal, btnDiffHard, btnDiffRoger, btnDiffImpossible, difficultyGrid, diffUnlockHint, mainDifficultySection, customModePreviewBox, bossScoreRuleBox, bossScoreRuleInner, bossScoreRuleText, controlsSummary, menuDebugPlayerSelect, btnMenuDebugToggleSkin, btnMenuDebugToggleRoger, btnMenuDebugUnlockDiffs, btnMenuDebugAddGold, btnMenuDebugResetGold } = elements;
      function renderStarSVG(status, bossLabel = 'LURK') {
        const isRoger = bossLabel === 'ROGER';
        const goldStroke = isRoger ? '#e879f9' : LURK_BOSS_COLOR;
        const debugStroke = isRoger ? '#c084fc' : '#cbd5e1';
        if (status === 'legit') {
          return `<span class="star-slot-wrap" title="${bossLabel} derrotado legítimamente"><svg width="18" height="18" viewBox="0 0 24 24" fill="#fbbf24" stroke="${goldStroke}" stroke-width="1.8"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span>`;
        }
        if (status === 'debug') {
          return `<span class="star-slot-wrap" title="${bossLabel} derrotado con Debug"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${debugStroke}" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span>`;
        }
        return `<span class="star-slot-wrap" title="${bossLabel} aún no derrotado"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(148,163,184,0.35)" stroke-width="1.6"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span>`;
      }

      function renderPlayersPreviewBar() {
        const p1Prof = ensurePlayerProfile(settings.p1Name, settings.p1Color);
        const p2Prof = ensurePlayerProfile(settings.p2Name, settings.p2Color);
        const activePlayerNumbers = new Set();
        const playerTeams = new Map();
        if (settings.mode === '2p_coop') {
          activePlayerNumbers.add(1);
          activePlayerNumbers.add(2);
          playerTeams.set(1, 'left');
          playerTeams.set(2, 'left');
        } else if (settings.mode === '2p') {
          activePlayerNumbers.add(1);
          activePlayerNumbers.add(2);
          playerTeams.set(1, 'left');
          playerTeams.set(2, 'right');
        } else if (settings.mode === 'custom') {
          const customMatch = settings.customMatch || {};
          if (!customMatch.spectator) {
            [
              { side: 'left', slots: customMatch.leftTeam || [] },
              { side: 'right', slots: customMatch.rightTeam || [] }
            ].forEach(({ side, slots }) => {
              slots.forEach((slot) => {
                const playerNumber = slot.type === 'p1' ? 1 : slot.type === 'p2' ? 2 : null;
                if (playerNumber === null) return;
                activePlayerNumbers.add(playerNumber);
                if (!playerTeams.has(playerNumber)) playerTeams.set(playerNumber, side);
              });
            });
          }
        } else {
          activePlayerNumbers.add(1);
          playerTeams.set(1, 'left');
        }

        const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (character) => ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;'
        })[character]);
        const renderProfileCard = (playerNumber, profile, color, lurkSkin, rogerSkin) => {
          const safeColor = /^#[\da-f]{6}$/i.test(color) ? color : '#00f3ff';
          const colorName = profileColorNames.get(safeColor.toLowerCase()) || 'Personalizado';
          const safeName = escapeHTML(profile.name);
          const skin = lurkSkin ? 'LURK' : rogerSkin ? 'ROGER' : 'CLÁSICA';
          const skinId = lurkSkin ? 'lurk' : rogerSkin ? 'roger' : 'classic';
          const skinClass = lurkSkin ? 'is-lurk' : rogerSkin ? 'is-roger' : '';
          const team = playerTeams.get(playerNumber) || 'left';
          const gold = Number.isFinite(profile.gold) ? Math.max(0, Math.floor(profile.gold)) : 0;
          return `
            <article class="player-profile-card" style="--profile-color:${safeColor}" data-profile-player="${playerNumber}">
              <div class="profile-card-main">
                <span class="profile-paddle-icon ${skinClass}" aria-hidden="true">
                  <canvas id="profilePaddlePreview${playerNumber}" class="profile-paddle-canvas battle-paddle-preview" data-battle-paddle-preview data-skin="${skinId}" data-color="${safeColor}" data-team="${team}" data-preview-height="30"></canvas>
                </span>
                <div class="profile-card-identity">
                  <span class="profile-player-role">JUGADOR ${playerNumber}</span>
                  <div class="profile-name-row">
                    <strong class="profile-player-name">${safeName}</strong>
                    <span class="profile-achievements" aria-label="Estrellas de jefes">
                      ${renderStarSVG(profile.rogerStatus, 'ROGER')}
                      ${renderStarSVG(profile.lurkStatus, 'LURK')}
                    </span>
                  </div>
                </div>
                <span class="profile-gold" title="Oro acumulado">
                  <span class="profile-gold-label">ORO</span>
                  <strong class="profile-gold-value"><span aria-hidden="true">🪙</span>${gold}</strong>
                </span>
              </div>
              <div class="profile-card-details">
                <span class="profile-color-value" title="Color actual: ${colorName}">
                  <span class="profile-color-swatch"></span>${colorName}
                </span>
                <span class="profile-paddle-name">Pala ${skin}</span>
              </div>
            </article>
          `;
        };
        const profiles = [];
        if (activePlayerNumbers.has(1)) {
          profiles.push(renderProfileCard(
            1, p1Prof, settings.p1Color, settings.p1LurkSkin, settings.p1RogerSkin
          ));
        }
        if (activePlayerNumbers.has(2)) {
          profiles.push(renderProfileCard(
            2, p2Prof, settings.p2Color, settings.p2LurkSkin, settings.p2RogerSkin
          ));
        }
        playersPreviewBar.innerHTML = profiles.length
          ? profiles.join('')
          : '<div class="profile-empty-state">Sin perfiles humanos activos en esta partida</div>';
        refreshPaddlePreviewCanvases();
      }

      function describeCustomSlot(slot) {
        if (slot.type === 'p1') return settings.p1Name;
        if (slot.type === 'p2') return settings.p2Name;
        if (slot.type === 'lurk') return '👑 LURK';
        if (slot.type === 'roger') return '👾 ROGER';
        return `IA (${AI_PROFILES[slot.diff]?.label || 'Normal'})`;
      }

      function updateCustomMatchBanner() {
        const cm = settings.customMatch;
        const lCount = cm.leftTeam.length;
        const rCount = cm.rightTeam.length;
        const specTag = cm.spectator ? ' • 👁️ ESPECTADOR' : '';
        customBannerTitle.textContent = `Enfrentamiento: ${lCount} vs ${rCount}${specTag}`;
        const lNames = cm.leftTeam.map(describeCustomSlot).join(' + ');
        const rNames = cm.rightTeam.map(describeCustomSlot).join(' + ');
        customBannerDetails.textContent = `Izq: ${lNames}  |  Der: ${rNames}`;
      }

      function updateModeBadge() {
        const modeLabels = {
          '1p': '1 vs IA',
          '2p_coop': '2 vs 1 COOP',
          '2p': '2 JUGADORES',
          'custom': `PERSONALIZADO ${settings.customMatch.leftTeam.length}v${settings.customMatch.rightTeam.length}`
        };
        if (settings.mode === '2p' || settings.mode === 'custom') {
          modeBadge.textContent = modeLabels[settings.mode];
        } else {
          let diffLabel = (AI_PROFILES[settings.difficulty]?.label || 'Fácil').toUpperCase();
          if (settings.difficulty === 'impossible') diffLabel = 'vs LURK';
          if (settings.difficulty === 'roger') diffLabel = 'vs ROGER';
          modeBadge.textContent = `${modeLabels[settings.mode]} • ${diffLabel}`;
        }
      }

      function updateMenuUI() {
        enforceLurkOwnership();

        document.querySelectorAll('[data-mode]').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.mode === settings.mode);
        });

        const normalUnlocked = isDifficultyUnlocked('normal', settings.mode);
        const hardUnlocked = isDifficultyUnlocked('hard', settings.mode);
        const lurkUnlockedBoss = hasPlayerDefeatedRoger(settings.p1Name);
        const rogerDefeated = hasPlayerDefeatedRoger(settings.p1Name);
        const lurkDefeated = hasPlayerDefeatedLurk(settings.p1Name);
        const playerGold = ensurePlayerProfile(settings.p1Name, settings.p1Color).gold;

        if (settings.difficulty === 'normal' && !normalUnlocked) settings.difficulty = 'easy';
        if (settings.difficulty === 'hard' && !hardUnlocked) {
          settings.difficulty = normalUnlocked ? 'normal' : 'easy';
        }
        if ((settings.difficulty === 'impossible' || settings.difficulty === 'roger') && settings.mode !== '1p') {
          settings.difficulty = 'easy';
        }
        if (settings.difficulty === 'impossible' && !lurkUnlockedBoss) {
          settings.difficulty = 'easy';
        }

        btnDiffNormal.disabled = !normalUnlocked;
        btnDiffNormal.classList.toggle('locked', !normalUnlocked);
        btnDiffNormal.textContent = normalUnlocked ? 'Normal' : '🔒 Normal';

        btnDiffHard.disabled = !hardUnlocked;
        btnDiffHard.classList.toggle('locked', !hardUnlocked);
        btnDiffHard.textContent = hardUnlocked ? 'Difícil' : '🔒 Difícil';

        const bossAllowed = settings.mode === '1p';
        btnDiffRoger.style.display = 'flex';
        btnDiffRoger.textContent = `vs ROGER · ${BOSS_CHALLENGE_COSTS.roger} 🪙`;
        const rogerAffordable = playerGold >= BOSS_CHALLENGE_COSTS.roger;
        btnDiffRoger.disabled = !bossAllowed;
        btnDiffRoger.classList.toggle('locked', btnDiffRoger.disabled);
        btnDiffRoger.title = !bossAllowed
          ? 'Solo disponible en modo 1 vs IA'
          : rogerDefeated
            ? 'Ya has derrotado a ROGER; puedes abrir la confirmación para ver el motivo de bloqueo.'
            : `Cuesta ${BOSS_CHALLENGE_COSTS.roger} monedas por enfrentamiento${rogerAffordable ? '' : ' (saldo insuficiente)'}`;

        // Casilla de LURK: oculta e inaccesible hasta derrotar a ROGER
        if (lurkUnlockedBoss) {
          btnDiffImpossible.style.display = 'flex';
          btnDiffImpossible.textContent = `vs LURK · ${BOSS_CHALLENGE_COSTS.impossible} 🪙`;
          const lurkAffordable = playerGold >= BOSS_CHALLENGE_COSTS.impossible;
          btnDiffImpossible.disabled = !bossAllowed;
          btnDiffImpossible.classList.toggle('locked', btnDiffImpossible.disabled);
          btnDiffImpossible.title = !bossAllowed
            ? 'Solo disponible en modo 1 vs IA'
            : lurkDefeated
              ? 'Ya has derrotado a LURK; puedes abrir la confirmación para ver el motivo de bloqueo.'
              : `Cuesta ${BOSS_CHALLENGE_COSTS.impossible} monedas por enfrentamiento${lurkAffordable ? '' : ' (saldo insuficiente)'}`;
          difficultyGrid.className = 'segmented-grid-5';
        } else {
          btnDiffImpossible.style.display = 'none';
          btnDiffImpossible.disabled = true;
          difficultyGrid.className = 'segmented-grid-4';
        }

        if (!normalUnlocked) {
          diffUnlockHint.textContent = 'Gana en Fácil para desbloquear Normal';
        } else if (!hardUnlocked) {
          diffUnlockHint.textContent = 'Gana en Normal para desbloquear Difícil';
        } else if (!lurkUnlockedBoss) {
          diffUnlockHint.textContent = 'Derrota a ROGER para revelar al siguiente jefe';
        } else {
          diffUnlockHint.textContent = 'Todos los desafíos desbloqueados';
        }

        document.querySelectorAll('[data-diff]').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.diff === settings.difficulty);
        });

        const showDiffSection = settings.mode === '1p' || settings.mode === '2p_coop';
        mainDifficultySection.classList.toggle('is-collapsed', !showDiffSection);

        const showCustomSection = settings.mode === 'custom';
        customModePreviewBox.classList.toggle('is-collapsed', !showCustomSection);
        if (showCustomSection) {
          updateCustomMatchBanner();
        }

        const isBoss = settings.mode === '1p' && (settings.difficulty === 'impossible' || settings.difficulty === 'roger');
        bossScoreRuleBox.style.display = isBoss ? 'block' : 'none';
        if (isBoss) {
          if (settings.difficulty === 'roger') {
            bossScoreRuleInner.style.borderColor = '#a855f7';
            bossScoreRuleInner.style.background = 'rgba(36, 12, 64, 0.84)';
            bossScoreRuleText.style.color = '#e9d5ff';
            bossScoreRuleText.textContent = '👾 DUELO BOSS: Marca 1 punto a ROGER • Tienes 3 vidas ❤️❤️❤️';
          } else {
            bossScoreRuleInner.style.borderColor = '#dc143c';
            bossScoreRuleInner.style.background = 'rgba(45, 6, 16, 0.78)';
            bossScoreRuleText.style.color = '#fda4af';
            bossScoreRuleText.textContent = '👑 DUELO BOSS: Marca 1 punto a LURK • Tienes 3 vidas ❤️❤️❤️';
          }
        }

        if (settings.mode === '1p') {
          controlsSummary.innerHTML = `
            <div><strong>${settings.p1Name}:</strong> Teclas <span class="key-badge">W / S</span>, <span class="key-badge">↑ / ↓</span> o <span class="key-badge">Ratón / Táctil</span></div>
            <div>Partida a <strong>5 puntos</strong> • <span class="key-badge">Espacio</span> Pausa</div>
          `;
        } else if (settings.mode === '2p_coop') {
          controlsSummary.innerHTML = `
            <div><strong>${settings.p1Name} (Adelante):</strong> <span class="key-badge">W / S</span> &nbsp;|&nbsp; <strong>${settings.p2Name} (Atrás):</strong> <span class="key-badge">↑ / ↓</span></div>
            <div>Ratón desactivado en cooperativo • Partida a <strong>5 puntos</strong></div>
          `;
        } else if (settings.mode === '2p') {
          controlsSummary.innerHTML = `
            <div><strong>${settings.p1Name} (Izquierda):</strong> <span class="key-badge">W / S</span> &nbsp;|&nbsp; <strong>${settings.p2Name} (Derecha):</strong> <span class="key-badge">↑ / ↓</span></div>
            <div>Ratón desactivado en duelo local • Partida a <strong>5 puntos</strong></div>
          `;
        } else {
          controlsSummary.innerHTML = `
            <div><strong>${settings.p1Name}:</strong> <span class="key-badge">W / S</span> &nbsp;|&nbsp; <strong>${settings.p2Name}:</strong> <span class="key-badge">↑ / ↓</span></div>
            <div>Modo Personalizado • Partida a <strong>5 puntos</strong></div>
          `;
        }

        renderPlayersPreviewBar();
        updateModeBadge();
        refreshMenuDebugPanel();
      }

      function refreshMenuDebugPanel() {
        if (!isMenuDebugMode()) return;
        ensurePlayerProfile(settings.p1Name, settings.p1Color);
        ensurePlayerProfile(settings.p2Name, settings.p2Color);
        const names = Object.keys(statsDB);
        const currentVal = menuDebugPlayerSelect.value;
        menuDebugPlayerSelect.innerHTML = names.map((n) => `<option value="${n}">${n}</option>`).join('');
        if (currentVal && names.includes(currentVal)) {
          menuDebugPlayerSelect.value = currentVal;
        }
        const target = statsDB[menuDebugPlayerSelect.value];
        if (target) {
          document.querySelectorAll('[data-dbg-star]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.dbgStar === target.lurkStatus);
          });
          btnMenuDebugToggleSkin.textContent = target.lurkUnlocked ? '⚔️ Desbloqueo: ON' : '⚔️ Desbloqueo: OFF';
          btnMenuDebugToggleSkin.classList.toggle('active', Boolean(target.lurkUnlocked));

          document.querySelectorAll('[data-dbg-roger-star]').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.dbgRogerStar === target.rogerStatus);
          });
          btnMenuDebugToggleRoger.textContent = target.rogerUnlocked ? '👾 Desbloqueo: ON' : '👾 Desbloqueo: OFF';
          btnMenuDebugToggleRoger.classList.toggle('active', Boolean(target.rogerUnlocked));
        }
      }
  function bindEvents() {
        // Selección de modo y dificultad
        document.querySelectorAll('[data-mode]').forEach((btn) => {
          btn.addEventListener('click', () => {
            settings.mode = btn.dataset.mode;
            saveSettings();
            updateMenuUI();
          });
        });

        document.querySelectorAll('[data-diff]').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (btn.disabled) return;
            settings.difficulty = btn.dataset.diff;
            saveSettings();
            updateMenuUI();
          });
        });
        // Menu Debug (Shift + M)
        menuDebugPlayerSelect.addEventListener('change', refreshMenuDebugPanel);
        document.querySelectorAll('[data-dbg-star]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const prof = statsDB[menuDebugPlayerSelect.value];
            if (!prof) return;
            prof.lurkStatus = btn.dataset.dbgStar;
            prof.lurkUnlocked = prof.lurkStatus === 'legit';
            if (!prof.lurkUnlocked) {
              prof.lurkSkin = false;
              if ((prof.color || '').toLowerCase() === LURK_BOSS_COLOR.toLowerCase()) {
                prof.color = '#00f3ff';
              }
            }
            saveStatsDB();
            updateMenuUI();
          });
        });

        btnMenuDebugToggleSkin.addEventListener('click', () => {
          const prof = statsDB[menuDebugPlayerSelect.value];
          if (!prof) return;
          prof.lurkUnlocked = !prof.lurkUnlocked;
          if (prof.lurkUnlocked && prof.lurkStatus === 'none') {
            prof.lurkStatus = 'legit';
          }
          if (!prof.lurkUnlocked) {
            prof.lurkSkin = false;
            if ((prof.color || '').toLowerCase() === LURK_BOSS_COLOR.toLowerCase()) {
              prof.color = '#00f3ff';
            }
          }
          saveStatsDB();
          updateMenuUI();
        });

        btnMenuDebugUnlockDiffs.addEventListener('click', () => {
          const prof = statsDB[menuDebugPlayerSelect.value];
          if (!prof) return;
          prof.unlockedNormal = true;
          prof.unlockedHard = true;
          saveStatsDB();
          updateMenuUI();
          showToast(`Dificultades desbloqueadas para ${prof.name}`);
        });
        document.querySelectorAll('[data-dbg-roger-star]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const prof = statsDB[menuDebugPlayerSelect.value];
            if (!prof) return;
            prof.rogerStatus = btn.dataset.dbgRogerStar;
            prof.rogerUnlocked = prof.rogerStatus === 'legit';
            if (!prof.rogerUnlocked) {
              prof.rogerSkin = false;
              const cLow = (prof.color || '').toLowerCase();
              if (cLow === ROGER_BOSS_COLOR.toLowerCase() || cLow === ROGY_COMPANION_COLOR.toLowerCase()) {
                prof.color = '#00f3ff';
              }
            }
            saveStatsDB();
            updateMenuUI();
          });
        });

        btnMenuDebugToggleRoger.addEventListener('click', () => {
          const prof = statsDB[menuDebugPlayerSelect.value];
          if (!prof) return;
          prof.rogerUnlocked = !prof.rogerUnlocked;
          if (prof.rogerUnlocked && prof.rogerStatus === 'none') {
            prof.rogerStatus = 'legit';
          }
          if (!prof.rogerUnlocked) {
            prof.rogerSkin = false;
            const cLow = (prof.color || '').toLowerCase();
            if (cLow === ROGER_BOSS_COLOR.toLowerCase() || cLow === ROGY_COMPANION_COLOR.toLowerCase()) {
              prof.color = '#00f3ff';
            }
          }
          saveStatsDB();
          updateMenuUI();
        });
	btnMenuDebugAddGold.addEventListener('click', () => {
          const prof = statsDB[menuDebugPlayerSelect.value];
          if (!prof) return;
          const total = addPlayerGold(prof.name, 100);
          updateMenuUI();
          showToast(`${prof.name}: +100 Oro (Total: ${total})`);
        });

        btnMenuDebugResetGold.addEventListener('click', () => {
          const prof = statsDB[menuDebugPlayerSelect.value];
          if (!prof) return;
          prof.gold = 0;
          saveStatsDB();
          updateMenuUI();
          showToast(`Oro de ${prof.name} reiniciado a 0`);
        });
  }

  return {
    renderStarSVG,
    updateMenuUI,
    refreshMenuDebugPanel,
    bindEvents,
    setStatsDB(nextStatsDB) {
      statsDB = nextStatsDB;
    }
  };
}
