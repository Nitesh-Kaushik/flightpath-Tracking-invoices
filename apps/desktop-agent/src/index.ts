/**
 * =============================================================================
 * Flipkart Suite — Local Desktop Agent
 *
 * Runs on the OPERATOR PC. Polls VPS (or local API) for LOGIN jobs, opens Chrome
 * here via Playwright, then writes storageState/balances back through the API.
 *
 * Start (from repo root):
 *   set FLIPKART_API_URL=https://api.flipkart.flightpath.co.in
 *   set FLIPKART_EMAIL=member@...
 *   set FLIPKART_PASSWORD=...
 *   npm run start -w @flipkart/desktop-agent
 *
 * Or: team\RUN-LOCAL-AGENT.bat  (and FlipkartSuite.exe starts this automatically)
 *
 * HEADLESS must be false so the operator sees Chrome.
 * =============================================================================
 */
import 'dotenv/config';
import { runAutomation, AutomationAction } from '@flipkart/automation';
import type { Account } from '@flipkart/database';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

type Config = {
  apiUrl: string;
  email: string;
  password: string;
  label?: string;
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
  return { apiUrl, email, password, label: process.env.FLIPKART_AGENT_LABEL || os.hostname() };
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

async function loop() {
  const cfg = loadConfig();
  process.env.HEADLESS = 'false';
  process.env.AUTOMATION_PERSIST_BASE = cfg.apiUrl;

  console.log(`[agent] API=${cfg.apiUrl} user=${cfg.email}`);
  let token = await login(cfg);
  process.env.AUTOMATION_PERSIST_TOKEN = token;
  console.log('[agent] Logged in. Waiting for LOGIN jobs… (Chrome will open on THIS PC)');

  for (;;) {
    try {
      await api(cfg, 'POST', '/api/desktop/heartbeat', token, { label: cfg.label });
      const claimed = await api<{
        job: { id: string; action: string } | null;
        accounts: Account[];
      }>(cfg, 'POST', '/api/desktop/jobs/claim', token, { label: cfg.label });

      if (!claimed.job) {
        await sleep(4000);
        continue;
      }

      console.log(`[agent] Claimed job ${claimed.job.id} (${claimed.accounts.length} account(s))`);
      try {
        const result = await runAutomation({
          accounts: claimed.accounts,
          action: AutomationAction.LOGIN,
        });
        await api(cfg, 'POST', `/api/desktop/jobs/${claimed.job.id}/complete`, token, {
          ok: true,
          result,
        });
        console.log(`[agent] Job ${claimed.job.id} done`);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[agent] Job failed:`, message);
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
