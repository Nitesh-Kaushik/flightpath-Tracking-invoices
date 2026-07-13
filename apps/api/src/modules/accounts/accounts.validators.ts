/**
 * =============================================================================
 * FILE: accounts.validators.ts
 * MODULE: accounts API
 *
 * accountType resolved via resolveAccountType (Gmail | Gmail Redirect | Domain Main | Rediff)
 * =============================================================================
 */
import { z } from 'zod';
import { AccountType } from '@flipkart/database';
import { resolveAccountType, normalizeAccountEmailFields } from '../../shared/utils/account-type';

/** Raw fields before accountType inference (used for PATCH partial too). */
export const AccountFieldsSchema = z.object({
  email: z.string().email().transform((v) => v.trim().toLowerCase()),
  domainEmail: z.string().email().optional().nullable(),
  gmail: z.string().email().optional().nullable(),
  mobile: z.string().optional().nullable(),
  otpKey: z.string().optional().nullable(),
  password: z.string().default(''),
  accountType: z.union([z.nativeEnum(AccountType), z.string()]).optional().nullable(),
  url: z.string().url().default('https://www.flipkart.com'),
  proxyUrl: z.string().url().optional().nullable(),
  manualOtp: z
    .union([z.boolean(), z.string()])
    .transform((v) => v === true || v === 'true' || v === 'True' || v === '1')
    .default(false),
});

/** Shared field shape for create and CSV import — normalizes helpers + infers Type. */
export const AccountObjectSchema = AccountFieldsSchema.transform((row) => {
  const fields = normalizeAccountEmailFields({
    email: row.email,
    domainEmail: row.domainEmail,
    gmail: row.gmail,
  });
  return {
    ...row,
    email: fields.email,
    domainEmail: fields.domainEmail,
    gmail: fields.gmail,
    accountType: resolveAccountType({
      accountType: row.accountType,
      email: fields.email,
      domainEmail: fields.domainEmail,
      gmail: fields.gmail,
      url: row.url,
    }),
  };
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

/** POST /api/accounts/refresh-balances — optional subset; server still caps at 30 */
export const RefreshBalancesSchema = z.object({
  accountIds: z.array(z.string().min(1)).max(30).optional(),
});
