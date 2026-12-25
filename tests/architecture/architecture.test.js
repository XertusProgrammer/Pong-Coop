import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const sourcePath = (path) => fileURLToPath(new URL(path, import.meta.url));

test('architecture keeps shared rules and side-effect boundaries in their owning modules', async () => {
  const [
    main,
    aiController,
    gameEngine,
    roomManager,
    server,
    profileRules
  ] = await Promise.all([
    fs.readFile(sourcePath('../../frontend/js/main.js'), 'utf8'),
    fs.readFile(sourcePath('../../frontend/js/game/aiController.js'), 'utf8'),
    fs.readFile(sourcePath('../../backend/GameEngine.js'), 'utf8'),
    fs.readFile(sourcePath('../../backend/RoomManager.js'), 'utf8'),
    fs.readFile(sourcePath('../../backend/server.js'), 'utf8'),
    fs.readFile(sourcePath('../../frontend/js/profiles/profileRules.js'), 'utf8')
  ]);

  assert.match(aiController, /from '\.\.\/\.\.\/\.\.\/shared\/game\/physics\.js'/);
  assert.doesNotMatch(aiController, /export function predictBallYAtX\s*\(/);
  assert.match(gameEngine, /predictBallYAtX[\s\S]*from '\.\.\/shared\/game\/physics\.js'/);
  assert.doesNotMatch(gameEngine, /^\s{2}predictBallYAtX\s*\(/m);

  assert.match(main, /createLocalSimulation/);
  assert.match(main, /createGameDataPersistence/);
  assert.doesNotMatch(main, /function updateBallAndCollisions\s*\(/);
  assert.doesNotMatch(main, /localStorage\./);

  assert.match(roomManager, /updateOnlineMatchStats/);
  assert.doesNotMatch(roomManager, /defaultBucket|bucket\.played\s*\+=/);
  assert.match(server, /registerDataRoutes/);
  assert.match(server, /JsonDataStore/);
  assert.doesNotMatch(server, /class JsonDataStore/);
  assert.match(profileRules, /shared\/game\/matchStats\.js/);
});
