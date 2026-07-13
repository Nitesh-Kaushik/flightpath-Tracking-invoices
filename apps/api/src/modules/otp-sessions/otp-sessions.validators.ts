import { z } from 'zod';

export const SubscribeParamsSchema = z.object({ id: z.string() });

/** Body for POST /:id/manual — used by Tracking sync (no orderRunId) and any other manual-OTP flow. */
export const SubmitManualOtpSchema = z.object({
  otp: z.string().regex(/^\d{6}$/),
});
