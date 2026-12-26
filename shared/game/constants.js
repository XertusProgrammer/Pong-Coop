export const LOGICAL_WIDTH = 1000;
export const LOGICAL_HEIGHT = 560;
export const BALL_BASE_SPEED = 430;
export const MAX_BOUNCE_ANGLE = Math.PI * 0.34;
export const SERVE_DELAY_SECONDS = 0.95;
export const AI_PADDLE_SPEED = 560;
export const HUMAN_PADDLE_SPEED = 567;
export const LURK_PADDLE_HEIGHT = 208;
export const LURK_PADDLE_WIDTH = 18;
export const LURK_SHOT_MULTIPLIER = 1.42;
export const COOP_PASS_SPEED_MULTIPLIER = 1.25;
export const LURK_BOSS_COLOR = '#dc143c';
export const ROGER_PADDLE_HEIGHT = 121;
export const ROGER_PADDLE_WIDTH = 24;
export const ROGER_BOSS_COLOR = '#a855f7';
export const ROGY_COMPANION_COLOR = '#f9a8d4';
export const ROGY_PADDLE_HEIGHT = 81;
export const ROGY_PADDLE_WIDTH = 14;
export const MAX_ROGERS_PER_TEAM = 3;
export const AI_FIXED_COLOR = '#ff007f';
export const COIN_REWARDS = Object.freeze({ easy: 1, normal: 5, hard: 20 });
export const BOSS_CHALLENGE_COSTS = Object.freeze({ roger: 6, impossible: 10 });

export const HUMAN_PADDLE_SIZES = {
  easy: 132,
  normal: 118,
  hard: 96,
  impossible: 96,
  roger: 96
};

export const COLOR_PALETTE = [
  { name: 'Cian Neón', hex: '#00f3ff' },
  { name: 'Lima Neón', hex: '#39ff14' },
  { name: 'Amarillo Solar', hex: '#ffe600' },
  { name: 'Naranja Plasma', hex: '#ff6a00' },
  { name: 'Azul Eléctrico', hex: '#3b82f6' },
  { name: 'Blanco Estelar', hex: '#f1f5f9' }
];

export const AI_PROFILES = {
  easy: {
    label: 'Fácil',
    reactionInterval: 0.32,
    trackThresholdX: 480,
    errorRange: 37,
    predictBounces: false,
    maxPredictedBounces: 0,
    cornerAimOffset: 0,
    coordination: 0.15
  },
  normal: {
    label: 'Normal',
    reactionInterval: 0.22,
    trackThresholdX: 340,
    errorRange: 24,
    predictBounces: true,
    maxPredictedBounces: 1,
    cornerAimOffset: 14,
    coordination: 0.55
  },
  hard: {
    label: 'Difícil',
    reactionInterval: 0.13,
    trackThresholdX: 520,
    errorRange: 14,
    predictBounces: true,
    maxPredictedBounces: 3,
    cornerAimOffset: 28,
    coordination: 0.95,
    speedMult: 1.12
  },
  lurk: {
    label: 'LURK',
    reactionInterval: 0.195,
    trackThresholdX: 385,
    errorRange: 19.5,
    predictBounces: true,
    maxPredictedBounces: 1,
    cornerAimOffset: 17,
    coordination: 0.62,
    speedMult: 1.05
  },
  roger: {
    label: 'ROGER',
    reactionInterval: 0.19,
    trackThresholdX: 365,
    errorRange: 21,
    predictBounces: true,
    maxPredictedBounces: 1,
    cornerAimOffset: 15,
    coordination: 0.9
  }
};

export const ROGY_SPEED_PROFILES = [
  { y: 24, dir: 1, minSpeed: 135, maxSpeed: 265 },
  { y: 445, dir: -1, minSpeed: 195, maxSpeed: 345 },
  { y: 225, dir: 1, minSpeed: 155, maxSpeed: 310 },
  { y: 340, dir: -1, minSpeed: 225, maxSpeed: 390 },
  { y: 115, dir: 1, minSpeed: 170, maxSpeed: 365 },
  { y: 290, dir: -1, minSpeed: 185, maxSpeed: 355 },
  { y: 175, dir: 1, minSpeed: 205, maxSpeed: 375 },
  { y: 395, dir: -1, minSpeed: 165, maxSpeed: 340 }
];
