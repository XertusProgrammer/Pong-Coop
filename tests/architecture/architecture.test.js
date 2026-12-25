import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const sourcePath = (path) => fileURLToPath(new URL(path, import.meta.url));

async function readJavaScriptFiles(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = `${directory}/${entry.name}`;
    if (entry.isDirectory()) files.push(...await readJavaScriptFiles(fullPath));
    else if (entry.name.endsWith('.js')) files.push(fullPath);
  }
  return files;
}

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
  assert.doesNotMatch(aiController, /export\s*\{\s*predictBallYAtX\s*\}/);
  assert.match(gameEngine, /predictBallYAtX[\s\S]*from '\.\.\/shared\/game\/physics\.js'/);
  assert.doesNotMatch(gameEngine, /^\s{2}predictBallYAtX\s*\(/m);

  assert.match(main, /createLocalSimulation/);
  assert.match(main, /createGameDataPersistence/);
  assert.match(main, /from '\.\.\/\.\.\/shared\/game\/matchStats\.js'/);
  assert.doesNotMatch(main, /function updateBallAndCollisions\s*\(/);
  assert.doesNotMatch(main, /localStorage\./);

  assert.match(roomManager, /updatePlayerOnlineMatchStats/);
  assert.doesNotMatch(roomManager, /defaultBucket|bucket\.played\s*\+=/);
  assert.match(server, /registerDataRoutes/);
  assert.match(server, /SqliteAccountStore/);
  assert.doesNotMatch(server, /JsonDataStore/);
  assert.match(profileRules, /shared\/game\/matchStats\.js/);
  assert.doesNotMatch(profileRules, /export\s*\{\s*createEmptyStatsBucket\s*\}/);
});

test('build syntax-checks every JavaScript file under frontend/js', async () => {
  const [packageContents, frontendFiles] = await Promise.all([
    fs.readFile(sourcePath('../../package.json'), 'utf8'),
    readJavaScriptFiles(sourcePath('../../frontend/js'))
  ]);
  const buildScript = JSON.parse(packageContents).scripts.build;
  const checkedFrontendFiles = new Set(
    [...buildScript.matchAll(/node\s+--check\s+([^\s&]+)/g)]
      .map((match) => match[1].replace(/\\/g, '/'))
      .filter((file) => file.startsWith('frontend/js/'))
  );
  const frontendRoot = sourcePath('../../frontend/js');
  const missingFromBuild = frontendFiles
    .map((file) => `frontend/js/${file.slice(frontendRoot.length + 1).replace(/\\/g, '/')}`)
    .filter((file) => !checkedFrontendFiles.has(file));

  assert.deepEqual(
    missingFromBuild,
    [],
    `package.json build must syntax-check every frontend JavaScript file; missing: ${missingFromBuild.join(', ')}`
  );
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

  const [frontendSources, sharedSources] = await Promise.all([
    readJavaScriptFiles(sourcePath('../../frontend')),
    readJavaScriptFiles(sourcePath('../../shared'))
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

test('application network and game APIs are passed explicitly instead of stored globally', async () => {
  const [main, network] = await Promise.all([
    fs.readFile(sourcePath('../../frontend/js/main.js'), 'utf8'),
    fs.readFile(sourcePath('../../frontend/js/network.js'), 'utf8')
  ]);

  for (const source of [main, network]) {
    assert.doesNotMatch(source, /window\.Pong(?:GameApi|Network)\b/);
    assert.doesNotMatch(source, /globalThis\.Pong(?:GameApi|Network)\b/);
  }

  assert.match(main, /initializeNetwork\(gameApi\)/);
  assert.match(main, /networkApi\s*=\s*initializeNetwork\(gameApi\)/);
  assert.match(network, /return\s+networkApi\s*;/);
  assert.match(main, /createNetworkMatch\(/);
  assert.doesNotMatch(main, /^\s*\(function\s*\(\)\s*\{/m);

  assert.match(main, /if\s*\(window\.__PONG_ENABLE_TEST_HOOKS__\)\s*\{[\s\S]*window\.__testGameApi\s*=/);
  assert.match(network, /if\s*\(window\.__PONG_ENABLE_TEST_HOOKS__\)\s*\{[\s\S]*window\.__testNetworkApi\s*=/);
  assert.equal(main.match(/window\.__testGameApi\s*=/g)?.length, 1);
  assert.equal(network.match(/window\.__testNetworkApi\s*=/g)?.length, 1);
});
