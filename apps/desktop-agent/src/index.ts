/**
 * =============================================================================
 * Flipkart Suite — Local Desktop Agent
 *
 * Runs on the OPERATOR PC. Polls API for automation jobs, opens Chrome here via
 * Playwright, then writes results back (persist API or shared DATABASE_URL).
 *
 * Actions: LOGIN | REFRESH_BALANCES | ADD_GIFT_CARD | CHECKOUT | TRACKING_SCRAPE
 *
 * Start:
 *   team\RUN-LOCAL-AGENT.bat
 *   or FlipkartSuite.exe (starts agent automatically)
 * =============================================================================
 */
import 'dotenv/config';
import {
  runAutomation,
  AutomationAction,
  FlipkartCheckoutBot,
  FlipkartTrackingScraper,
  FlipkartTrackingSyncBot,
  loginFlipkartAccounts,
  type TrackingSyncPeriod,
} from '@flipkart/automation';
import type { GiftCard as RedeemGiftCard } from '@flipkart/automation';
import { prisma, OrderRunStatus, TrackingSyncStatus as DbTrackingSyncStatus } from '@flipkart/database';
import type { Account } from '@flipkart/database';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { logTaskFailure, logTaskStart, logTaskSuccess } from './task-log';

type Config = {
  apiUrl: string;
  email: string;
  password: string;
  label?: string;
  /** Required for CHECKOUT / TRACKING_* when using VPS DB from this PC */
  databaseUrl?: string;
};

type ClaimedJob = {
  job: {
    id: string;
    action: string;
    accountIds: string[];
    giftCardIds: string[];
    payload?: {
      orderRunId?: string;
      trackingSyncRunId?: string;
      period?: TrackingSyncPeriod;
    } | null;
  } | null;
  accounts: Account[];
  giftCards: RedeemGiftCard[];
};

function appDataConfigPath(): string {
  const base = process.env.APPDATA || path.join(os.homedir(), '.flipkart-suite');
  return path.join(base, 'FlipkartSuite', 'agent.json');
}

function loadConfig(): Config {
  const file = appDataConfigPath();
  if (fs.existsSync(file)) {
    try {
      const j = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<Config>;
      if (j.apiUrl && j.email && j.password) {
        return {
          apiUrl: String(j.apiUrl).replace(/\/$/, ''),
          email: String(j.email),
          password: String(j.password),
          label: j.label,
          databaseUrl: j.databaseUrl ? String(j.databaseUrl) : undefined,
        };
      }
    } catch {
      /* fall through */
    }
  }
  const apiUrl = (process.env.FLIPKART_API_URL || 'https://api.flipkart.flightpath.co.in').replace(/\/$/, '');
  const email = process.env.FLIPKART_EMAIL || '';
  const password = process.env.FLIPKART_PASSWORD || '';
  if (!email || !password) {
    throw new Error(
      `Missing credentials. Set FLIPKART_EMAIL + FLIPKART_PASSWORD or create ${file}`,
    );
  }
  return {
    apiUrl,
    email,
    password,
    label: process.env.FLIPKART_AGENT_LABEL || os.hostname(),
    databaseUrl: process.env.DATABASE_URL || undefined,
  };
}

function ensureDb(cfg: Config, action: string) {
  const url = cfg.databaseUrl || process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      `${action} needs DATABASE_URL (or agent.json databaseUrl) pointing at the same Postgres as the portal. ` +
        `Login / gift cards / SuperCoin refresh do not need it.`,
    );
  }
  process.env.DATABASE_URL = url;
}

