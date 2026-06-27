import rateLimit from 'express-rate-limit';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@flipkart/database';
import { otpSessionManager, extractOtpFromSms } from '@flipkart/automation';

export const webhookRouter = Router();

const otpLimiter = rateLimit({
  windowMs: 60_000,
  max: 5,
  message: { error: 'Too many OTP requests for this session' },
});

const OtpWebhookSchema = z.object({
  sessionId: z.string().cuid(),
  otp: z.string().regex(/^\d{6}$/).optional(),
  smsBody: z.string().optional(),
  deviceId: z.string().min(1),
  accountEmail: z.string().email().optional(),
});

/**
 * POST /api/webhook/otp
 *
 * Receives OTP from the Android SMS listener APK.
 * Resolves the pending Playwright session and resumes checkout.
 */
webhookRouter.post('/otp', otpLimiter, async (req, res, next) => {
  try {
    const secret = req.headers['x-webhook-secret'];
    if (secret !== process.env.OTP_WEBHOOK_SECRET) {
      return res.status(401).json({ error: 'Invalid webhook secret' });
    }

    const body = OtpWebhookSchema.parse(req.body);

    let otp = body.otp;
    if (!otp && body.smsBody) {
      otp = extractOtpFromSms(body.smsBody) ?? undefined;
    }

    if (!otp) {
      return res.status(400).json({ error: 'OTP not found in payload or SMS body' });
    }

    const result = await otpSessionManager.resolveOtp({
      sessionId: body.sessionId,
      otp,
      deviceId: body.deviceId,
      accountEmail: body.accountEmail,
    });

    if (!result.success) {
      return res.status(422).json(result);
    }

    // Update APK heartbeat
    await prisma.apkSession.upsert({
      where: { deviceId: body.deviceId },
      create: {
        deviceId: body.deviceId,
        userId: (await prisma.user.findFirst())?.id ?? 'system',
        isConnected: true,
        lastHeartbeat: new Date(),
      },
      update: { isConnected: true, lastHeartbeat: new Date() },
    });

    return res.json({ success: true, message: 'OTP injected — Playwright session resumed' });
  } catch (err) {
    next(err);
  }
});

const HeartbeatSchema = z.object({
  deviceId: z.string(),
  deviceName: z.string().optional(),
  userId: z.string().optional(),
});

/**
 * POST /api/webhook/apk/heartbeat
 * APK connection status for SMS AUTO APK dashboard module.
 */
webhookRouter.post('/apk/heartbeat', async (req, res, next) => {
  try {
    const secret = req.headers['x-webhook-secret'];
    if (secret !== process.env.OTP_WEBHOOK_SECRET) {
      return res.status(401).json({ error: 'Invalid webhook secret' });
    }

    const body = HeartbeatSchema.parse(req.body);
    const user = body.userId
      ? await prisma.user.findUnique({ where: { id: body.userId } })
      : await prisma.user.findFirst();

    if (!user) return res.status(404).json({ error: 'User not found' });

    await prisma.apkSession.upsert({
      where: { deviceId: body.deviceId },
      create: {
        deviceId: body.deviceId,
        deviceName: body.deviceName,
        userId: user.id,
        isConnected: true,
        lastHeartbeat: new Date(),
      },
      update: {
        deviceName: body.deviceName,
        isConnected: true,
        lastHeartbeat: new Date(),
      },
    });

    return res.json({ connected: true });
  } catch (err) {
    next(err);
  }
});
