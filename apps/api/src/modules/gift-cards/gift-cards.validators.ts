import { z } from 'zod';

export const GiftCardSchema = z.object({
  giftCardNo: z.string().min(1),
  giftCardPassword: z.string().min(1),
  balance: z.coerce.number().optional().nullable(),
});

export const ImportGiftCardRowSchema = z.object({
  giftCardNo: z.string().optional(),
  giftCardPassword: z.string().optional(),
  gift_card_no: z.string().optional(),
  gift_card_password: z.string().optional(),
  password: z.string().optional(),
  balance: z.union([z.string(), z.number()]).optional(),
}).transform((r) => ({
  giftCardNo: r.giftCardNo ?? r.gift_card_no ?? '',
  giftCardPassword: r.giftCardPassword ?? r.gift_card_password ?? r.password ?? '',
  balance: r.balance != null ? Number(r.balance) : undefined,
}));

export const ImportGiftCardsSchema = z.array(ImportGiftCardRowSchema);