async function api<T>(
  cfg: Config,
  method: string,
  p: string,
  token: string | null,
  body?: unknown,
): Promise<T> {
  const res = await fetch(`${cfg.apiUrl}${p}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`API ${method} ${p} → ${res.status} ${text}`);
  }
  return data as T;
}

async function login(cfg: Config): Promise<string> {
  const data = await api<{ accessToken: string }>(cfg, 'POST', '/api/auth/login', null, {
    email: cfg.email,
    password: cfg.password,
  });
  if (!data.accessToken) throw new Error('Login response missing accessToken');
  return data.accessToken;
}

async function runClaimedJob(cfg: Config, claimed: ClaimedJob): Promise<unknown> {
  const job = claimed.job!;
  const action = job.action.toUpperCase();

  if (action === 'LOGIN' || action === 'REFRESH_BALANCES') {
    return runAutomation({
      accounts: claimed.accounts,
      action: AutomationAction.LOGIN,
    });
  }

  if (action === 'ADD_GIFT_CARD') {
    return runAutomation({
      accounts: claimed.accounts,
      action: AutomationAction.ADD_GIFT_CARD,
      giftCardIds: job.giftCardIds,
      giftCards: claimed.giftCards?.length ? claimed.giftCards : undefined,
    });
  }

  if (action === 'CHECKOUT') {
    ensureDb(cfg, 'CHECKOUT');
    const orderRunId = job.payload?.orderRunId;
    if (!orderRunId) throw new Error('CHECKOUT job missing payload.orderRunId');
    return runCheckout(orderRunId);
  }

  if (action === 'TRACKING_SCRAPE') {
    ensureDb(cfg, 'TRACKING_SCRAPE');
    return runTracking(claimed.accounts);
  }

  if (action === 'TRACKING_SYNC') {
    ensureDb(cfg, 'TRACKING_SYNC');
    const runId = job.payload?.trackingSyncRunId;
    const period = (job.payload?.period ?? '30d') as TrackingSyncPeriod;
    const accountId = job.accountIds[0];
    if (!runId || !accountId) throw new Error('TRACKING_SYNC needs payload.trackingSyncRunId + accountIds[0]');
    return runTrackingSync(runId, accountId, period);
  }

  throw new Error(`Unknown desktop job action: ${job.action}`);
}

async function runCheckout(runId: string): Promise<{ success: true; runId: string }> {
  const run = await prisma.orderRun.findUnique({
    where: { id: runId },
    include: {
      card: true,
      giftCard: true,
      accounts: { include: { account: true }, orderBy: { sortOrder: 'asc' } },
    },
  });
  if (!run) throw new Error(`OrderRun ${runId} not found`);
  const account = run.accounts[0]?.account;
  if (!account) throw new Error('No account linked to run');

  const coupon = await prisma.coupon.findFirst({
    where: { accountId: account.id, isActive: true },
  });

  const bot = new FlipkartCheckoutBot({
    onStatusChange: async (status) => {
      await prisma.orderRun.update({ where: { id: runId }, data: { status } });
    },
    onNotification: async (type, title, message) => {
      await prisma.notification.create({
        data: { type, title, message, metadata: { runId } },
      });
    },
  });

  for (let i = 0; i < run.repeatCount; i++) {
    await prisma.orderRun.update({
      where: { id: runId },
      data: { currentIteration: i + 1, status: OrderRunStatus.Queued },
    });
    await bot.execute({ run, account, coupon });
  }

  return { success: true, runId };
}

async function runTracking(accounts: Account[]): Promise<{ scraped: number }> {
  let scraped = 0;
  for (const account of accounts) {
    const results = await loginFlipkartAccounts([account]);
    const session = results[0]?.session;
    if (!session?.page) continue;
    const scraper = new FlipkartTrackingScraper(session.page);
    await scraper.scrapeOrders(account.id);
    scraped += 1;
  }
  return { scraped };
}

/** Vishal Tracking tab "Run" — full See All Updates sync (same bot as API worker). */
async function runTrackingSync(
  runId: string,
  accountId: string,
  period: TrackingSyncPeriod,
): Promise<{ runId: string; scraped: number }> {
  const account = await prisma.account.findUnique({ where: { id: accountId } });
  if (!account) throw new Error(`Account ${accountId} not found`);

  const updateRun = (data: Record<string, unknown>) =>
    prisma.trackingSyncRun.update({ where: { id: runId }, data }).catch(() => {});

  await updateRun({ status: DbTrackingSyncStatus.LoggingIn, message: 'Launching Chrome on local agent…' });

  const bot = new FlipkartTrackingSyncBot({
    shouldCancel: () => false,
    onStatusChange: async (status, meta) => {
      await updateRun({
        status: status as DbTrackingSyncStatus,
        message: (meta?.step as string) ?? (meta?.error as string) ?? undefined,
        errorMessage: status === 'Failed' ? ((meta?.error as string) ?? 'Unknown error') : undefined,
        otpSessionId: (meta?.otpSessionId as string) ?? undefined,
      });
    },
    onProgress: async (progress) => {
      await updateRun({
        ordersScraped: progress.ordersScraped,
        currentOrderId: progress.currentOrderId ?? undefined,
        message: progress.message,
      });
    },
    onNotification: async (type, title, message) => {
      await prisma.notification.create({
        data: { type, title, message, metadata: { runId, accountId } },
      });
    },
  });

  try {
    await bot.launch(account.proxyUrl);
    const result = await bot.run(account, period, runId);
    await updateRun({
      status: DbTrackingSyncStatus.Success,
      ordersScraped: result.scraped,
      message: `Done — ${result.scraped} order(s)`,
    });
    return { runId, scraped: result.scraped };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await updateRun({ status: DbTrackingSyncStatus.Failed, errorMessage: message });
    throw err;
  } finally {
    await bot.close().catch(() => {});
  }
}

async function loop() {
  const cfg = loadConfig();
  process.env.HEADLESS = 'false';
  process.env.AUTOMATION_PERSIST_BASE = cfg.apiUrl;
  if (cfg.databaseUrl) process.env.DATABASE_URL = cfg.databaseUrl;

  console.log(`[agent] API=${cfg.apiUrl} user=${cfg.email}`);
  let token = await login(cfg);
  process.env.AUTOMATION_PERSIST_TOKEN = token;
  console.log(
    '[agent] Online. Jobs: LOGIN, REFRESH_BALANCES, ADD_GIFT_CARD, CHECKOUT, TRACKING_SCRAPE',
  );
  console.log('[agent] Chrome opens on THIS PC; portal data stays on the API/DB.');

  for (;;) {
    try {
      await api(cfg, 'POST', '/api/desktop/heartbeat', token, { label: cfg.label });
      const claimed = await api<ClaimedJob>(cfg, 'POST', '/api/desktop/jobs/claim', token, {
        label: cfg.label,
      });

      if (!claimed.job) {
        await sleep(4000);
        continue;
      }

      console.log(
        `[agent] Claimed ${claimed.job.action} job ${claimed.job.id} (${claimed.accounts.length} account(s))`,
      );
      const startedAt = logTaskStart(
        claimed.job.id,
        claimed.job.action,
        claimed.job.accountIds ?? [],
      );
      try {
        const result = await runClaimedJob(cfg, claimed);
        await api(cfg, 'POST', `/api/desktop/jobs/${claimed.job.id}/complete`, token, {
          ok: true,
          result,
        });
        logTaskSuccess(claimed.job.id, claimed.job.action, startedAt, result);
        console.log(`[agent] Job ${claimed.job.id} done`);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[agent] Job failed:`, message);
        logTaskFailure(claimed.job.id, claimed.job.action, startedAt, message);
        await api(cfg, 'POST', `/api/desktop/jobs/${claimed.job.id}/complete`, token, {
          ok: false,
          error: message,
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[agent] loop error:', message);
      if (/401|403|Invalid/.test(message)) {
        try {
          token = await login(cfg);
          process.env.AUTOMATION_PERSIST_TOKEN = token;
          console.log('[agent] Re-authenticated');
        } catch (e) {
          console.error('[agent] Re-login failed', e);
          await sleep(10_000);
        }
      } else {
        await sleep(5000);
      }
    }
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

loop().catch((err) => {
  console.error(err);
  process.exit(1);
});
