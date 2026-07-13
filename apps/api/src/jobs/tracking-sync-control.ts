/**
 * Cancel registry for Tracking sync jobs — Redis + in-memory + abort handlers.
 */
import Redis from 'ioredis';
import { env } from '../config/env';

const cancelKey = (runId: string) => `tracking-sync:cancel:${runId}`;

const cancelledLocal = new Set<string>();
const active = new Set<string>();
const abortHandlers = new Map<string, () => void | Promise<void>>();

let redis: Redis | null = null;

function getRedis(): Redis {
  if (!redis) {
    const parsed = new URL(env.REDIS_URL);
    redis = new Redis({
      host: parsed.hostname || '127.0.0.1',
      port: Number(parsed.port) || 6379,
      password: parsed.password || undefined,
      lazyConnect: true,
      connectTimeout: 2000,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
  }
  return redis;
}

async function redisSetCancel(runId: string): Promise<void> {
  try {
    const client = getRedis();
    if (client.status !== 'ready') {
      await client.connect();
    }
    await client.set(cancelKey(runId), '1', 'EX', 86400);
  } catch {
    /* redis off — in-memory cancel still works */
  }
}

async function redisGetCancel(runId: string): Promise<boolean> {
  try {
    const client = getRedis();
    if (client.status !== 'ready') {
      await client.connect();
    }
    return (await client.get(cancelKey(runId))) === '1';
  } catch {
    return false;
  }
}

async function redisClearCancel(runId: string): Promise<void> {
  try {
    const client = getRedis();
    if (client.status === 'ready') {
      await client.del(cancelKey(runId));
    }
  } catch {
    /* ignore */
  }
}

export function registerRun(runId: string): void {
  active.add(runId);
  cancelledLocal.delete(runId);
  void redisClearCancel(runId);
}

export function unregisterRun(runId: string): void {
  active.delete(runId);
  abortHandlers.delete(runId);
  void redisClearCancel(runId);
  cancelledLocal.delete(runId);
}

export function registerAbortHandler(runId: string, handler: () => void | Promise<void>): void {
  abortHandlers.set(runId, handler);
}

async function invokeAbort(runId: string): Promise<void> {
  const handler = abortHandlers.get(runId);
  if (handler) {
    await Promise.resolve(handler()).catch(() => {});
  }
}

export async function requestCancel(runId: string): Promise<void> {
  cancelledLocal.add(runId);
  await redisSetCancel(runId);
  await invokeAbort(runId);
}

export async function requestCancelAll(runIds: string[]): Promise<void> {
  for (const id of runIds) {
    cancelledLocal.add(id);
  }
  await Promise.all(runIds.map((id) => redisSetCancel(id)));
  await Promise.all(runIds.map((id) => invokeAbort(id)));
}

export function isCancelled(runId: string): boolean {
  return cancelledLocal.has(runId);
}

export function isActive(runId: string): boolean {
  return active.has(runId);
}

export async function syncCancelFromRedis(runId: string): Promise<boolean> {
  if (cancelledLocal.has(runId)) return true;
  if (await redisGetCancel(runId)) {
    cancelledLocal.add(runId);
    await invokeAbort(runId);
    return true;
  }
  return false;
}

export function startCancelPoller(runId: string): () => void {
  const timer = setInterval(() => {
    void syncCancelFromRedis(runId);
  }, 200);
  return () => clearInterval(timer);
}
