import type { Response } from 'express';
import type { AuthUser } from '../../shared/auth/jwt';
import { encryptAccountPassword } from '@flipkart/automation';
import { sendExcel } from '../../shared/utils/export';
import { assignOwnerId, ownerScope } from '../../shared/services/rbac';
import { assertOwnsRecord } from '../../shared/services/ownership';
import { isOtpPlatformConfigured, otpPlatformFetch } from '../../shared/services/otp-platform';
import { AccountObjectSchema, AccountSchema, ImportAccountsSchema } from './accounts.validators';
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
      super_coin_balance: a.superCoinBalance ?? 0,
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

    const { superCoinBalance, password, ...rest } = row;
    const data = {
      ...withEncryptedPassword({ ...rest, password: password ?? '' }),
      ...(superCoinBalance != null ? { superCoinBalance, superCoinUpdatedAt: new Date() } : {}),
    };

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
