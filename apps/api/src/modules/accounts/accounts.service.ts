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
import { AccountObjectSchema, AccountFieldsSchema, AccountSchema, ImportAccountsSchema, LoginAccountsSchema, RefreshBalancesSchema } from './accounts.validators';
import { resolveAccountType, normalizeAccountEmailFields } from '../../shared/utils/account-type';
import * as accountsRepo from './accounts.repository';
import * as desktopService from '../desktop/desktop.service';

function stripSecrets<T extends { password?: string; passwordEnc?: string | null }>(row: T) {
  const { password: _, passwordEnc: __, ...safe } = row;
  return safe;
}

function withEncryptedPassword<T extends { password?: string }>(row: T) {
  const { password, ...rest } = row;
  if (!password || password === '***') return rest;
  return { ...rest, password: '', passwordEnc: encryptAccountPassword(password) };
}

/**
 * Once per API process: fix Type column + misfiled domainEmail/gmail helpers
 * (domain addresses stuck under Gmail, etc.).
 */
const reclassifiedScopes = new Set<string>();

async function reclassifyAccountTypesOnce(user: AuthUser) {
  const scope = ownerScope(user);
  const key = scope.ownerId ?? `role:${user.role}`;
  if (reclassifiedScopes.has(key)) return;
  reclassifiedScopes.add(key);

  const accounts = await accountsRepo.findAccounts(scope);
  for (const a of accounts) {
    const fields = normalizeAccountEmailFields({
      email: a.email,
      domainEmail: a.domainEmail,
      gmail: a.gmail,
    });
    const nextType = resolveAccountType({
      accountType: a.accountType,
      email: fields.email,
      domainEmail: fields.domainEmail,
      gmail: fields.gmail,
      url: a.url,
    });
    const patch: Record<string, unknown> = {};
    if (nextType !== a.accountType) patch.accountType = nextType;
    if ((a.domainEmail ?? null) !== fields.domainEmail) patch.domainEmail = fields.domainEmail;
    if ((a.gmail ?? null) !== fields.gmail) patch.gmail = fields.gmail;
    if (Object.keys(patch).length) {
      await accountsRepo.updateAccount(a.id, patch);
    }
  }
}

export async function listAccounts(user: AuthUser) {
  await reclassifyAccountTypesOnce(user);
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
  const fields = normalizeAccountEmailFields({
    email: data.email,
    domainEmail: data.domainEmail,
    gmail: data.gmail,
  });
  const email = fields.email;
  const scope = ownerScope(user);
  const existing = await accountsRepo.findAccountByEmail(email);

  if (existing && scope.ownerId && existing.ownerId !== scope.ownerId) {
    return {
      status: 409 as const,
      body: { error: `An account with email ${email} already exists` },
    };
  }

  const payload = withEncryptedPassword({
    ...data,
    email,
    domainEmail: fields.domainEmail,
    gmail: fields.gmail,
    accountType: resolveAccountType({
      accountType: data.accountType,
      email,
      domainEmail: fields.domainEmail,
      gmail: fields.gmail,
      url: data.url,
    }),
  });
  const account = await accountsRepo.upsertAccount(
    email,
    { ...payload, ownerId: assignOwnerId(user) },
    payload,
  );

  return {
    status: existing ? (200 as const) : (201 as const),
    body: stripSecrets(account),
  };
}

export async function updateAccount(user: AuthUser, id: string, body: unknown, res: Response) {
  if (!(await assertOwnsRecord(user, 'account', id, res))) return null;
  const data = AccountFieldsSchema.partial().parse(body);
  const update: Record<string, unknown> = data.password
    ? withEncryptedPassword(data as { password: string })
    : { ...data };

  if (
    data.accountType !== undefined ||
    data.email !== undefined ||
    data.domainEmail !== undefined ||
    data.gmail !== undefined ||
    data.url !== undefined
  ) {
    const existing = await accountsRepo.findAccountsByIds([id], {});
    const current = existing[0];
    const fields = normalizeAccountEmailFields({
      email: data.email ?? current?.email,
      domainEmail: data.domainEmail !== undefined ? data.domainEmail : current?.domainEmail,
      gmail: data.gmail !== undefined ? data.gmail : current?.gmail,
    });
    update.email = fields.email;
    update.domainEmail = fields.domainEmail;
    update.gmail = fields.gmail;
    update.accountType = resolveAccountType({
      accountType: data.accountType ?? current?.accountType,
      email: fields.email,
      domainEmail: fields.domainEmail,
      gmail: fields.gmail,
      url: data.url ?? current?.url,
    });
  }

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
flipkart1@gmail.com,,,+919876543210,,YourPassword123,gmail,https://www.flipkart.com,,false
flipkart2@example.com,,backup@gmail.com,,,YourPassword123,gmail_redirect,https://www.flipkart.com,,false
user@mycustomdomain.com,,,,,admin123,domain_main,https://www.flipkart.com,,false
shop@rediffmail.com,,,,,admin123,rediff,https://mail.rediff.com,,false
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
    const ids = accounts.map((a) => a.id);

    // Production (and LOGIN_EXECUTION=agent): queue for local desktop agent → Chrome on operator PC.
    // Development default: run Playwright on this API process (PULL-AND-RUN).
    if (!desktopService.shouldRunLoginOnServer()) {
      const job = await desktopService.enqueueLoginJob(user, ids);
      return {
        status: 200 as const,
        body: {
          message:
            `Login queued for your local FlipkartSuite agent (${ids.length} account(s), job ${job.id}). ` +
            `Keep the desktop EXE/agent running on your PC — Chrome will open there. ` +
            `Data stays on the server. Refresh Accounts in 1–2 minutes.`,
          started: ids.length,
          mode: 'agent',
          jobId: job.id,
          missing: missing.length ? missing : undefined,
        },
      };
    }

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
          `Login started for ${accounts.length} account(s) on this API machine (LOGIN_EXECUTION=server). ` +
          `Refresh this page in 1–2 minutes and check Status / Last Login / SuperCoins.`,
        started: accounts.length,
        mode: 'server',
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

  if (!desktopService.shouldRunAutomationOnServer()) {
    const job = await desktopService.enqueueDesktopJob(user, {
      action: 'REFRESH_BALANCES',
      accountIds: batch.map((a) => a.id),
    });
    return {
      status: 200 as const,
      body: {
        queued: batch.length,
        mode: 'agent',
        jobId: job.id,
        message:
          `Balance refresh queued for local agent (${batch.length} account(s)). ` +
          `Chrome opens on your PC; SuperCoin/Wallet sync to the server.`,
      },
    };
  }

  await enqueueSupercoinRefresh(
    batch.map((a) => a.id),
    user.sub,
  );

  return {
    status: 200 as const,
    body: {
      queued: batch.length,
      mode: 'server',
      message: `Queued balance refresh for ${batch.length} logged-in account(s). SuperCoins & wallet update when the worker completes.`,
    },
  };
}
