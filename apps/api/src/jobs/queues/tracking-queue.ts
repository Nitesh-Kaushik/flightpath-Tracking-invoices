/**
 * BullMQ queue for the Tracking tab "Run" button.
 */
import { Queue } from 'bullmq';
import { getRedisConnection } from '../../shared/redis';
import { isRedisAvailable } from '../../shared/redis-health';
import type { TrackingSyncPeriod } from '@flipkart/automation';

export const trackingQueue = new Queue('tracking-sync', { connection: getRedisConnection() });

async function withQueueTimeout<T>(promise: Promise<T>, ms = 3000): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]) as Promise<T | null>;
}

export async function enqueueTrackingSync(runId: string, accountId: string, period: TrackingSyncPeriod) {
  if (!(await isRedisAvailable())) {
    throw new Error('Redis unavailable');
  }
  return trackingQueue.add(
    'sync-account',
    { runId, accountId, period },
    { jobId: `tracking-${runId}`, removeOnComplete: 100, removeOnFail: 50 },
  );
}

/** Remove a sync job from BullMQ. No-op when Redis is down (avoids hanging the API). */
export async function removeTrackingSyncJob(runId: string): Promise<void> {
  if (!(await isRedisAvailable())) return;

  const jobId = `tracking-${runId}`;
  const job = await withQueueTimeout(trackingQueue.getJob(jobId));
  if (job) {
    try {
      const state = await withQueueTimeout(job.getState());
      if (state === 'waiting' || state === 'delayed') {
        await withQueueTimeout(job.remove());
      } else if (state === 'active') {
        try {
          job.discard();
        } catch {
          /* worker finishing */
        }
      }
    } catch {
      await withQueueTimeout(job.remove()).catch(() => {});
    }
  }

  const pending = await withQueueTimeout(trackingQueue.getJobs(['waiting', 'delayed']));
  if (pending) {
    for (const j of pending) {
      if (j.data?.runId === runId) {
        await withQueueTimeout(j.remove()).catch(() => {});
      }
    }
  }
}

export async function removeTrackingSyncJobs(runIds: string[]): Promise<void> {
  if (!(await isRedisAvailable())) return;
  const idSet = new Set(runIds);
  await Promise.all(runIds.map((id) => removeTrackingSyncJob(id)));
  const pending = await withQueueTimeout(trackingQueue.getJobs(['waiting', 'delayed']));
  if (pending) {
    for (const j of pending) {
      if (idSet.has(j.data?.runId)) {
        await withQueueTimeout(j.remove()).catch(() => {});
      }
    }
  }
}
