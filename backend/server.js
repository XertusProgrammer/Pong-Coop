import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server as SocketServer } from 'socket.io';
import RoomManager from './RoomManager.js';
import { registerDataRoutes } from './dataRoutes.js';
import { registerAuthRoutes } from './authRoutes.js';
import SqliteAccountStore from './SqliteAccountStore.js';
import { getLanAddress } from './serverConfig.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(currentDir, '..');
const frontendDir = path.join(projectDir, 'frontend');
const sharedDir = path.join(projectDir, 'shared');
const accountsFile = process.env.PONG_ACCOUNTS_DB || path.join(projectDir, 'data', 'pong_accounts.sqlite');
const port = process.env.PORT === undefined ? 3000 : Number(process.env.PORT);
const accountStore = new SqliteAccountStore(accountsFile);
const app = express();
const httpServer = createServer(app);
const io = new SocketServer(httpServer);
const roomManager = new RoomManager(io, accountStore);

app.disable('x-powered-by');
app.use(express.json({ limit: '5mb', strict: true }));
registerAuthRoutes(app, accountStore);
registerDataRoutes(app, accountStore);
app.use('/shared', express.static(sharedDir, {
  etag: false,
  lastModified: false,
  setHeaders(response) {
    response.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  }
}));
app.use(express.static(frontendDir, {
  etag: false,
  lastModified: false,
  setHeaders(response) {
    response.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  }
}));
app.use((error, request, response, next) => {
  if (response.headersSent) return next(error);
  const status = error instanceof SyntaxError && 'body' in error ? 400 : (error.status || 500);
  console.error('Error HTTP:', error);
  response.status(status).json({
    ok: false,
    error: status === 400 ? 'JSON no válido.' : status === 413 ? 'La solicitud es demasiado grande.' : 'Error interno del servidor.'
  });
});

io.on('connection', (socket) => roomManager.attach(socket));

httpServer.listen(port, '0.0.0.0', () => {
  const lanAddress = getLanAddress();
  const address = httpServer.address();
  const listeningPort = typeof address === 'object' && address ? address.port : port;
  console.log('==========================================================');
  console.log('  PONG ARCADE NEON - MULTIJUGADOR EN RED LOCAL');
  console.log(`  URL local: http://${lanAddress}:${listeningPort}`);
  console.log(`  URL del servidor: http://0.0.0.0:${listeningPort}`);
  console.log('  Abre la URL local desde ambos dispositivos conectados a la misma red local.');
  console.log('==========================================================');
});

export { app, httpServer, io, roomManager, accountStore };
