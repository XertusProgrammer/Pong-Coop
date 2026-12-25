import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SESSION_DAYS = 30;

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

const ACCOUNT_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateAccountId(random = crypto.randomBytes) {
  const bytes = random(8);
  const chars = [...bytes].map((byte) => ACCOUNT_ID_ALPHABET[byte % ACCOUNT_ID_ALPHABET.length]);
  return `PONG-${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`;
}

export default class SqliteAccountStore {
  constructor(filePath) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        account_id TEXT NOT NULL UNIQUE,
        username TEXT NOT NULL,
        username_normalized TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS player_data (
        user_id INTEGER PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);
    const userColumns = new Set(this.db.prepare('PRAGMA table_info(users)').all().map((column) => column.name));
    if (!userColumns.has('username')) {
      this.db.exec('ALTER TABLE users ADD COLUMN username TEXT');
    }
    if (!userColumns.has('username_normalized')) {
      this.db.exec('ALTER TABLE users ADD COLUMN username_normalized TEXT');
    }
    const rows = this.db.prepare('SELECT id, account_id, username, username_normalized FROM users').all();
    for (const row of rows) {
      if (!row.username || !row.username_normalized) {
        const fallback = String(row.username || row.account_id).trim();
        this.db.prepare('UPDATE users SET username = ?, username_normalized = ? WHERE id = ?')
          .run(fallback, fallback.normalize('NFKC').toLowerCase(), row.id);
      }
    }
    this.db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_username_normalized ON users(username_normalized)');
  }

  normalizeAccountId(accountId) {
    return String(accountId || '').trim().toUpperCase().replace(/\s+/g, '');
  }

  normalizeUsername(username) {
    return String(username || '').trim().normalize('NFKC').toLowerCase();
  }

  hashPassword(password, salt = crypto.randomBytes(16).toString('base64url')) {
    const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    return `${derived.toString('base64url')}`;
  }

  register(username, password) {
    const cleanUsername = String(username || '').trim();
    const normalized = this.normalizeUsername(cleanUsername);
    if (!/^[a-z0-9_-]{3,24}$/i.test(normalized)) {
      const error = new Error('El usuario debe tener entre 3 y 24 caracteres (letras, números, _ o -).');
      error.code = 'VALIDATION';
      throw error;
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      const error = new Error('La contraseña debe tener entre 8 y 128 caracteres.');
      error.code = 'VALIDATION';
      throw error;
    }
    if (this.db.prepare('SELECT 1 FROM users WHERE username_normalized = ?').get(normalized)) {
      const error = new Error('Ese nombre de usuario ya está registrado.');
      error.code = 'USERNAME_EXISTS';
      throw error;
    }
    let accountId;
    do {
      accountId = generateAccountId();
    } while (this.db.prepare('SELECT 1 FROM users WHERE account_id = ?').get(accountId));
    const salt = crypto.randomBytes(16).toString('base64url');
    const hash = this.hashPassword(password, salt);
    const result = this.db.prepare(
      'INSERT INTO users (account_id, username, username_normalized, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(accountId, cleanUsername, normalized, hash, salt, Date.now());
    return { id: Number(result.lastInsertRowid), accountId, username: cleanUsername };
  }

  authenticate(username, password) {
    const normalized = this.normalizeUsername(username);
    const user = this.db.prepare(
      'SELECT id, account_id, username, password_hash, password_salt FROM users WHERE username_normalized = ?'
    ).get(normalized);
    if (!user) return null;
    const actual = this.hashPassword(password, user.password_salt);
    const expected = Buffer.from(user.password_hash, 'base64url');
    const actualBuffer = Buffer.from(actual, 'base64url');
    if (expected.length !== actualBuffer.length || !crypto.timingSafeEqual(expected, actualBuffer)) return null;
    return { id: Number(user.id), accountId: user.account_id, username: user.username };
  }

  createSession(userId) {
    const token = randomToken();
    const expiresAt = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
    this.db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expiresAt);
    return { token, expiresAt };
  }

  getUserBySession(token) {
    if (!token) return null;
    const now = Date.now();
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
    const row = this.db.prepare(`
      SELECT users.id, users.account_id, users.username
      FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE sessions.token = ? AND sessions.expires_at > ?
    `).get(token, now);
    return row ? { id: Number(row.id), accountId: row.account_id, username: row.username } : null;
  }

  deleteSession(token) {
    if (token) this.db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }

  readPlayerData(userId) {
    const row = this.db.prepare('SELECT data FROM player_data WHERE user_id = ?').get(userId);
    if (!row) return null;
    try {
      return JSON.parse(row.data);
    } catch {
      return null;
    }
  }

  writePlayerData(userId, data) {
    this.db.prepare(`
      INSERT INTO player_data (user_id, data, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
    `).run(userId, JSON.stringify(data), Date.now());
  }

  close() {
    this.db.close();
  }
}
