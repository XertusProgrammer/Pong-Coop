import { randomBytes } from 'node:crypto';
import GameEngine from './GameEngine.js';
import { updatePlayerOnlineMatchStats } from './matchResults.js';
import { normalizeDataForRuntime, normalizeDataForStorage } from '../shared/dataSchema.js';
import { parseCookies } from './authRoutes.js';
import { BALL_BASE_SPEED } from '../shared/game/constants.js';
import { clampPaddleY, getRallyBallSpeed } from '../shared/game/physics.js';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DIFFICULTIES = new Set(['easy', 'normal', 'hard']);
const DEBUG_ACTIONS = new Set([
  'enabled', 'paddle-grow', 'paddle-shrink', 'paddle-reset', 'rally-boost', 'rally-reset'
]);
const DEFAULT_ROOM_VISUALS = Object.freeze({
  arenaTheme: 'neon',
  arenaBorderColor: '#00f3ff',
  ballStyle: 'simple'
});

function normalizeCustomMatch(value) {
  if (!value || typeof value !== 'object' || typeof value.spectator !== 'boolean') return null;
  const allowedTypes = new Set(['p1', 'p2', 'ai', 'lurk', 'roger']);
  const normalizeTeam = (team) => {
    if (!Array.isArray(team) || team.length < 1 || team.length > 3) return null;
    const slots = [];
    for (const slot of team) {
      if (!slot || !allowedTypes.has(slot.type)) return null;
      slots.push({ type: slot.type, diff: DIFFICULTIES.has(slot.diff) ? slot.diff : 'easy' });
    }
    return slots;
  };
  const leftTeam = normalizeTeam(value.leftTeam);
  const rightTeam = normalizeTeam(value.rightTeam);
  if (!leftTeam || !rightTeam) return null;
  const allSlots = [...leftTeam, ...rightTeam];
  if (allSlots.filter((slot) => slot.type === 'p1').length > 1 ||
      allSlots.filter((slot) => slot.type === 'p2').length > 1) return null;
  if (value.spectator) {
    allSlots.forEach((slot) => {
      if (slot.type === 'p1' || slot.type === 'p2') slot.type = 'ai';
    });
  } else if (!allSlots.some((slot) => slot.type === 'p1') || !allSlots.some((slot) => slot.type === 'p2')) {
    return null;
  }
  return { spectator: value.spectator, leftTeam, rightTeam };
}

function normalizeProfileName(value) {
  return typeof value === 'string' ? value.trim().toUpperCase().slice(0, 12) : '';
}

function normalizeRoomVisuals(visuals) {
  const borderColor = typeof visuals?.arenaBorderColor === 'string' && /^#[\da-f]{6}$/i.test(visuals.arenaBorderColor)
    ? visuals.arenaBorderColor.toLowerCase()
    : DEFAULT_ROOM_VISUALS.arenaBorderColor;
  return { ...DEFAULT_ROOM_VISUALS, arenaBorderColor: borderColor };
}

export default class RoomManager {
  constructor(io, accountStore) {
    this.io = io;
    this.accountStore = accountStore;
    this.dataStore = typeof accountStore?.getUserBySession === 'function' ? null : accountStore;
    this.rooms = new Map();
    this.playerRooms = new Map();
    this.pendingSockets = new Set();
  }

  attach(socket) {
    socket.on('create-room', (payload) => {
      this.createRoom(socket, payload).catch((error) => this.handleSocketError(socket, error));
    });
    socket.on('join-room', (payload) => {
      this.joinRoom(socket, payload).catch((error) => this.handleSocketError(socket, error));
    });
    socket.on('player-ready', (payload) => this.setReady(socket, payload));
    socket.on('player-input', (payload) => this.receiveInput(socket, payload));
    socket.on('debug-action', (payload) => this.receiveDebugAction(socket, payload));
    socket.on('leave-room', () => this.leaveRoom(socket, 'El otro dispositivo salió de la sala.'));
    socket.on('disconnect', () => this.leaveRoom(socket, 'Se perdió la conexión del otro dispositivo.'));
  }

  fail(socket, message) {
    socket.emit('room-error', { message });
  }

  handleSocketError(socket, error) {
    console.error('Error al procesar una solicitud de sala multijugador.', error);
    this.fail(socket, 'No se pudo completar la solicitud. Comprueba los datos e inténtalo de nuevo.');
  }

