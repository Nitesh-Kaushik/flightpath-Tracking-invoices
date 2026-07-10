import { Queue, Worker, Job } from 'bullmq';
import { prisma, OrderRunStatus, TrackingSyncStatus as DbTrackingSyncStatus } from '@flipkart/database';
import {
  FlipkartCheckoutBot,
  FlipkartSuperCoinScraper,
  FlipkartTrackingSyncBot,
  TrackingSyncCancelledError,
  type TrackingSyncPeriod,
} from '@flipkart/automation';
import { broadcastOrderStatus, broadcastNotification, broadcastTrackingSync } from '../socket';
import { getRedisConnection } from '../shared/redis';
import * as trackingSyncControl from './tracking-sync-control';

const connection = getRedisConnection();
const CONCURRENCY_KEY = 'concurrent_orders';

export const orderQueue = new Queue('order-runs', { connection });

async function getConcurrencyLimit(): Promise<number> {
  const setting = await prisma.systemSetting.findUnique({ where: { key: CONCURRENCY_KEY } });
  return (setting?.value as { limit?: number })?.limit ?? 2;
}

export async function startWorker(): Promise<void> {
  const concurrency = await getConcurrencyLimit();

  const worker = new Worker(
    'order-runs',
    async (job: Job<{ runId: string }>) => {
      const { runId } = job.data;

      const run = await prisma.orderRun.findUnique({
        where: { id: runId },
        include: {
          card: true,
          giftCard: true,
          accounts: { include: { account: true }, orderBy: { sortOrder: 'asc' } },
        },
      });

      if (!run) throw new Error(`OrderRun ${runId} not found`);

      const linkedAccounts = run.accounts.map((a) => a.account);
      if (linkedAccounts.length === 0) throw new Error('No account linked to run');

      const bot = new FlipkartCheckoutBot({
        onStatusChange: async (status, meta) => {
          await prisma.orderRun.update({ where: { id: runId }, data: { status } });
          broadcastOrderStatus(runId, status, meta);
        },
        onNotification: async (type, title, message) => {
          await prisma.notification.create({ data: { type, title, message, metadata: { runId } } });
          broadcastNotification({ type, title, message, metadata: { runId } });
        },
      });

      for (let i = 0; i < run.repeatCount; i++) {
        await prisma.orderRun.update({
          where: { id: runId },
          data: { currentIteration: i + 1, status: OrderRunStatus.Queued },
        });

        const accountLink = linkedAccounts[i % linkedAccounts.length];
        const freshAccount = await prisma.account.findUnique({ where: { id: accountLink.id } });
        if (!freshAccount) throw new Error(`Account ${accountLink.id} not found`);

        const coupon = await prisma.coupon.findFirst({
          where: { accountId: freshAccount.id, isActive: true },
        });

        const freshRun = await prisma.orderRun.findUnique({
          where: { id: runId },
          include: {
            card: true,
            giftCard: true,
            accounts: { include: { account: true }, orderBy: { sortOrder: 'asc' } },
          },
        });
        if (!freshRun) throw new Error(`OrderRun ${runId} not found on refresh`);

        console.log(
          `[order-worker] Starting run ${runId} iteration ${i + 1}/${run.repeatCount} account=${freshAccount.email}`,
        );

        try {
          // Processing Orders: login → /account/addresses → Add New Address → fill → save → stop.
          await bot.launch(freshAccount.proxyUrl);
          await bot.login({
            run: freshRun,
            account: freshAccount,
            coupon,
          });
          await bot.addAddressFromCheckoutData({
            run: freshRun,
            account: freshAccount,
            coupon,
          });

          await prisma.orderRun.update({
            where: { id: runId },
            data: { status: OrderRunStatus.Success, flipkartOrderId: null },
          });
          broadcastOrderStatus(runId, OrderRunStatus.Success, {
            step: 'address_saved_after_login',
            url: 'https://www.flipkart.com/account/addresses',
          });
          // Brief pause so the saved address is visible before Chrome closes.
          await new Promise((r) => setTimeout(r, 2500));
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Unknown error';
          await prisma.orderRun.update({
            where: { id: runId },
            data: { status: OrderRunStatus.Failed, errorMessage: message },
          });
          broadcastOrderStatus(runId, OrderRunStatus.Failed, { error: message });
          // Keep browser open briefly on failure for debugging (visible Chrome).
          if (process.env.HEADLESS === 'false') {
            await new Promise((r) => setTimeout(r, 8000));
          }
          throw err;
        } finally {
          await bot.close();
        }
      }

      return { success: true, runId };
    },
    { connection, concurrency },
  );

  worker.on('failed', async (job: Job<{ runId: string }> | undefined, err: Error) => {
    if (!job) return;
    await prisma.orderRun.update({
      where: { id: job.data.runId },
      data: { status: OrderRunStatus.Failed, errorMessage: err.message },
    });
    broadcastOrderStatus(job.data.runId, 'Failed', { error: err.message });
  });

  console.log(`Order worker started with concurrency=${concurrency}`);

  /**
   * SuperCoins & Wallet balance worker.
   *
   * Triggered by POST /api/accounts/refresh-balances → supercoin-queue.ts
   * Requires: Redis + API started with --worker flag
   *
   * Uses FlipkartAccountBalanceScraper (alias FlipkartSuperCoinScraper) which
   * reads Account.storageState from Accounts-tab login — cannot scrape without it.
   */
  const supercoinWorker = new Worker(
    'supercoin-refresh',
    async (job: Job<{ accountId: string }>) => {
      const account = await prisma.account.findUnique({ where: { id: job.data.accountId } });
      if (!account) throw new Error(`Account ${job.data.accountId} not found`);

      const scraper = new FlipkartSuperCoinScraper();
      const balances = await scraper.fetchBalances(account);

      await prisma.account.update({
        where: { id: account.id },
        data: {
          superCoinBalance: balances.superCoinBalance,
          superCoinUpdatedAt: new Date(),
          walletBalance: balances.walletBalance,
          walletUpdatedAt: new Date(),
        },
      });

      return { accountId: account.id, ...balances };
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
      const { runId, accountId, period } = job.data;

      const account = await prisma.account.findUnique({ where: { id: accountId } });
      if (!account) throw new Error(`Account ${accountId} not found`);

      const updateRun = (data: Record<string, unknown>) =>
        prisma.trackingSyncRun.update({ where: { id: runId }, data }).catch(() => {});

      const bot = new FlipkartTrackingSyncBot({
        shouldCancel: () => trackingSyncControl.isCancelled(runId),
        onStatusChange: async (status, meta) => {
          await updateRun({
            status: status as DbTrackingSyncStatus,
            message: (meta?.step as string) ?? (meta?.error as string) ?? undefined,
            errorMessage: status === 'Failed' ? ((meta?.error as string) ?? 'Unknown error') : undefined,
            otpSessionId: (meta?.otpSessionId as string) ?? undefined,
          });
          broadcastTrackingSync(runId, status, meta);
        },
        onProgress: async (progress) => {
          await updateRun({
            ordersScraped: progress.ordersScraped,
            currentOrderId: progress.currentOrderId ?? undefined,
            message: progress.message,
          });
          broadcastTrackingSync(runId, 'Running', progress as unknown as Record<string, unknown>);
        },
        onNotification: async (type, title, message) => {
          await prisma.notification.create({ data: { type, title, message, metadata: { runId, accountId } } });
          broadcastNotification({ type, title, message, metadata: { runId, accountId } });
        },
      });

      console.log(`[tracking-worker] Starting sync run ${runId} account=${account.email} period=${period}`);
      trackingSyncControl.registerRun(runId);

      try {
        await bot.launch(account.proxyUrl);
        const result = await bot.run(account, period);
        await updateRun({ status: DbTrackingSyncStatus.Success, ordersScraped: result.scraped });
        return { runId, scraped: result.scraped };
      } catch (error) {
        if (error instanceof TrackingSyncCancelledError) {
          await updateRun({ status: DbTrackingSyncStatus.Cancelled, errorMessage: 'Cancelled by user' });
          broadcastTrackingSync(runId, 'Cancelled', { message: 'Cancelled by user' });
          return { runId, scraped: 0, cancelled: true };
        }
        throw error;
      } finally {
        trackingSyncControl.unregisterRun(runId);
        await bot.close();
      }
    },
    { connection, concurrency: 2 },
  );

  trackingWorker.on('failed', async (job: Job<{ runId: string }> | undefined, err: Error) => {
    if (!job) return;
    trackingSyncControl.unregisterRun(job.data.runId);
    const current = await prisma.trackingSyncRun.findUnique({ where: { id: job.data.runId } }).catch(() => null);
    if (current?.status === DbTrackingSyncStatus.Cancelled) return;
    await prisma.trackingSyncRun
      .update({
        where: { id: job.data.runId },
        data: { status: DbTrackingSyncStatus.Failed, errorMessage: err.message },
      })
      .catch(() => {});
    broadcastTrackingSync(job.data.runId, 'Failed', { error: err.message });
  });

  console.log('Tracking sync worker started');
}

if (require.main === module) {
  startWorker().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
