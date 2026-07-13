import express from 'express';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { authRouter } from './modules/auth';
import { webhookRouter } from './modules/webhook';
import { orderRunsRouter } from './modules/order-runs';
import { accountsRouter } from './modules/accounts';
import { settingsRouter } from './modules/settings';
import { trackingRouter } from './modules/tracking';
import { invoicesRouter } from './modules/invoices';
import { cardsRouter } from './modules/cards';
import { giftCardsRouter } from './modules/gift-cards';
import { couponsRouter } from './modules/coupons';
import { membersRouter } from './modules/members';
import { otpSessionsRouter } from './modules/otp-sessions';
import { inventoryRouter } from './modules/inventory';
import { tenantsRouter } from './modules/tenants';
import { otpPlatformRouter } from './modules/otp-platform';
import { desktopRouter } from './modules/desktop';
import { errorHandler } from './shared/middleware/error-handler';
import { requireAuth } from './shared/middleware/auth';
import { isRedisAvailable } from './shared/redis-health';
import { env } from './config/env';

export function createApp() {
  const app = express();

  app.use(cors({
    origin: (origin, callback) => {
      const primary = env.SOCKET_CORS_ORIGIN;
      const allowed = new Set([
        primary,
        primary.replace('flightpath.com', 'flightpath.co.in'),
        'http://localhost:3000',
        'http://127.0.0.1:3000',
      ]);
      // Desktop WebView / file origins occasionally send null
      if (!origin || origin === 'null' || allowed.has(origin)) callback(null, true);
      else callback(null, primary);
    },
    credentials: true,
  }));
  app.use(express.json({ limit: '10mb' }));
  app.use(pinoHttp());

  app.get('/health', async (_req, res) => {
    const redis = await isRedisAvailable();
    res.json({ status: 'ok', redis, ts: new Date().toISOString() });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/webhook', webhookRouter);
  app.use('/api/otp-sessions', otpSessionsRouter);
  app.use('/api/otp-platform', otpPlatformRouter);
  app.use('/api/desktop', desktopRouter);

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

  return app;
}