  createCode() {
    let code;
    do {
      const bytes = randomBytes(6);
      code = [...bytes].map((byte) => ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length]).join('');
    } while (this.rooms.has(code));
    return code;
  }

  authenticatedUser(socket) {
    if (this.dataStore) return { id: 'legacy' };
    const cookieHeader = socket.handshake?.headers?.cookie;
    const token = parseCookies(cookieHeader).pong_session;
    return this.accountStore.getUserBySession(token);
  }

  async resolveProfile(socket, name) {
    const user = this.authenticatedUser(socket);
    if (!user) return null;
    const profileName = normalizeProfileName(name);
    if (!profileName) return null;
    const stored = this.dataStore
      ? await this.dataStore.read()
      : this.accountStore.readPlayerData(user.id);
    const data = normalizeDataForRuntime(stored || {});
    const record = data.statsDB?.[profileName];
    if (!record) return null;
    return { userId: user.id, profile: {
      name: record.name || profileName,
      color: typeof record.color === 'string' ? record.color : '#00f3ff',
      lurkSkin: Boolean(record.lurkSkin && record.lurkUnlocked),
      rogerSkin: Boolean(record.rogerSkin && record.rogerUnlocked)
    } };
  }

  async createRoom(socket, payload = {}) {
    if (this.playerRooms.has(socket.id) || this.pendingSockets.has(socket.id)) return this.fail(socket, 'Ya estás en una sala.');
    if (!payload || typeof payload !== 'object' || !['1v1', 'coop', 'custom'].includes(payload.mode)) return this.fail(socket, 'Selecciona un modo multijugador válido.');
    if (!this.authenticatedUser(socket)) return this.fail(socket, 'Inicia sesión para crear una sala.');
    const customMatch = payload.mode === 'custom' ? normalizeCustomMatch(payload.customMatch) : null;
    if (payload.mode === 'custom' && !customMatch) {
      return this.fail(socket, 'Configura los dos jugadores en el modo personalizado o activa el modo espectador.');
    }
    this.pendingSockets.add(socket.id);
    try {
    const difficulty = DIFFICULTIES.has(payload.difficulty) ? payload.difficulty : 'easy';
    const resolved = await this.resolveProfile(socket, payload.profileName);
    if (!resolved) return this.fail(socket, 'Selecciona un perfil guardado válido.');
    const { userId, profile } = resolved;

    const code = this.createCode();
    const room = {
      code,
      mode: payload.mode,
      difficulty,
      customMatch,
      visuals: normalizeRoomVisuals(payload.visuals),
      players: [{ socketId: socket.id, userId, profile, ready: false }],
      engine: null,
      timer: null,
      started: false,
      debugUsed: false,
      closed: false
    };
    this.rooms.set(code, room);
    this.playerRooms.set(socket.id, { room, index: 0 });
    socket.join(code);
    socket.emit('room-created', {
      code, mode: room.mode, difficulty, slot: 0, players: this.publicPlayers(room)
    });
    } finally {
      this.pendingSockets.delete(socket.id);
    }
  }

  async joinRoom(socket, payload = {}) {
    if (this.playerRooms.has(socket.id) || this.pendingSockets.has(socket.id)) return this.fail(socket, 'Ya estás en una sala.');
    const code = typeof payload?.code === 'string' ? payload.code.trim().toUpperCase() : '';
    const room = this.rooms.get(code);
    if (!room || room.started || room.players.length >= 2) return this.fail(socket, 'La sala no existe o ya está completa.');
    if (!this.authenticatedUser(socket)) return this.fail(socket, 'Inicia sesión para unirte a una sala.');
    this.pendingSockets.add(socket.id);
    try {
      const resolved = await this.resolveProfile(socket, payload?.profileName);
      if (!resolved) return this.fail(socket, 'Selecciona un perfil guardado válido.');
      const { userId, profile } = resolved;
      if (room.started || room.players.length >= 2 || this.rooms.get(code) !== room) {
        return this.fail(socket, 'La sala no existe o ya está completa.');
      }

      const index = room.players.length;
      room.players.push({ socketId: socket.id, userId, profile, ready: false });
      this.playerRooms.set(socket.id, { room, index });
      socket.join(code);
      socket.emit('room-joined', {
        code, mode: room.mode, difficulty: room.difficulty, slot: index, players: this.publicPlayers(room)
      });
      this.broadcastRoom(room);
    } finally {
      this.pendingSockets.delete(socket.id);
    }
  }

  publicPlayers(room) {
    return room.players.map((player, index) => ({
      slot: index,
      name: player.profile.name,
      color: player.profile.color,
      ready: player.ready
    }));
  }

  broadcastRoom(room) {
    this.io.to(room.code).emit('room-state', {
      code: room.code,
      mode: room.mode,
      difficulty: room.difficulty,
      players: this.publicPlayers(room),
      canStart: room.players.length === 2 && room.players.every((player) => player.ready)
    });
  }

  setReady(socket, payload = {}) {
    const entry = this.playerRooms.get(socket.id);
    if (!entry || entry.room.started) return;
    entry.room.players[entry.index].ready = Boolean(payload?.ready);
    this.broadcastRoom(entry.room);
    if (entry.room.players.length === 2 && entry.room.players.every((player) => player.ready)) {
      this.startRoom(entry.room);
    }
  }

  startRoom(room) {
    room.started = true;
    room.engine = new GameEngine({
      mode: room.mode,
      difficulty: room.difficulty,
      customMatch: room.customMatch,
      players: room.players.map((player) => player.profile),
      onFinish: (result) => this.finishRoom(room, result)
    });
    this.io.to(room.code).emit('game-start', {
      code: room.code,
      mode: room.mode,
      difficulty: room.difficulty,
      customMatch: room.customMatch,
      visuals: room.visuals,
      players: this.publicPlayers(room)
    });
    room.timer = setInterval(() => {
      if (!room.engine || room.closed) return;
      const snapshot = room.engine.tick(1 / 60);
      this.io.to(room.code).emit('game-state', snapshot);
    }, 1000 / 60);
  }

  receiveInput(socket, payload = {}) {
    const entry = this.playerRooms.get(socket.id);
    if (!entry || !entry.room.started || !entry.room.engine || entry.room.engine.ended) return;
    if (!payload || typeof payload !== 'object') return;
    const up = payload.up === true;
    const down = payload.down === true;
    const y = Number.isFinite(payload.y) ? payload.y : null;
    entry.room.engine.setInput(entry.index, {
      direction: up === down ? 0 : (up ? -1 : 1),
      y
    });
  }

  receiveDebugAction(socket, payload = {}) {
    const entry = this.playerRooms.get(socket.id);
    if (!entry || entry.index !== 0 || !entry.room.started || !entry.room.engine ||
        entry.room.engine.ended || !payload || typeof payload !== 'object' ||
        !DEBUG_ACTIONS.has(payload.action)) return;

    const { room } = entry;
    room.debugUsed = true;
    if (payload.action === 'enabled') return;

    const engine = room.engine;
    if (payload.action.startsWith('paddle-')) {
      const paddle = room.mode === 'custom'
        ? engine.paddles.find((candidate) => candidate.networkPlayerIndex === 0)
        : engine.paddles[0];
      if (!paddle) return;
      if (payload.action === 'paddle-grow') paddle.height += 15;
      if (payload.action === 'paddle-shrink') paddle.height = Math.max(1, paddle.height - 15);
      if (payload.action === 'paddle-reset') paddle.height = paddle.baseHeight;
      paddle.y = clampPaddleY(paddle.y, paddle.height);
      return;
    }

    const speedFactor = room.mode === 'custom' || room.mode === '1v1'
      ? (room.mode === 'custom' ? 122 : 108)
      : ({ easy: 84, normal: 108, hard: 122 })[room.difficulty];
    engine.rallyHits = payload.action === 'rally-boost' ? engine.rallyHits + 5 : 0;
    engine.ball.speed = payload.action === 'rally-boost'
      ? getRallyBallSpeed(engine.rallyHits, speedFactor)
      : BALL_BASE_SPEED;
    const angle = Math.atan2(engine.ball.vy, engine.ball.vx);
    engine.ball.vx = Math.cos(angle) * engine.ball.speed;
    engine.ball.vy = Math.sin(angle) * engine.ball.speed;
  }

  async finishRoom(room, result) {
    if (room.closed || room.finishing) return;
    room.finishing = true;
    if (room.timer) clearInterval(room.timer);
    room.timer = null;
    try {
      if (room.debugUsed) {
        this.io.to(room.code).emit('game-over', { ...result, debug: true });
        room.closed = true;
        return;
      }
      if (this.dataStore) {
        const updatedData = await this.dataStore.update((data) => {
          const runtime = normalizeDataForRuntime(data);
          for (let index = 0; index < room.players.length; index++) {
            updatePlayerOnlineMatchStats(runtime, room, result, index);
          }
          return normalizeDataForStorage(runtime);
        });
        this.io.to(room.code).emit('game-over', { ...result, data: normalizeDataForRuntime(updatedData) });
        room.closed = true;
        return;
      }
      for (let index = 0; index < room.players.length; index++) {
        const player = room.players[index];
        const stored = this.accountStore.readPlayerData(player.userId);
        const runtime = normalizeDataForRuntime(stored || {});
        updatePlayerOnlineMatchStats(runtime, room, result, index);
        this.accountStore.writePlayerData(player.userId, normalizeDataForStorage(runtime));
        this.io.to(player.socketId).emit('game-over', { ...result, data: runtime });
      }
      room.closed = true;
    } catch (error) {
      console.error(`No se pudieron guardar las estadísticas de la sala ${room.code}.`, error);
      this.io.to(room.code).emit('room-error', { message: 'La partida terminó, pero no se pudieron guardar las estadísticas.' });
      this.io.to(room.code).emit('game-over', result);
    } finally {
      room.finishing = false;
    }
  }

  leaveRoom(socket, reason) {
    const entry = this.playerRooms.get(socket.id);
    if (!entry) return;
    const room = entry.room;
    this.playerRooms.delete(socket.id);
    if (room.timer) clearInterval(room.timer);
    room.timer = null;
    room.closed = true;
    this.io.to(room.code).emit('room-closed', { message: reason });
    this.rooms.delete(room.code);
    room.players.forEach((player) => this.playerRooms.delete(player.socketId));
  }
}
