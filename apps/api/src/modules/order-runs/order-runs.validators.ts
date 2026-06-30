import { z } from 'zod';
import { PaymentOption } from '@flipkart/database';

export const CreateOrderRunSchema = z.object({
  productUrl: z.string().url(),
  quantity: z.number().int().min(1).default(1),
  repeatCount: z.number().int().min(1).default(1),
  totalPrice: z.number().positive(),
  accountEmails: z.array(z.string().email()).min(1),
  paymentOption: z.nativeEnum(PaymentOption),
  superCoin: z.boolean().default(false),
  superCoinOffer: z.boolean().default(false),
  latestDeliveryDate: z.string().datetime().optional(),
  addressFullName: z.string().min(1),
  addressMobile: z.string().min(10),
  pinCode: z.string().length(6),
  locality: z.string().min(1),
  fullAddress: z.string().min(1),
  cardId: z.string().cuid().optional(),
  giftCardId: z.string().cuid().optional(),
});

export const ManualOtpSchema = z.object({
  sessionId: z.string().cuid(),
  otp: z.string().regex(/^\d{6}$/),
});
