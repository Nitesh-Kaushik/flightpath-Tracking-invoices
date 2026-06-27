import { Router } from 'express';
import { z } from 'zod';
import { AccountType, prisma } from '@flipkart/database';
import { requireAuth, requirePermission } from '../middleware/auth';
import { paramId } from '../lib/params';
import { sendExcel } from '../lib/export';
import { isOtpPlatformConfigured, otpPlatformFetch } from '../lib/otp-platform';
import { normalizeAccountType } from '../lib/account-type';
import { assignOwnerId, ownerScope, isElevated } from '../lib/rbac';
import { assertOwnsRecord } from '../lib/ownership';
import { encryptAccountPassword } from '@flipkart/automation';

export const accountsRouter = Router();
accountsRouter.use(requireAuth);

const AccountObjectSchema = z.object({
  email: z.string().email(),
  domainEmail: z.string().email().optional().nullable(),
  gmail: z.string().email().optional().nullable(),
  mobile: z.string().optional().nullable(),
  otpKey: z.string().optional().nullable(),
  password: z.string().default(''),
  accountType: z
    .union([z.nativeEnum(AccountType), z.string()])
    .transform((v) => (typeof v === 'string' ? normalizeAccountType(v) : v)),
  url: z.string().url().default('https://www.flipkart.com'),
  proxyUrl: z.string().url().optional().nullable(),
  superCoinBalance: z.coerce.number().int().min(0).optional().nullable(),
  manualOtp: z
    .union([z.boolean(), z.string()])
    .transform((v) => v === true || v === 'true' || v === 'True' || v === '1')
    .default(false),
});

const AccountSchema = AccountObjectSchema.refine((row) => row.manualOtp || row.password.length >= 1, {
  message: 'password required unless manual_otp is true',
  path: ['password'],
});

function stripSecrets<T extends { password?: string; passwordEnc?: string | null }>(row: T) {
  const { password: _, passwordEnc: __, ...safe } = row;
  return safe;
}

function withEncryptedPassword<T extends { password?: string }>(row: T) {
  const { password, ...rest } = row;
  if (!password || password === '***') return rest;
  return { ...rest, password: '', passwordEnc: encryptAccountPassword(password) };
}

accountsRouter.get('/', requirePermission('flipkartAccounts'), async (req, res, next) => {
  try {
    const accounts = await prisma.account.findMany({
      where: ownerScope(req.user!),
      orderBy: { updatedAt: 'desc' },
    });
    res.json(accounts.map(stripSecrets));
  } catch (err) {
    next(err);
  }
});

accountsRouter.get('/export', requirePermission('flipkartAccounts'), async (req, res, next) => {
  try {
    const accounts = await prisma.account.findMany({
      where: ownerScope(req.user!),
      orderBy: { email: 'asc' },
    });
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
  } catch (err) {
    next(err);
  }
});

accountsRouter.post('/', requirePermission('flipkartAccounts'), async (req, res, next) => {
  try {
    const data = AccountSchema.parse(req.body);
    const account = await prisma.account.create({
      data: { ...withEncryptedPassword(data), ownerId: assignOwnerId(req.user!) },
    });
    res.status(201).json(stripSecrets(account));
  } catch (err) {
    next(err);
  }
});

accountsRouter.patch('/:id', requirePermission('flipkartAccounts'), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (!(await assertOwnsRecord(req.user!, 'account', id, res))) return;
    const data = AccountObjectSchema.partial().parse(req.body);
    const update = data.password ? withEncryptedPassword(data as { password: string }) : data;
    const account = await prisma.account.update({ where: { id }, data: update });
    res.json(stripSecrets(account));
  } catch (err) {
    next(err);
  }
});

accountsRouter.delete('/:id', requirePermission('flipkartAccounts'), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (!(await assertOwnsRecord(req.user!, 'account', id, res))) return;
    await prisma.account.delete({ where: { id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

accountsRouter.post('/import', requirePermission('flipkartAccounts'), async (req, res, next) => {
  try {
    const rows = z.array(AccountSchema).parse(req.body);
    const ownerId = assignOwnerId(req.user!);
    const scope = ownerScope(req.user!);
    let imported = 0;

    for (const row of rows) {
      const existing = await prisma.account.findUnique({ where: { email: row.email } });
      if (existing && scope.ownerId && existing.ownerId !== scope.ownerId) continue;

      const { superCoinBalance, password, ...rest } = row;
      const data = {
        ...withEncryptedPassword({ ...rest, password: password ?? '' }),
        ...(superCoinBalance != null ? { superCoinBalance, superCoinUpdatedAt: new Date() } : {}),
      };

      await prisma.account.upsert({
        where: { email: row.email },
        create: { ...data, ownerId },
        update: data,
      });
      imported++;
    }
    res.json({ imported });
  } catch (err) {
    next(err);
  }
});

accountsRouter.post('/sync-otp-keys', requirePermission('flipkartAccounts'), async (req, res, next) => {
  try {
    if (!isOtpPlatformConfigured()) {
      return res.status(503).json({ error: 'OTP platform not configured (set OTP_PLATFORM_URL in .env)' });
    }
    const data = await otpPlatformFetch<{ users: { email?: string; phone?: string; otp_key?: string }[] }>(
      '/api/users',
    );
    let updated = 0;
    for (const u of data.users ?? []) {
      if (!u.email || !u.otp_key) continue;
      const acc = await prisma.account.findFirst({
        where: { email: u.email.toLowerCase(), ...ownerScope(req.user!) },
      });
      if (!acc) continue;
      await prisma.account.update({
        where: { id: acc.id },
        data: {
          otpKey: u.otp_key,
          ...(u.phone ? { mobile: u.phone } : {}),
        },
      });
      updated++;
    }
    res.json({ updated, total: data.users?.length ?? 0 });
  } catch (err) {
    next(err);
  }
});
