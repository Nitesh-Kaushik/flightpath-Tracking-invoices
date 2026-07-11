import { Queue, Worker, Job } from 'bullmq';
import { prisma, OrderRunStatus } from '@flipkart/database';
import { FlipkartCheckoutBot, runAutomation, AutomationAction } from '@flipkart/automation';
import { broadcastOrderStatus, broadcastNotification } from '../socket';
import { getRedisConnection } from '../shared/redis';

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

      const account = run.accounts[0]?.account;
      if (!account) throw new Error('No account linked to run');

      const coupon = await prisma.coupon.findFirst({
        where: { accountId: account.id, isActive: true },
      });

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

      // Repeat loop per repeatCount
      for (let i = 0; i < run.repeatCount; i++) {
        await prisma.orderRun.update({
          where: { id: runId },
          data: { currentIteration: i + 1, status: OrderRunStatus.Queued },
        });

        await bot.execute({
          run,
          account,
          coupon,
        });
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
}

if (require.main === module) {
  startWorker().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
