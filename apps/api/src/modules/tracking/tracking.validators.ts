import { z } from 'zod';
import { ReturnStatus, RefundStatus } from '@flipkart/database';

export const FastTrackSchema = z.object({ flipkartOrderId: z.string().min(5) });

export const TrackingSyncPeriodSchema = z.enum(['7d', '30d', '90d', 'all']);

export const RunTrackingSyncSchema = z.object({
  accountId: z.string().min(1),
  period: TrackingSyncPeriodSchema.default('30d'),
});

export const TrackingManualOtpSchema = z.object({
  sessionId: z.string().min(1),
  otp: z.string().regex(/^\d{6}$/),
});

export const ReturnRefundSchema = z.object({
  returnStatus: z.nativeEnum(ReturnStatus).optional(),
  refundStatus: z.nativeEnum(RefundStatus).optional(),
  returnNotes: z.string().optional().nullable(),
});

export const TrackingListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(200).default(50),
}).passthrough();
