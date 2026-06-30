import { z } from 'zod';

export const ADMIN_PERMISSIONS = {
  dashboard: true,
  members: true,
  cards: true,
  giftCards: true,
  invoices: true,
  flipkartAccounts: true,
  couponsSuperCoins: true,
  checkout: true,
  processingOrders: true,
  tracking: true,
  invoiceOrders: true,
  smsApk: true,
  inventory: true,
  tenants: false,
} as const;

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const RefreshSchema = z.object({ refreshToken: z.string() });

export const ChangeCredentialsSchema = z.object({
  currentPassword: z.string().min(1),
  newEmail: z.string().email().optional(),
  newPassword: z.string().min(8).optional(),
  name: z.string().min(1).optional(),
}).refine((d) => d.newEmail || d.newPassword || d.name, {
  message: 'Provide new email, password, or name',
});

export const BootstrapSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1),
});
