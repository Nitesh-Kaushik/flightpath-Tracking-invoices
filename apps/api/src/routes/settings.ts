import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@flipkart/database';

export const settingsRouter = Router();

const CONCURRENCY_KEY = 'concurrent_orders';

settingsRouter.get('/concurrency', async (_req, res, next) => {
  try {
    const setting = await prisma.systemSetting.findUnique({ where: { key: CONCURRENCY_KEY } });
    res.json({ limit: (setting?.value as { limit?: number })?.limit ?? 2 });
  } catch (err) {
    next(err);
  }
});

settingsRouter.patch('/concurrency', async (req, res, next) => {
  try {
    const { limit } = z.object({ limit: z.number().int().min(1).max(10) }).parse(req.body);
    await prisma.systemSetting.upsert({
      where: { key: CONCURRENCY_KEY },
      create: { key: CONCURRENCY_KEY, value: { limit } },
      update: { value: { limit } },
    });
    res.json({ limit });
  } catch (err) {
    next(err);
  }
});

settingsRouter.get('/apk-status', async (_req, res, next) => {
  try {
    const sessions = await prisma.apkSession.findMany({
      orderBy: { lastHeartbeat: 'desc' },
      take: 5,
    });
    const connected = sessions.some(
      (s) => s.isConnected && s.lastHeartbeat && Date.now() - s.lastHeartbeat.getTime() < 60_000,
    );
    res.json({ connected, sessions });
  } catch (err) {
    next(err);
  }
});
