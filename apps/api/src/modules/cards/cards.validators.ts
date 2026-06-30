import { z } from 'zod';

export const CardSchema = z.object({
  bank: z.string().min(1),
  cardName: z.string().min(1),
  cardType: z.string().min(1),
  cardNo: z.string().min(12),
  validThru: z.string().min(4),
  cvv: z.string().min(3),
  cardPassword: z.string().optional(),
  mobileNo: z.string().optional(),
  corpId: z.string().optional(),
  employeeId: z.string().optional(),
});

export const ImportCardsSchema = z.array(CardSchema);
