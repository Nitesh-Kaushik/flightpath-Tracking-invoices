import 'dotenv/config';
import { createServer } from 'node:http';
import { Server as SocketServer } from 'socket.io';
import { createApp } from './app';
import { setSocketServer } from './socket';
import { env } from './config/env';

const app = createApp();
const httpServer = createServer(app);

const io = new SocketServer(httpServer, {
  cors: {
    origin: [
      env.SOCKET_CORS_ORIGIN,
      env.SOCKET_CORS_ORIGIN.replace('flightpath.com', 'flightpath.co.in'),
    ].filter(Boolean),
  },
});
setSocketServer(io);

if (process.argv.includes('--worker')) {
  import('./jobs/worker').then(({ startWorker }) => startWorker());
}

httpServer.listen(env.PORT, () => {
  console.log(`API server listening on :${env.PORT}`);
});
