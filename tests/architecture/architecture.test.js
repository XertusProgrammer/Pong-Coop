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

  assert.match(roomManager, /updatePlayerOnlineMatchStats/);
  assert.doesNotMatch(roomManager, /defaultBucket|bucket\.played\s*\+=/);
  assert.match(server, /registerDataRoutes/);
  assert.match(server, /SqliteAccountStore/);
  assert.doesNotMatch(server, /JsonDataStore/);
  assert.match(profileRules, /shared\/game\/matchStats\.js/);
});

test('architecture keeps cross-layer imports acyclic at the directory boundary', async () => {
  const [backendFiles, frontendFiles, sharedFiles] = await Promise.all([
    fs.readdir(sourcePath('../../backend')),
    fs.readdir(sourcePath('../../frontend/js')),
    fs.readdir(sourcePath('../../shared'))
  ]);
  assert.ok(backendFiles.length > 0);
  assert.ok(frontendFiles.length > 0);
  assert.ok(sharedFiles.length > 0);

  async function readTree(directory) {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const fullPath = `${directory}/${entry.name}`;
      if (entry.isDirectory()) files.push(...await readTree(fullPath));
      else if (entry.name.endsWith('.js')) files.push(fullPath);
    }
    return files;
  }

  const [frontendSources, sharedSources] = await Promise.all([
    readTree(sourcePath('../../frontend')),
    readTree(sourcePath('../../shared'))
  ]);
  for (const file of frontendSources) {
    const source = await fs.readFile(file, 'utf8');
    assert.doesNotMatch(source, /from ['"][^'"]*backend\//, `${file} must not import backend modules`);
  }
  for (const file of sharedSources) {
    const source = await fs.readFile(file, 'utf8');
    assert.doesNotMatch(source, /from ['"][^'"]*(?:frontend|backend)\//, `${file} must remain side-effect free`);
  }
});
