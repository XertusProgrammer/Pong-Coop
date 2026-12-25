import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDataForStorage, normalizeDataForRuntime } from '../../../shared/dataSchema.js';

test('runtime settings stay synchronized when direct and nested fields are both present', () => {
  const stored = normalizeDataForStorage({
    settings: {
      p1Name: 'VETERAN',
      p2Name: 'VETERAN 2',
      p1Color: '#dc143c',
      p2Color: '#ffe600',
      p1LurkSkin: true,
      p2LurkSkin: false,
      p1RogerSkin: false,
      p2RogerSkin: false,
      arenaTheme: 'neon',
      arenaBorderColor: '#00f3ff',
      ballStyle: 'simple',
      ballColor: '#ffffff',
      trailColor: '#00f3ff',
      muted: true,
      volume: 0,
      activePlayers: {
        left: { profile: 'ROOKIE', color: '#00f3ff', lurkSkin: false, rogerSkin: false },
        right: { profile: 'JUGADOR 2', color: '#39ff14', lurkSkin: false, rogerSkin: false }
      },
      arena: { theme: 'old', borderColor: '#123456' },
      ball: { style: 'old', color: '#123456', trailColor: '#123456' },
      audio: { muted: false, volume: 100 }
    },
    statsDB: {}
  });

  assert.equal(stored.settings.activePlayers.left.profile, 'VETERAN');
  assert.equal(stored.settings.activePlayers.right.profile, 'VETERAN 2');
  assert.equal(stored.settings.arena.borderColor, '#00f3ff');
  assert.equal(stored.settings.ball.style, 'simple');
  assert.deepEqual(stored.settings.audio, { muted: true, volume: 0 });

  const runtime = normalizeDataForRuntime(stored);
  assert.equal(runtime.settings.p1Name, 'VETERAN');
  assert.equal(runtime.settings.p2Name, 'VETERAN 2');
  assert.equal(runtime.settings.arenaBorderColor, '#00f3ff');
});
