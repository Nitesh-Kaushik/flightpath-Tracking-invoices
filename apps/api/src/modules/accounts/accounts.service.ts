/**
 * =============================================================================
 * MODULE: accounts — business logic (updated Ritik PR #31)
 *
 * Login flow (async):
 *   loginAccounts() → fire-and-forget runAutomation(LOGIN)
 *   → sequential webmail OTP login → storageState + SuperCoin/Wallet scrape
 *   → HTTP returns immediately with { started, message }
 *
 * Balance flow (SuperCoins tab):
 *   listAccountBalances() → hasSession boolean (never returns raw storageState)
 *   refreshAccountBalances() → enqueueSupercoinRefresh()
 *   → worker runs runAutomation(LOGIN) again (re-login + scrape)
 *
 * Passwords: encrypted via encryptAccountPassword; never returned in list/export.
 * =============================================================================
 */
import type { Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import {
    runAutomation,
    AutomationAction,
} from '@flipkart/automation';
import type { AuthUser } from '../../shared/auth/jwt';
import { encryptAccountPassword } from '@flipkart/automation';
import { sendExcel } from '../../shared/utils/export';
import { assignOwnerId, ownerScope } from '../../shared/services/rbac';
import { assertOwnsRecord } from '../../shared/services/ownership';
import { isOtpPlatformConfigured, otpPlatformFetch } from '../../shared/services/otp-platform';
import { enqueueSupercoinRefresh } from '../../jobs/queues/supercoin-queue';
import { AccountObjectSchema, AccountSchema, ImportAccountsSchema, LoginAccountsSchema, RefreshBalancesSchema } from './accounts.validators';
import * as accountsRepo from './accounts.repository';

function stripSecrets<T extends { password?: string; passwordEnc?: string | null }>(row: T) {
  const { password: _, passwordEnc: __, ...safe } = row;
  return safe;
}

function withEncryptedPassword<T extends { password?: string }>(row: T) {
  const { password, ...rest } = row;
  if (!password || password === '***') return rest;
  return { ...rest, password: '', passwordEnc: encryptAccountPassword(password) };
}

export async function listAccounts(user: AuthUser) {
  const accounts = await accountsRepo.findAccounts(ownerScope(user));
  return accounts.map(stripSecrets);
}

export async function exportAccounts(user: AuthUser, res: Response) {
  const accounts = await accountsRepo.findAccountsForExport(ownerScope(user));
  sendExcel(
    res,
    accounts.map((a) => ({
      email: a.email,
      domain_email: a.domainEmail,
      gmail: a.gmail,
      mobile: a.mobile,
      otp_key: a.otpKey,
      password: '***',
      account_type: a.accountType,
      url: a.url,
      proxy_url: a.proxyUrl,
      manual_otp: a.manualOtp,
      status: a.status,
      last_login: a.lastLoginAt?.toISOString(),
    })),
    'accounts-export.xlsx',
  );
}

export async function createAccount(user: AuthUser, body: unknown) {
  const data = AccountSchema.parse(body);
  const account = await accountsRepo.createAccount({
    ...withEncryptedPassword(data),
    ownerId: assignOwnerId(user),
  });
  return { status: 201 as const, body: stripSecrets(account) };
}

export async function updateAccount(user: AuthUser, id: string, body: unknown, res: Response) {
  if (!(await assertOwnsRecord(user, 'account', id, res))) return null;
  const data = AccountObjectSchema.partial().parse(body);
  const update = data.password ? withEncryptedPassword(data as { password: string }) : data;
  const account = await accountsRepo.updateAccount(id, update);
  return { status: 200 as const, body: stripSecrets(account) };
}

export async function deleteAccount(user: AuthUser, id: string, res: Response) {
  if (!(await assertOwnsRecord(user, 'account', id, res))) return null;
  await accountsRepo.deleteAccount(id);
  return { status: 200 as const, body: { deleted: true } };
}

export async function importAccounts(user: AuthUser, body: unknown) {
  const rows = ImportAccountsSchema.parse(body);
  const ownerId = assignOwnerId(user);
  const scope = ownerScope(user);
  let imported = 0;

  for (const row of rows) {
    const existing = await accountsRepo.findAccountByEmail(row.email);
    if (existing && scope.ownerId && existing.ownerId !== scope.ownerId) continue;

    const { password, ...rest } = row;
    const data = withEncryptedPassword({ ...rest, password: password ?? '' });

    await accountsRepo.upsertAccount(row.email, { ...data, ownerId }, data);
    imported++;
  }
  return { status: 200 as const, body: { imported } };
}

export async function syncOtpKeys(user: AuthUser) {
  if (!isOtpPlatformConfigured()) {
    return { status: 503 as const, body: { error: 'OTP platform not configured (set OTP_PLATFORM_URL in .env)' } };
  }
  const data = await otpPlatformFetch<{ users: { email?: string; phone?: string; otp_key?: string }[] }>(
    '/api/users',
  );
  let updated = 0;
  for (const u of data.users ?? []) {
    if (!u.email || !u.otp_key) continue;
    const acc = await accountsRepo.findAccountByEmailScoped(u.email, ownerScope(user));
    if (!acc) continue;
    await accountsRepo.updateAccount(acc.id, {
      otpKey: u.otp_key,
      ...(u.phone ? { mobile: u.phone } : {}),
    });
    updated++;
  }
  return { status: 200 as const, body: { updated, total: data.users?.length ?? 0 } };
}

const IMPORT_TEMPLATE_CSV = `email,domain_email,gmail,mobile,otp_key,password,account_type,url,proxy_url,manual_otp
flipkart1@example.com,,,+919876543210,,YourPassword123,gmail,https://www.flipkart.com,,false
flipkart2@example.com,,backup@gmail.com,,,YourPassword123,gmail_redirect,https://www.flipkart.com,,false
`;

export function getImportTemplate(res: Response) {
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="flipkart-accounts-template.csv"');
  const samplePath = path.resolve(__dirname, '../../../../../docs/samples/sample_accounts.csv');
  if (fs.existsSync(samplePath)) {
    res.send(fs.readFileSync(samplePath, 'utf8'));
    return;
  }
  res.send(IMPORT_TEMPLATE_CSV);
}

export async function loginAccounts(user: AuthUser, body: unknown) {
  try {
    const { accountIds } = LoginAccountsSchema.parse(body);
    const scope = ownerScope(user);
    const accounts = await accountsRepo.findAccountsByIds(accountIds, scope);

    if (accounts.length === 0) {
      return { status: 404 as const, body: { error: 'No matching accounts found' } };
    }

    const foundIds = new Set(accounts.map((a) => a.id));
    const missing = accountIds.filter((id) => !foundIds.has(id));

    // Fire-and-forget: each account can take 30–60s (webmail OTP). Avoid HTTP timeout.
    // Results land in DB (storageState, balances, status) — UI should refresh later.
    runAutomation({
      accounts,
      action: AutomationAction.LOGIN,
    }).catch((err) => {
      console.error('[Automation Runner]', err);
    });

    return {
      status: 200 as const,
      body: {
        message:
          `Login started for ${accounts.length} account(s) on the API server. ` +
          `On production this is headless (no Chrome window on your PC). ` +
          `Refresh this page in 1–2 minutes and check Status / Last Login / SuperCoins.`,
        started: accounts.length,
        missing: missing.length ? missing : undefined,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Login request failed';
    return { status: 500 as const, body: { error: message } };
  }
}

/** For SuperCoins & Wallet balance tab — exposes hasSession without returning storageState JSON. */
export async function listAccountBalances(user: AuthUser) {
  const accounts = await accountsRepo.findAccounts(ownerScope(user));
  return accounts.map((a) => {
    const { password: _, passwordEnc: __, storageState: ___, ...safe } = a;
    return {
      ...safe,
      hasSession: Boolean(a.storageState),
    };
  });
}

/** Enqueue balance scrape for logged-in accounts only (optional accountIds filter, max 30). */
export async function refreshAccountBalances(user: AuthUser, body: unknown) {
  const { accountIds } = RefreshBalancesSchema.parse(body ?? {});
  const scope = ownerScope(user);

  let accounts = await accountsRepo.findLoggedInAccounts(scope);
  if (accountIds?.length) {
    const idSet = new Set(accountIds);
    accounts = accounts.filter((a) => idSet.has(a.id));
  }

  if (!accounts.length) {
    return {
      status: 200 as const,
      body: {
        queued: 0,
        message: 'No logged-in accounts found. Log in via Flipkart Accounts tab first.',
      },
    };
  }

  const batch = accounts.slice(0, 30);
  await enqueueSupercoinRefresh(
    batch.map((a) => a.id),
    user.sub,
  );

  return {
    status: 200 as const,
    body: {
      queued: batch.length,
      message: `Queued balance refresh for ${batch.length} logged-in account(s). SuperCoins & wallet update when the worker completes.`,
    },
  };
}
