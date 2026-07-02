/**
 * =============================================================================
 * FILE: supercoin-queue.ts
 * MODULE: API jobs
 *
 * WHAT: BullMQ queue for SuperCoins & Wallet balance refresh jobs.
 * CALLED BY: accounts.service.refreshAccountBalances()
 * PROCESSED BY: apps/api/src/jobs/worker.ts (supercoin-refresh worker)
 *
 * REQUIREMENTS: Redis running; API started with --worker flag locally.
 * =============================================================================
 */
import { Queue } from 'bullmq';
import { getRedisConnection } from '../../shared/redis';

export const supercoinQueue = new Queue('supercoin-refresh', { connection: getRedisConnection() });

/** Add one job per accountId — worker runs account-balance-scraper for each. */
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
