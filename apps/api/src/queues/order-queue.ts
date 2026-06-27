import { Queue } from 'bullmq';
import { getRedisConnection } from '../lib/redis';

export const orderQueue = new Queue('order-runs', { connection: getRedisConnection() });
