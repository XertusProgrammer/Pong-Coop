export function spawnParticles(particles, x, y, color, count = 14, random = Math.random) {
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const speed = 70 + random() * 260;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.32 + random() * 0.25,
      maxLife: 0.55,
      size: 2 + random() * 3.5,
      color
    });
  }
}

export function triggerShake(state, intensity, duration) {
  state.shakeIntensity = Math.max(state.shakeIntensity, intensity);
  state.shakeTime = Math.max(state.shakeTime, duration);
}

export function updateEffects(state, dt) {
  if (state.shakeTime > 0) {
    state.shakeTime = Math.max(0, state.shakeTime - dt);
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const particle = state.particles[i];
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
    if (particle.life <= 0) state.particles.splice(i, 1);
  }
}
