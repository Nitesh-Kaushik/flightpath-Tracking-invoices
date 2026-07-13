import Redis from 'ioredis';
import { env } from '../config/env';

let cached: { ok: boolean; checkedAt: number } | null = null;
const CACHE_MS = 5000;

export async function isRedisAvailable(): Promise<boolean> {
  if (cached && Date.now() - cached.checkedAt < CACHE_MS) {
    return cached.ok;
  }

  let ok = false;
  let client: Redis | null = null;
  try {
    const parsed = new URL(env.REDIS_URL);
    client = new Redis({
      host: parsed.hostname || '127.0.0.1',
      port: Number(parsed.port) || 6379,
      password: parsed.password || undefined,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      lazyConnect: true,
    });
    await client.connect();
    await client.ping();
    ok = true;
  } catch {
    ok = false;
  } finally {
    await client?.quit().catch(() => {});
  }

  cached = { ok, checkedAt: Date.now() };
  return ok;
}
