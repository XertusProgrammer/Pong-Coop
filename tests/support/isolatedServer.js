import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const serverFile = path.join(projectDir, 'backend', 'server.js');

function waitForServerPort(child) {
  let stdout = '';
  let stderr = '';

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`Servidor no inició a tiempo. stdout: ${stdout}\nstderr: ${stderr}`));
    }, 10000);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      const match = stdout.match(/URL del servidor: http:\/\/0\.0\.0\.0:(\d+)/);
      if (match) {
        clearTimeout(timeout);
        resolve(Number(match[1]));
      }
    });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once('close', (code) => {
      clearTimeout(timeout);
      reject(new Error(`Servidor finalizó antes de iniciar (código ${code}). stderr: ${stderr}`));
    });
  });
}

export async function startIsolatedServer(initialData) {
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pong-test-'));
  const dataFile = path.join(temporaryDir, 'pong_datos.json');
  if (initialData !== undefined) {
    await fs.writeFile(dataFile, `${JSON.stringify(initialData, null, 2)}\n`, 'utf8');
  }

  const child = spawn(process.execPath, [serverFile], {
    cwd: projectDir,
    env: { ...process.env, PORT: '0', PONG_DATA_FILE: dataFile },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const childClosed = new Promise((resolve) => child.once('close', resolve));
  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await childClosed;
    await fs.rm(temporaryDir, { recursive: true, force: true });
  };

  try {
    const port = await waitForServerPort(child);
    return { baseUrl: `http://127.0.0.1:${port}`, dataFile, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
