import { Queue } from 'bullmq';
import { getRedisConnection } from '../../shared/redis';

export const supercoinQueue = new Queue('supercoin-refresh', { connection: getRedisConnection() });

export async function enqueueSupercoinRefresh(accountIds: string[], ownerId?: string) {
  const jobs = accountIds.map((accountId) =>
    supercoinQueue.add(
      'refresh-account',
      { accountId, ownerId },
      { jobId: `supercoin-${accountId}-${Date.now()}`, removeOnComplete: 100, removeOnFail: 50 },
    ),
  );
  return Promise.all(jobs);
}
