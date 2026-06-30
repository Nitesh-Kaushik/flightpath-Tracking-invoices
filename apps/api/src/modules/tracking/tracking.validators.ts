import { z } from 'zod';
import { ReturnStatus, RefundStatus } from '@flipkart/database';

export const FastTrackSchema = z.object({ flipkartOrderId: z.string().min(5) });

export const ReturnRefundSchema = z.object({
  returnStatus: z.nativeEnum(ReturnStatus).optional(),
  refundStatus: z.nativeEnum(RefundStatus).optional(),
  returnNotes: z.string().optional().nullable(),
});
