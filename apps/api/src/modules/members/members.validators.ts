import { z } from 'zod';

export const PermissionsSchema = z.object({
  dashboard: z.boolean().optional(),
  members: z.boolean().optional(),
  cards: z.boolean().optional(),
  giftCards: z.boolean().optional(),
  invoices: z.boolean().optional(),
  flipkartAccounts: z.boolean().optional(),
  couponsSuperCoins: z.boolean().optional(),
  checkout: z.boolean().optional(),
  processingOrders: z.boolean().optional(),
  tracking: z.boolean().optional(),
  invoiceOrders: z.boolean().optional(),
  smsApk: z.boolean().optional(),
  inventory: z.boolean().optional(),
  tenants: z.boolean().optional(),
});

export const CreateMemberSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  password: z.string().min(8),
  role: z.enum(['MEMBER', 'ADMIN']).default('MEMBER'),
  permissions: PermissionsSchema.default({}),
});

export const UpdateMemberSchema = z.object({
  name: z.string().min(1).optional(),
  email: z.string().email().optional(),
  password: z.string().min(8).optional(),
  role: z.enum(['MEMBER', 'ADMIN']).optional(),
});
