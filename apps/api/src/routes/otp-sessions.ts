import { Router } from 'express';
import { prisma, OtpSessionStatus } from '@flipkart/database';
import { requireAuth } from '../middleware/auth';

export const otpSessionsRouter = Router();

/**
 * GET /api/otp-sessions/pending
 * Polled by Android APK to discover active OTP session IDs.
 * Requires device auth via X-Webhook-Secret OR user JWT.
 */
otpSessionsRouter.get('/pending', async (req, res, next) => {
  try {
    const secret = req.headers['x-webhook-secret'];
    const hasJwt = req.headers.authorization?.startsWith('Bearer ');

    if (secret !== process.env.OTP_WEBHOOK_SECRET && !hasJwt) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const sessions = await prisma.otpSession.findMany({
      where: {
        status: OtpSessionStatus.Pending,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        accountEmail: true,
        orderRunId: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    res.json({ sessions });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/otp-sessions/:id/subscribe
 * APK subscribes to a specific session (stores in device prefs via response).
 */
otpSessionsRouter.post('/:id/subscribe', async (req, res, next) => {
  try {
    const secret = req.headers['x-webhook-secret'];
    if (secret !== process.env.OTP_WEBHOOK_SECRET) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const session = await prisma.otpSession.findUnique({ where: { id: req.params.id } });
    if (!session || session.status !== OtpSessionStatus.Pending) {
      return res.status(404).json({ error: 'Session not available' });
    }

    res.json({ sessionId: session.id, accountEmail: session.accountEmail });
  } catch (err) {
    next(err);
  }
});

// Authenticated: list sessions for dashboard
otpSessionsRouter.get('/', requireAuth, async (_req, res, next) => {
  try {
    const sessions = await prisma.otpSession.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    res.json(sessions);
  } catch (err) {
    next(err);
  }
});
