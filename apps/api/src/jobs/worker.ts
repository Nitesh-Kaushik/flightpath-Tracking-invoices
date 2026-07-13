import { Queue, Worker, Job } from 'bullmq';
import { prisma } from '@flipkart/database';
import { runAutomation, AutomationAction, type TrackingSyncPeriod } from '@flipkart/automation';
import { getRedisConnection } from '../shared/redis';
import { isRedisAvailable } from '../shared/redis-health';
import { handleOrderRunJobFailed, processOrderRunJob } from './order-run-processor';
import {
  handleTrackingSyncJobFailed,
  processTrackingSyncJob,
} from './tracking-sync-processor';

const connection = getRedisConnection();
const CONCURRENCY_KEY = 'concurrent_orders';

export const orderQueue = new Queue('order-runs', { connection });

async function getConcurrencyLimit(): Promise<number> {
  try {
    const setting = await prisma.systemSetting.findUnique({ where: { key: CONCURRENCY_KEY } });
    return (setting?.value as { limit?: number })?.limit ?? 2;
  } catch {
    return 2;
  }
}

export async function startWorker(): Promise<void> {
  const redisOk = await isRedisAvailable();
  if (!redisOk) {
    console.warn(
      '[worker] Redis unavailable — queue workers not started. Order runs and tracking sync run inline when you click Run.',
    );
    return;
  }

  const concurrency = await getConcurrencyLimit();

  const worker = new Worker(
    'order-runs',
    async (job: Job<{ runId: string }>) => {
      try {
        return await processOrderRunJob(job.data.runId);
      } catch (error) {
        await handleOrderRunJobFailed(
          job.data.runId,
          error instanceof Error ? error : new Error(String(error)),
        );
        throw error;
      }
    },
    { connection, concurrency },
  );

  worker.on('failed', async (job: Job<{ runId: string }> | undefined, err: Error) => {
    if (!job) return;
    await handleOrderRunJobFailed(job.data.runId, err);
  });

  console.log(`Order worker started with concurrency=${concurrency}`);

  /**
   * SuperCoins & Wallet balance worker (Ritik PR #31).
   *
   * Triggered by POST /api/accounts/refresh-balances → supercoin-queue.ts
   * Requires: Redis + API started with --worker flag
   *
   * Current design: runAutomation(LOGIN) re-logs in via webmail OTP, then scrapes
   * SuperCoin + Wallet from the open page. Requires prior storageState as a gate
   * ("must have logged in at least once" from Accounts tab).
   */
  const supercoinWorker = new Worker(
    'supercoin-refresh',
    async (job: Job<{ accountId: string }>) => {
      const account = await prisma.account.findUnique({ where: { id: job.data.accountId } });
      if (!account) throw new Error(`Account ${job.data.accountId} not found`);
      if (!account.storageState) throw new Error(`Account ${account.email} has no saved session — log in first`);

      // Re-login + scrape (not storageState-only scrape)
      const result = await runAutomation({
        accounts: [account],
        action: AutomationAction.LOGIN,
      });

      const accResult = result.accounts[0];
      return {
        accountId: account.id,
        superCoinBalance: accResult.balance?.superCoinBalance ?? 0,
        walletBalance: accResult.balance?.walletBalance ?? 0,
      };
    },
    { connection, concurrency: 1 },
  );

  supercoinWorker.on('failed', (job, err) => {
    console.error(`SuperCoin job ${job?.id} failed:`, err.message);
  });

  console.log('SuperCoin refresh worker started');

  /**
   * Tracking sync worker — Tracking tab "Run" button.
   *
   * Triggered by POST /api/tracking/sync → tracking-queue.ts
   * Logs into the account (email + OTP, manual entry like checkout bot) then
   * walks My Orders → See All Updates, saving TrackingEntry rows as it goes.
   */
  const trackingWorker = new Worker(
    'tracking-sync',
    async (job: Job<{ runId: string; accountId: string; period: TrackingSyncPeriod }>) => {
      try {
        return await processTrackingSyncJob(job.data.runId, job.data.accountId, job.data.period);
      } catch (error) {
        await handleTrackingSyncJobFailed(
          job.data.runId,
          error instanceof Error ? error : new Error(String(error)),
        );
        throw error;
      }
    },
    { connection, concurrency: 2 },
  );

  trackingWorker.on('failed', async (job: Job<{ runId: string }> | undefined, err: Error) => {
    if (!job) return;
    await handleTrackingSyncJobFailed(job.data.runId, err);
  });

  console.log('Tracking sync worker started');
}

if (require.main === module) {
  startWorker().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
