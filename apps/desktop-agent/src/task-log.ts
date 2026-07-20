/**
 * Append-only task logs for desktop-agent jobs (success + failure).
 * Files: %APPDATA%/FlipkartSuite/logs/tasks-YYYY-MM-DD.jsonl
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type TaskLogEntry = {
  ts: string;
  level: 'info' | 'success' | 'failure';
  jobId?: string;
  action?: string;
  accountIds?: string[];
  message: string;
  error?: string;
  durationMs?: number;
  resultSummary?: unknown;
};

function logsDir(): string {
  const base = process.env.APPDATA || path.join(os.homedir(), '.flipkart-suite');
  return path.join(base, 'FlipkartSuite', 'logs');
}

function todayFile(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return path.join(logsDir(), `tasks-${y}-${m}-${day}.jsonl`);
}

export function appendTaskLog(entry: TaskLogEntry): void {
  try {
    const dir = logsDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(todayFile(), `${JSON.stringify(entry)}\n`, 'utf8');
  } catch (err) {
    console.error('[agent-log] write failed:', err instanceof Error ? err.message : err);
  }
}

export function logTaskStart(jobId: string, action: string, accountIds: string[]): number {
  const started = Date.now();
  appendTaskLog({
    ts: new Date().toISOString(),
    level: 'info',
    jobId,
    action,
    accountIds,
    message: `Claimed ${action}`,
  });
  return started;
}

export function logTaskSuccess(
  jobId: string,
  action: string,
  startedAt: number,
  result?: unknown,
): void {
  appendTaskLog({
    ts: new Date().toISOString(),
    level: 'success',
    jobId,
    action,
    message: `${action} completed`,
    durationMs: Date.now() - startedAt,
    resultSummary: summarizeResult(result),
  });
}

export function logTaskFailure(
  jobId: string,
  action: string,
  startedAt: number,
  error: string,
): void {
  appendTaskLog({
    ts: new Date().toISOString(),
    level: 'failure',
    jobId,
    action,
    message: `${action} failed`,
    durationMs: Date.now() - startedAt,
    error: error.slice(0, 2000),
  });
}

function summarizeResult(result: unknown): unknown {
  if (result == null) return undefined;
  if (typeof result !== 'object') return result;
  const r = result as Record<string, unknown>;
  return {
    keys: Object.keys(r).slice(0, 12),
    scraped: r.scraped,
    runId: r.runId,
    started: r.started,
  };
}
