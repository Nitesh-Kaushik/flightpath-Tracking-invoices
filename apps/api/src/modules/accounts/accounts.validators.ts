/**
 * =============================================================================
 * FILE: accounts.validators.ts
 * MODULE: accounts API
 *
 * WHAT: Zod schemas — validate request bodies before service layer runs.
 *
 * IMPORTANT LIMITS (keep in sync with UI types.ts ACCOUNTS_PAGE_SIZE = 30):
 *   LoginAccountsSchema     → max 30 accountIds per POST /login
 *   RefreshBalancesSchema   → max 30 optional accountIds per refresh
 * =============================================================================
 */
import { z } from 'zod';
import { AccountType } from '@flipkart/database';
import { normalizeAccountType } from '../../shared/utils/account-type';

/** Shared field shape for create, update, and CSV import rows. */
export const AccountObjectSchema = z.object({
  email: z.string().email().transform((v) => v.trim().toLowerCase()),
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
  manualOtp: z
    .union([z.boolean(), z.string()])
    .transform((v) => v === true || v === 'true' || v === 'True' || v === '1')
    .default(false),
});

export const AccountSchema = AccountObjectSchema.refine((row) => row.manualOtp || row.password.length >= 1, {
  message: 'password required unless manual_otp is true',
  path: ['password'],
});

export const ImportAccountsSchema = z.array(AccountSchema);

/** POST /api/accounts/login — Login All / Login Selected / single row */
export const LoginAccountsSchema = z.object({
  accountIds: z.array(z.string().min(1)).min(1).max(30),
});

/** POST /api/accounts/refresh-balances — optional subset; service still caps batch at 30 */
export const RefreshBalancesSchema = z.object({
  accountIds: z.array(z.string().min(1)).max(30).optional(),
});
