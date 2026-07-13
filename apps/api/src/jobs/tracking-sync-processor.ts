import { prisma, TrackingSyncStatus as DbTrackingSyncStatus } from '@flipkart/database';
import {
  FlipkartTrackingSyncBot,
  TrackingSyncCancelledError,
  type TrackingSyncPeriod,
} from '@flipkart/automation';
import { broadcastNotification, broadcastTrackingSync } from '../socket';
import * as trackingSyncControl from './tracking-sync-control';

export async function processTrackingSyncJob(
  runId: string,
  accountId: string,
  period: TrackingSyncPeriod,
): Promise<{ runId: string; scraped: number; cancelled?: boolean }> {
  if (await trackingSyncControl.syncCancelFromRedis(runId)) {
    await prisma.trackingSyncRun
      .update({ where: { id: runId }, data: { status: DbTrackingSyncStatus.Cancelled, errorMessage: 'Cancelled by user' } })
      .catch(() => {});
    broadcastTrackingSync(runId, 'Cancelled', { message: 'Cancelled by user' });
    return { runId, scraped: 0, cancelled: true };
  }

  const existingRun = await prisma.trackingSyncRun.findUnique({ where: { id: runId } });
  if (existingRun?.status === DbTrackingSyncStatus.Cancelled) {
    return { runId, scraped: 0, cancelled: true };
  }

  const account = await prisma.account.findUnique({ where: { id: accountId } });
  if (!account) throw new Error(`Account ${accountId} not found`);

  const updateRun = (data: Record<string, unknown>) =>
    prisma.trackingSyncRun.update({ where: { id: runId }, data }).catch(() => {});

  await updateRun({ status: DbTrackingSyncStatus.LoggingIn, message: 'Launching Chrome…' });
  broadcastTrackingSync(runId, 'LoggingIn', { step: 'starting' });

  const isRunCancelled = async (): Promise<boolean> => {
    if (trackingSyncControl.isCancelled(runId)) return true;
    if (await trackingSyncControl.syncCancelFromRedis(runId)) return true;
    const cur = await prisma.trackingSyncRun.findUnique({ where: { id: runId }, select: { status: true } });
    return cur?.status === DbTrackingSyncStatus.Cancelled;
  };

  let bot: FlipkartTrackingSyncBot | null = null;
  let stopCancelPoller: (() => void) | null = null;

  const botCallbacks = {
    shouldCancel: () => trackingSyncControl.isCancelled(runId),
    onStatusChange: async (status: string, meta?: Record<string, unknown>) => {
      if (await isRunCancelled()) return;
      await updateRun({
        status: status as DbTrackingSyncStatus,
        message: (meta?.step as string) ?? (meta?.error as string) ?? undefined,
        errorMessage: status === 'Failed' ? ((meta?.error as string) ?? 'Unknown error') : undefined,
        otpSessionId: (meta?.otpSessionId as string) ?? undefined,
      });
      broadcastTrackingSync(runId, status, meta);
    },
    onProgress: async (progress: { ordersScraped: number; currentOrderId?: string; message: string }) => {
      if (await isRunCancelled()) return;
      await updateRun({
        ordersScraped: progress.ordersScraped,
        currentOrderId: progress.currentOrderId ?? undefined,
        message: progress.message,
      });
      broadcastTrackingSync(runId, 'Running', progress as unknown as Record<string, unknown>);
    },
    onNotification: async (type: string, title: string, message: string) => {
      await prisma.notification.create({ data: { type, title, message, metadata: { runId, accountId } } });
      broadcastNotification({ type, title, message, metadata: { runId, accountId } });
    },
  };

  bot = new FlipkartTrackingSyncBot(botCallbacks);

  console.log(`[tracking-worker] Starting sync run ${runId} account=${account.email} period=${period}`);
  trackingSyncControl.registerRun(runId);
  trackingSyncControl.registerAbortHandler(runId, async () => {
    console.log(`[tracking-worker] Force-closing browser for cancelled run ${runId}`);
    await bot?.close().catch(() => {});
  });
  stopCancelPoller = trackingSyncControl.startCancelPoller(runId);

  try {
    await bot.launch(account.proxyUrl);
    if (await isRunCancelled()) {
      throw new TrackingSyncCancelledError();
    }
    const result = await bot.run(account, period, runId);
    if (await isRunCancelled()) {
      await updateRun({ status: DbTrackingSyncStatus.Cancelled, errorMessage: 'Cancelled by user' });
      broadcastTrackingSync(runId, 'Cancelled', { message: 'Cancelled by user' });
      return { runId, scraped: 0, cancelled: true };
    }
    await updateRun({ status: DbTrackingSyncStatus.Success, ordersScraped: result.scraped });
    broadcastTrackingSync(runId, 'Success', { ordersScraped: result.scraped });
    return { runId, scraped: result.scraped };
  } catch (error) {
    if (error instanceof TrackingSyncCancelledError || (await isRunCancelled())) {
      await updateRun({ status: DbTrackingSyncStatus.Cancelled, errorMessage: 'Cancelled by user' });
      broadcastTrackingSync(runId, 'Cancelled', { message: 'Cancelled by user' });
      return { runId, scraped: 0, cancelled: true };
    }
    if (error instanceof Error && /has been closed/i.test(error.message) && (await isRunCancelled())) {
      await updateRun({ status: DbTrackingSyncStatus.Cancelled, errorMessage: 'Cancelled by user' });
      broadcastTrackingSync(runId, 'Cancelled', { message: 'Cancelled by user' });
      return { runId, scraped: 0, cancelled: true };
    }
    throw error;
  } finally {
    stopCancelPoller?.();
    trackingSyncControl.unregisterRun(runId);
    await bot.close();
  }
}

export async function handleTrackingSyncJobFailed(runId: string, err: Error): Promise<void> {
  trackingSyncControl.unregisterRun(runId);
  const current = await prisma.trackingSyncRun.findUnique({ where: { id: runId } }).catch(() => null);
  const cancelled =
    current?.status === DbTrackingSyncStatus.Cancelled ||
    trackingSyncControl.isCancelled(runId) ||
    (await trackingSyncControl.syncCancelFromRedis(runId));
  if (
    cancelled ||
    (/has been closed/i.test(err.message) &&
      (current?.status === DbTrackingSyncStatus.Cancelled || trackingSyncControl.isCancelled(runId)))
  ) {
    await prisma.trackingSyncRun
      .update({
        where: { id: runId },
        data: { status: DbTrackingSyncStatus.Cancelled, errorMessage: 'Cancelled by user' },
      })
      .catch(() => {});
    broadcastTrackingSync(runId, 'Cancelled', { message: 'Cancelled by user' });
    return;
  }
  await prisma.trackingSyncRun
    .update({
      where: { id: runId },
      data: { status: DbTrackingSyncStatus.Failed, errorMessage: err.message },
    })
    .catch(() => {});
  broadcastTrackingSync(runId, 'Failed', { error: err.message });
}

/** Fire-and-forget when Redis queue is unavailable (local dev). */
export function runTrackingSyncInline(
  runId: string,
  accountId: string,
  period: TrackingSyncPeriod,
): void {
  void processTrackingSyncJob(runId, accountId, period).catch(async (err) => {
    await handleTrackingSyncJobFailed(runId, err instanceof Error ? err : new Error(String(err)));
  });
}
