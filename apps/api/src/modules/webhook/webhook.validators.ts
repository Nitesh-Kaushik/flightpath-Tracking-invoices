import rateLimit from 'express-rate-limit';
import { z } from 'zod';

export const otpLimiter = rateLimit({
  windowMs: 60_000,
  max: 5,
  message: { error: 'Too many OTP requests for this session' },
});

export const OtpWebhookSchema = z.object({
  sessionId: z.string().cuid(),
  otp: z.string().regex(/^\d{6}$/).optional(),
  smsBody: z.string().optional(),
  deviceId: z.string().min(1),
  accountEmail: z.string().email().optional(),
});

export const HeartbeatSchema = z.object({
  deviceId: z.string(),
  deviceName: z.string().optional(),
  userId: z.string().optional(),
});
