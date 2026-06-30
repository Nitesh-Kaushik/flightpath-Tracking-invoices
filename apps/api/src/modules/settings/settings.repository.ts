import { prisma } from '@flipkart/database';
import { CONCURRENCY_KEY } from './settings.validators';

export async function getConcurrencySetting() {
  return prisma.systemSetting.findUnique({ where: { key: CONCURRENCY_KEY } });
}

export async function upsertConcurrencySetting(limit: number) {
  return prisma.systemSetting.upsert({
    where: { key: CONCURRENCY_KEY },
    create: { key: CONCURRENCY_KEY, value: { limit } },
    update: { value: { limit } },
  });
}

export async function findRecentApkSessions() {
  return prisma.apkSession.findMany({
    orderBy: { lastHeartbeat: 'desc' },
    take: 5,
  });
}
