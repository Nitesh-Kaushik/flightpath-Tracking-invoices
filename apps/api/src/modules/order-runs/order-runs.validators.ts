import { z } from 'zod';
import { PaymentOption } from '@flipkart/database';

function normalizeProductUrl(raw: string): string {
  let url = String(raw ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, '')
    .trim();
  const embedded = url.match(/https?:\/\/[^\s"'<>]+/i);
  if (embedded) url = embedded[0];
  if (!/^https?:\/\//i.test(url) && /^(www\.)?flipkart\.com\//i.test(url)) {
    url = `https://${url.replace(/^www\./i, 'www.')}`;
  }
  if (!/^https?:\/\//i.test(url) && /^dl\.flipkart\.com\//i.test(url)) {
    url = `https://${url}`;
  }
  return url;
}

const productUrlSchema = z
  .string()
  .min(1, 'Product URL is required')
  .transform(normalizeProductUrl)
  .refine((url) => {
    try {
      const parsed = new URL(url);
      return /^https?:$/i.test(parsed.protocol);
    } catch {
      return /^https?:\/\/(www\.)?flipkart\.com\/.+/i.test(url);
    }
  }, 'Product URL must be a valid URL (include https://)');

export const CreateOrderRunSchema = z.object({
  productUrl: productUrlSchema,
  quantity: z.number().int().min(1).default(1),
  repeatCount: z.number().int().min(1).default(1),
  totalPrice: z.number().positive(),
  accountEmails: z.array(z.string().email()).min(1),
  paymentOption: z.nativeEnum(PaymentOption),
  superCoin: z.boolean().default(false),
  superCoinOffer: z.boolean().default(false),
  applyBankOffers: z.boolean().default(false),
  bankName: z.string().optional(),
  latestDeliveryDate: z.string().datetime().optional(),
  addressFullName: z.string().min(1),
  addressMobile: z.string().min(10),
  pinCode: z.string().length(6),
  addressState: z.string().min(1),
  addressCity: z.string().min(1),
  locality: z.string().min(1),
  fullAddress: z.string().min(1),
  gstNumber: z
    .string()
    .trim()
    .min(1, 'GSTIN is required')
    .transform((v) => v.toUpperCase())
    .refine(
      (v) => /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v),
      'GSTIN invalid — use 15 chars e.g. 22AAAAA0000A1Z5',
    ),
  gstBusinessName: z.string().trim().min(1, 'Business / Legal Name is required'),
  productVariant: z.string().optional(),
  productColor: z.string().optional(),
  couponCode: z.string().optional(),
  cardId: z.string().cuid().optional(),
  giftCardId: z.string().cuid().optional(),
});

export const ImportOrderRunsSchema = z.array(z.record(z.unknown()));

export const RunBatchSchema = z.object({
  runIds: z.array(z.string().cuid()).min(1),
});

export const ManualOtpSchema = z.object({
  sessionId: z.string().cuid(),
  otp: z.string().regex(/^\d{6}$/),
});

export const BankOfferSelectSchema = z.object({
  offerIndex: z.number().int().min(0),
});
