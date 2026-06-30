import { z } from 'zod';

export const CouponSchema = z.object({
  coupon: z.string().min(1),
  account: z.string().email().optional(),
  accountId: z.string().cuid().optional(),
});

export const ImportCouponsSchema = z.array(z.object({ coupon: z.string(), account: z.string().email() }));
