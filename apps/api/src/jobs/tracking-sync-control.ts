/**
 * =============================================================================
 * FILE: tracking-sync-control.ts
 * MODULE: API jobs
 *
 * WHAT: In-memory cancel-flag registry for running Tracking sync jobs.
 *       The worker (tracking-sync processor) registers a run when it starts
 *       and polls `isCancelled(runId)` inside its login/scrape loops. The
 *       "Stop" / "Stop All" buttons on the Tracking page call the cancel
 *       API, which flips this flag AND the DB status immediately — the UI
 *       unblocks right away even if the browser takes a moment to close.
 * =============================================================================
 */
const cancelled = new Set<string>();
const active = new Set<string>();

export function registerRun(runId: string): void {
  active.add(runId);
  cancelled.delete(runId);
}

export function unregisterRun(runId: string): void {
  active.delete(runId);
  cancelled.delete(runId);
}

export function requestCancel(runId: string): void {
  cancelled.add(runId);
}

export function isCancelled(runId: string): boolean {
  return cancelled.has(runId);
}

export function isActive(runId: string): boolean {
  return active.has(runId);
}
