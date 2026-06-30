import { Queue } from 'bullmq';
import { getRedisConnection } from '../../shared/redis';

export const orderQueue = new Queue('order-runs', { connection: getRedisConnection() });
