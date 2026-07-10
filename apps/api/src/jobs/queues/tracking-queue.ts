/**
 * =============================================================================
 * FILE: tracking-queue.ts
 * MODULE: API jobs
 *
 * WHAT: BullMQ queue for the Tracking tab "Run" button — logs into one
 *       Flipkart account and walks Orders → See All Updates (see
 *       packages/automation/src/flipkart-tracking-sync.ts for the scraper).
 * CALLED BY: tracking.service.runTrackingSync()
 * PROCESSED BY: apps/api/src/jobs/worker.ts (tracking-sync worker)
 * =============================================================================
 */
import { Queue } from 'bullmq';
import { getRedisConnection } from '../../shared/redis';
import type { TrackingSyncPeriod } from '@flipkart/automation';

export const trackingQueue = new Queue('tracking-sync', { connection: getRedisConnection() });

export async function enqueueTrackingSync(runId: string, accountId: string, period: TrackingSyncPeriod) {
  return trackingQueue.add(
    'sync-account',
    { runId, accountId, period },
    { jobId: `tracking-${runId}`, removeOnComplete: 100, removeOnFail: 50 },
  );
}
