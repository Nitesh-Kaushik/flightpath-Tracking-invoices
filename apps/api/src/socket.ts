import type { Server as SocketServer } from 'socket.io';

let ioInstance: SocketServer | null = null;

export function setSocketServer(io: SocketServer): void {
  ioInstance = io;
}

export function broadcastOrderStatus(
  runId: string,
  status: string,
  meta?: Record<string, unknown>,
): void {
  ioInstance?.emit('order:status', { runId, status, meta, ts: new Date().toISOString() });
}

export function broadcastNotification(payload: {
  type: string;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}): void {
  ioInstance?.emit('notification', { ...payload, ts: new Date().toISOString() });
}

export function broadcastTrackingSync(
  runId: string,
  status: string,
  meta?: Record<string, unknown>,
): void {
  ioInstance?.emit('tracking-sync:status', { runId, status, meta, ts: new Date().toISOString() });
}
