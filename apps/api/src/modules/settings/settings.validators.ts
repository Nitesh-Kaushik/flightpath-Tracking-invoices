import { z } from 'zod';

export const ConcurrencySchema = z.object({ limit: z.number().int().min(1).max(10) });

export const CONCURRENCY_KEY = 'concurrent_orders';
