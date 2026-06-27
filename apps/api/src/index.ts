import 'dotenv/config';
import { createServer } from 'node:http';
import express from 'express';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { Server as SocketServer } from 'socket.io';
import { webhookRouter } from './routes/webhook';
import { orderRunsRouter } from './routes/order-runs';
import { accountsRouter } from './routes/accounts';
import { settingsRouter } from './routes/settings';
import { trackingRouter } from './routes/tracking';
import { invoicesRouter } from './routes/invoices';
import { authRouter } from './routes/auth';
import { cardsRouter } from './routes/cards';
import { giftCardsRouter } from './routes/gift-cards';
import { couponsRouter } from './routes/coupons';
import { membersRouter } from './routes/members';
import { otpSessionsRouter } from './routes/otp-sessions';
import { inventoryRouter } from './routes/inventory';
import { tenantsRouter } from './routes/tenants';
import { otpPlatformRouter } from './routes/otp-platform';
import { errorHandler } from './middleware/error-handler';
import { requireAuth } from './middleware/auth';
import { setSocketServer } from './socket';

const app = express();
const httpServer = createServer(app);

const io = new SocketServer(httpServer, {
  cors: {
    origin: [
      process.env.SOCKET_CORS_ORIGIN ?? 'http://localhost:3000',
      (process.env.SOCKET_CORS_ORIGIN ?? '').replace('flightpath.com', 'flightpath.co.in'),
    ].filter(Boolean),
  },
});
setSocketServer(io);

app.use(cors({
  origin: (origin, callback) => {
    const primary = process.env.SOCKET_CORS_ORIGIN ?? 'http://localhost:3000';
    const allowed = new Set([
      primary,
      primary.replace('flightpath.com', 'flightpath.co.in'),
      'http://localhost:3000',
    ]);
    if (!origin || allowed.has(origin)) callback(null, true);
    else callback(null, primary);
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(pinoHttp());

app.get('/health', (_req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

app.use('/api/auth', authRouter);
app.use('/api/webhook', webhookRouter);
app.use('/api/otp-sessions', otpSessionsRouter);
app.use('/api/otp-platform', otpPlatformRouter);

app.use('/api/order-runs', requireAuth, orderRunsRouter);
app.use('/api/accounts', accountsRouter);
app.use('/api/cards', cardsRouter);
app.use('/api/gift-cards', giftCardsRouter);
app.use('/api/coupons', couponsRouter);
app.use('/api/members', membersRouter);
app.use('/api/settings', requireAuth, settingsRouter);
app.use('/api/tracking', requireAuth, trackingRouter);
app.use('/api/invoices', requireAuth, invoicesRouter);
app.use('/api/inventory', inventoryRouter);
app.use('/api/tenants', tenantsRouter);

app.use(errorHandler);

const PORT = Number(process.env.PORT ?? 4000);

if (process.argv.includes('--worker')) {
  import('./worker').then(({ startWorker }) => startWorker());
}

httpServer.listen(PORT, () => {
  console.log(`API server listening on :${PORT}`);
});
