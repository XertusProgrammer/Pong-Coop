import { BALL_BASE_SPEED, HUMAN_PADDLE_SIZES, LOGICAL_HEIGHT, LOGICAL_WIDTH, ROGER_BOSS_COLOR, ROGY_COMPANION_COLOR, SERVE_DELAY_SECONDS } from '../../../shared/game/constants.js';

const COURT_INTENSITY_MAX_SPEED = 900;

function hexToRgb(hex) {
  const normalized = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(normalized)) return null;
  return {
    r: parseInt(normalized.slice(0, 2), 16),
    g: parseInt(normalized.slice(2, 4), 16),
    b: parseInt(normalized.slice(4, 6), 16)
  };
}

function mixColors(fromHex, toHex, amount) {
  const from = hexToRgb(fromHex);
  const to = hexToRgb(toHex);
  if (!from || !to) return fromHex;
  const mix = (start, end) => Math.round(start + (end - start) * amount);
  return `rgb(${mix(from.r, to.r)}, ${mix(from.g, to.g)}, ${mix(from.b, to.b)})`;
}

export function createCanvasRenderer({ ctx, arenaOptions, getState, debugElements }) {
  const { dbgSpeed, dbgHits, dbgPhase, dbgPaddleSize, dbgAILapse } = debugElements;
      let courtIntensity = 0;
      let lastCourtIntensityUpdate = performance.now();
      function drawCourt() {
        const { settings, networkVisuals, ball } = getState();
        const visuals = networkVisuals || settings;
        const arena = arenaOptions.find((option) => option.id === visuals.arenaTheme) || arenaOptions[0];

        const now = performance.now();
        const elapsedSeconds = Math.min(0.1, Math.max(0, (now - lastCourtIntensityUpdate) / 1000));
        lastCourtIntensityUpdate = now;
        const ballSpeed = Number.isFinite(Number(ball?.speed)) ? Number(ball.speed) : BALL_BASE_SPEED;
        const targetIntensity = Math.min(1, Math.max(0, (ballSpeed - BALL_BASE_SPEED) / (COURT_INTENSITY_MAX_SPEED - BALL_BASE_SPEED)));
        courtIntensity += (targetIntensity - courtIntensity) * (1 - Math.exp(-elapsedSeconds * 7));

        ctx.fillStyle = mixColors(arena.background, arena.accent, courtIntensity * 0.22);
        ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

        // Cuadrícula sutil de fondo
        ctx.strokeStyle = arena.grid;
        ctx.lineWidth = 1;
        for (let x = 50; x < LOGICAL_WIDTH; x += 50) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, LOGICAL_HEIGHT);
          ctx.stroke();
        }
        for (let y = 50; y < LOGICAL_HEIGHT; y += 50) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(LOGICAL_WIDTH, y);
          ctx.stroke();
        }
        if (courtIntensity > 0.001) {
          const accent = hexToRgb(arena.accent);
          ctx.strokeStyle = accent
            ? `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.18 * courtIntensity})`
            : arena.grid;
          ctx.lineWidth = 1;
          for (let x = 50; x < LOGICAL_WIDTH; x += 50) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, LOGICAL_HEIGHT);
            ctx.stroke();
          }
          for (let y = 50; y < LOGICAL_HEIGHT; y += 50) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(LOGICAL_WIDTH, y);
            ctx.stroke();
          }
        }

        // Línea central discontinua
        ctx.save();
        ctx.setLineDash([12, 12]);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(LOGICAL_WIDTH / 2, 14);
        ctx.lineTo(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT - 14);
        ctx.stroke();
        ctx.restore();

        // Círculo central
        const accent = hexToRgb(arena.accent);
        ctx.strokeStyle = courtIntensity > 0.001 && accent
          ? `rgba(${accent.r}, ${accent.g}, ${accent.b}, ${0.12 + 0.34 * courtIntensity})`
          : arena.ring;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2, 62, 0, Math.PI * 2);
        ctx.stroke();
      }

      function drawPaddle(p, targetContext = ctx) {
        const ctx = targetContext;
        ctx.save();
        const glowBoost = p.hitGlow * 22;
        ctx.shadowColor = p.hitGlow > 0.15 ? '#ffffff' : p.color;
        ctx.shadowBlur = (p.isLurk || p.isRoger ? 22 : 14) + glowBoost;

        // Cuerpo principal redondeado
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.width, p.height, 7);
        ctx.fill();

        // 1A. Decoración original del Boss LURK
        if (p.isLurk) {
          ctx.shadowBlur = 0;
          const cx = p.x + p.width / 2;
          const midY = p.y + p.height / 2;
          const clawDir = p.team === 'left' ? 1 : -1;

          ctx.fillStyle = 'rgba(5, 8, 17, 0.56)';
          ctx.beginPath();
          ctx.roundRect(p.x + 3, p.y + 7, p.width - 6, Math.max(4, p.height - 14), 4);
          ctx.fill();

          ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.roundRect(p.x + 1.5, p.y + 1.5, p.width - 3, Math.max(4, p.height - 3), 6);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(cx, p.y + 16);
          ctx.lineTo(cx, p.y + p.height - 16);
          ctx.stroke();

          const diamondW = p.width * 0.34;
          const diamondH = 8;
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 8;
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.moveTo(cx, midY - diamondH);
          ctx.lineTo(cx + diamondW, midY);
          ctx.lineTo(cx, midY + diamondH);
          ctx.lineTo(cx - diamondW, midY);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.1;
          ctx.stroke();

          ctx.shadowBlur = 0;
          const tipOffsets = [p.y + 13, p.y + p.height - 13];
          tipOffsets.forEach((ty) => {
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.moveTo(cx, ty - 4.5);
            ctx.lineTo(cx + clawDir * (p.width * 0.5 + 4), ty);
            ctx.lineTo(cx, ty + 4.5);
            ctx.closePath();
            ctx.fill();
          });
        } else if (p.hasLurkSkin) {
          // 1B. Skin de LURK para el Jugador
          ctx.shadowBlur = 0;
          const cx = p.x + p.width / 2;
          const midY = p.y + p.height / 2;
          const clawDir = p.team === 'left' ? 1 : -1;

          const goldMain = '#fbbf24';
          const goldCore = '#fef08a';

          ctx.fillStyle = 'rgba(5, 8, 17, 0.68)';
          ctx.beginPath();
          ctx.roundRect(p.x + 2.6, p.y + 6, Math.max(2, p.width - 5.2), Math.max(4, p.height - 12), 4);
          ctx.fill();

          ctx.strokeStyle = 'rgba(251, 191, 36, 0.88)';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.roundRect(p.x + 1.5, p.y + 1.5, Math.max(2, p.width - 3), Math.max(4, p.height - 3), 6);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(254, 240, 138, 0.65)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(cx, p.y + 15);
          ctx.lineTo(cx, p.y + p.height - 15);
          ctx.stroke();

          const diamondW = p.width * 0.34;
          const diamondH = 8;
          ctx.shadowColor = goldMain;
          ctx.shadowBlur = 9;
          ctx.fillStyle = goldCore;
          ctx.beginPath();
          ctx.moveTo(cx, midY - diamondH);
          ctx.lineTo(cx + diamondW, midY);
          ctx.lineTo(cx, midY + diamondH);
          ctx.lineTo(cx - diamondW, midY);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = goldMain;
          ctx.lineWidth = 1.15;
          ctx.stroke();

          ctx.shadowBlur = 0;
          const tipOffsets = [p.y + 13, p.y + p.height - 13];
          tipOffsets.forEach((ty) => {
            ctx.beginPath();
            ctx.moveTo(cx, ty - 4.5);
            ctx.lineTo(cx + clawDir * (p.width * 0.5 + 4), ty);
            ctx.lineTo(cx, ty + 4.5);
            ctx.closePath();

            ctx.strokeStyle = 'rgba(5, 8, 17, 0.72)';
            ctx.lineWidth = 1.4;
            ctx.stroke();

            ctx.fillStyle = goldMain;
            ctx.fill();
          });
        }

        // 2. Skin de ROGER (Emisores + Reactor Gemelo para ROGER, ROGY y Jugadores)
        if (p.isRoger || p.isRogy || p.hasRogerSkin) {
          ctx.shadowBlur = 0;
          const cx = p.x + p.width / 2;
          const midY = p.y + p.height / 2;
          const frontDir = p.team === 'left' ? 1 : -1;
          const frontEdgeX = p.team === 'left' ? p.x + p.width : p.x;
          const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.0065);

          const cLow = (p.color || '').toLowerCase();
          const isRogerBossColor = cLow === ROGER_BOSS_COLOR.toLowerCase();
          const isRogyColor = cLow === ROGY_COMPANION_COLOR.toLowerCase();
          const isRogerPalette = isRogerBossColor || isRogyColor;

          const accentMain = isRogerBossColor ? '#e879f9' : (isRogyColor ? '#f9a8d4' : p.color);
          const accentCore = isRogerBossColor ? '#f5d0fe' : '#ffffff';
          const rimColor = isRogerBossColor
            ? 'rgba(232, 121, 249, 0.9)'
            : (isRogyColor ? 'rgba(249, 168, 212, 0.9)' : 'rgba(255, 255, 255, 0.78)');
          const nodeOffsetY = Math.min(13, Math.max(5, p.height * 0.14));

          // Bobinas emisoras exteriores alineadas con los núcleos
          if (p.height >= 28) {
            [-nodeOffsetY, nodeOffsetY].forEach((oy) => {
              const ty = midY + oy;
              ctx.fillStyle = accentMain;
              ctx.beginPath();
              ctx.moveTo(frontEdgeX, ty - 5);
              ctx.lineTo(frontEdgeX + frontDir * 3.8, ty - 2.1);
              ctx.lineTo(frontEdgeX + frontDir * 3.8, ty + 2.1);
              ctx.lineTo(frontEdgeX, ty + 5);
              ctx.closePath();
              ctx.fill();

              ctx.strokeStyle = accentCore;
              ctx.lineWidth = 0.85;
              ctx.stroke();
            });
          }

          // Cámara interior oscura de alto contraste
          ctx.fillStyle = isRogerPalette ? 'rgba(14, 6, 32, 0.76)' : 'rgba(6, 10, 24, 0.86)';
          ctx.beginPath();
          ctx.roundRect(p.x + 2.4, p.y + 5, Math.max(2, p.width - 4.8), Math.max(4, p.height - 10), 4.5);
          ctx.fill();

          // Reborde interior luminoso
          ctx.strokeStyle = rimColor;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(p.x + 1.4, p.y + 1.4, Math.max(2, p.width - 2.8), Math.max(4, p.height - 2.8), 6);
          ctx.stroke();

          // Eje central y anclajes superior/inferior
          if (p.height >= 34) {
            ctx.strokeStyle = accentMain;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.moveTo(cx, p.y + 10);
            ctx.lineTo(cx, p.y + p.height - 10);
            ctx.stroke();

            const capTickW = Math.max(2, p.width * 0.22);
            [p.y + 11, p.y + p.height - 11].forEach((capY) => {
              ctx.beginPath();
              ctx.moveTo(cx - capTickW, capY);
              ctx.lineTo(cx + capTickW, capY);
              ctx.stroke();
            });
          }

          // Puente armónico curvo entre ambos núcleos
          if (p.height >= 24) {
            const bowX = Math.max(2.2, p.width * 0.21);
            ctx.strokeStyle = accentMain;
            ctx.lineWidth = 1.15;
            [-bowX, bowX].forEach((bx) => {
              ctx.beginPath();
              ctx.moveTo(cx, midY - nodeOffsetY);
              ctx.quadraticCurveTo(cx + bx, midY, cx, midY + nodeOffsetY);
              ctx.stroke();
            });
          }

          // Núcleos gemelos orbitales con pulso suave
          const coreRadius = Math.min(2.6, p.width * 0.19) + pulse * 0.35;
          const ringRadius = coreRadius + 1.35;

          [-nodeOffsetY, nodeOffsetY].forEach((oy) => {
            ctx.shadowBlur = 0;
            ctx.strokeStyle = accentMain;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(cx, midY + oy, ringRadius, 0, Math.PI * 2);
            ctx.stroke();

            ctx.shadowColor = accentMain;
            ctx.shadowBlur = 8 + pulse * 6;
            ctx.fillStyle = accentCore;
            ctx.beginPath();
            ctx.arc(cx, midY + oy, coreRadius, 0, Math.PI * 2);
            ctx.fill();
          });
        }

        // Destello blanco brillante al impactar
        if (p.hitGlow > 0.02) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = `rgba(255, 255, 255, ${p.hitGlow * 0.78})`;
          ctx.beginPath();
          ctx.roundRect(p.x - 1, p.y - 1, p.width + 2, p.height + 2, 8);
          ctx.fill();
        }

        ctx.restore();
      }

      function refreshPaddlePreviewCanvases() {
        const { settings } = getState();
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const previewMargin = 28;
        const previewHeight = HUMAN_PADDLE_SIZES[settings.difficulty] || 118;

        document.querySelectorAll('[data-battle-paddle-preview]').forEach((preview) => {
          const paddle = {
            x: previewMargin,
            y: previewMargin,
            width: 14,
            height: previewHeight,
            color: preview.dataset.color,
            team: preview.dataset.team || 'left',
            hitGlow: 0,
            hasLurkSkin: preview.dataset.skin === 'lurk',
            hasRogerSkin: preview.dataset.skin === 'roger',
            isLurk: false,
            isRoger: false,
            isRogy: false
          };
          const logicalWidth = paddle.width + previewMargin * 2;
          const logicalHeight = paddle.height + previewMargin * 2;
          const backingWidth = Math.ceil(logicalWidth * pixelRatio);
          const backingHeight = Math.ceil(logicalHeight * pixelRatio);
          if (preview.width !== backingWidth) preview.width = backingWidth;
          if (preview.height !== backingHeight) preview.height = backingHeight;

          const previewContext = preview.getContext('2d');
          if (!previewContext) throw new Error('No se pudo crear el contexto de la preview de pala');
          previewContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
          previewContext.clearRect(0, 0, logicalWidth, logicalHeight);
          drawPaddle(paddle, previewContext);

          const requestedHeight = Number(preview.dataset.previewHeight);
          const scale = Number.isFinite(requestedHeight) && requestedHeight > 0
            ? requestedHeight / paddle.height
            : Number(preview.dataset.previewScale);
          if (!Number.isFinite(scale) || scale <= 0) {
            throw new Error('La escala de la preview de pala no es válida');
          }
          preview.style.width = `${logicalWidth * scale}px`;
          preview.style.height = `${logicalHeight * scale}px`;

          if (preview.dataset.previewPosition === 'settings') {
            preview.style.left = `calc(7% - ${previewMargin * scale}px)`;
            preview.style.top = '50%';
            preview.style.transform = 'translateY(-50%)';
          }
        });
      }

      function drawBall() {
        const { settings, networkVisuals, ball } = getState();
        const visuals = networkVisuals || settings;
        // Estela de la pelota
        ctx.save();
        for (let i = 0; i < ball.trail.length; i++) {
          const t = ball.trail[i];
          const ratio = (i + 1) / ball.trail.length;
          ctx.globalAlpha = t.lurk ? ratio * 0.38 : ratio * 0.3;
          ctx.fillStyle = t.lurk ? '#dc143c' : visuals.trailColor || '#00f3ff';
          ctx.beginPath();
          ctx.arc(t.x, t.y, ball.radius * ratio * 0.92, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        ctx.save();
        ctx.shadowColor = ball.lurkBoosted ? '#dc143c' : visuals.trailColor || '#00f3ff';
        ctx.shadowBlur = ball.lurkBoosted ? 24 : 16;

        ctx.fillStyle = ball.lurkBoosted ? '#ff2a55' : visuals.ballColor || '#ffffff';
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
        ctx.fill();

        if (ball.lurkBoosted) {
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(ball.x, ball.y, ball.radius + 3, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      function drawServeCountdown() {
        const { matchConfig } = getState();
        if (matchConfig.serveDelayTimer <= 0) return;
        const progress = 1 - (matchConfig.serveDelayTimer / SERVE_DELAY_SECONDS);

        ctx.save();
        ctx.strokeStyle = matchConfig.lastPointColor || '#00f3ff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
        ctx.stroke();

        if (matchConfig.lastPointMessage) {
          ctx.font = '700 16px Orbitron, sans-serif';
          ctx.fillStyle = matchConfig.lastPointColor || '#ffffff';
          ctx.textAlign = 'center';
          ctx.fillText(matchConfig.lastPointMessage, LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 - 52);
        }
        ctx.restore();
      }

      function drawHUD() {
        const { matchConfig } = getState();
        ctx.save();
        ctx.font = '900 44px Orbitron, sans-serif';
        ctx.textAlign = 'center';

        ctx.fillStyle = 'rgba(241, 245, 249, 0.22)';
        ctx.fillText(String(matchConfig.leftScore), LOGICAL_WIDTH / 2 - 80, 62);

        if (matchConfig.isBossMatch) {
          const livesLeft = Math.max(0, 3 - matchConfig.rightScore);
          ctx.font = '700 24px Inter, sans-serif';
          ctx.fillStyle = '#ff2a55';
          ctx.fillText('❤️'.repeat(livesLeft) + '🖤'.repeat(3 - livesLeft), LOGICAL_WIDTH / 2 + 95, 56);
        } else {
          ctx.fillText(String(matchConfig.rightScore), LOGICAL_WIDTH / 2 + 80, 62);
        }
        ctx.restore();
      }

      function updateDebugTelemetry() {
        const { debugMode, ball, matchConfig, activePaddles, networkControlled } = getState();
        if (!debugMode) return;
        dbgSpeed.textContent = `${Math.round(ball.speed)} px/s`;
        dbgHits.textContent = String(matchConfig.rallyHits);
        dbgPhase.textContent = ball.lurkBoosted ? '⚡ LURK +42%' : (matchConfig.rallyHits >= 10 ? 'SOBRECARGA' : 'NORMAL');
        dbgPhase.style.color = ball.lurkBoosted ? '#fbbf24' : '#00f3ff';

        const p1 = networkControlled
          ? activePaddles.find((p) => p.networkPlayerIndex === 0) || activePaddles[0]
          : activePaddles.find((p) => p.control === 'p1');
        const p2 = networkControlled
          ? activePaddles.find((p) => p.networkPlayerIndex === 1) || activePaddles[1]
          : activePaddles.find((p) => p.control === 'p2');
        dbgPaddleSize.textContent = p2
          ? `J1:${Math.round(p1?.height || 0)}px | J2:${Math.round(p2.height)}px`
          : `J1:${Math.round(p1?.height || 0)}px`;

        const anyLapse = activePaddles.some((p) => p.control === 'ai' && p.aiLapse);
        dbgAILapse.textContent = anyLapse ? 'COBERTURA' : 'NO';
      }

      function renderFrame() {
        const { shakeTime, gameState, shakeIntensity, activePaddles, particles } = getState();
        ctx.save();
        if (shakeTime > 0 && gameState === 'playing') {
          const dx = (Math.random() * 2 - 1) * shakeIntensity;
          const dy = (Math.random() * 2 - 1) * shakeIntensity;
          ctx.translate(dx, dy);
        }

        drawCourt();
        drawHUD();

        activePaddles.forEach((paddle) => drawPaddle(paddle));
        drawBall();
        drawServeCountdown();

        // Partículas
        for (let i = particles.length - 1; i >= 0; i--) {
          const pt = particles[i];
          const alpha = Math.max(0, pt.life / pt.maxLife);
          ctx.fillStyle = pt.color;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.restore();
      }


  return { drawCourt, drawPaddle, refreshPaddlePreviewCanvases, drawBall, drawServeCountdown, drawHUD, updateDebugTelemetry, renderFrame };
}
