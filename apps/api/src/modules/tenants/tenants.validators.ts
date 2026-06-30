import { z } from 'zod';

export const TenantSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(2).regex(/^[a-z0-9-]+$/),
  billingEmail: z.string().email().optional().nullable(),
  isActive: z.boolean().optional(),
  subscriptionMonths: z.coerce.number().int().min(1).max(120).optional(),
  subscriptionStartsAt: z.coerce.date().optional(),
});

export const RenewSchema = z.coerce.number().int().min(1).max(120);
