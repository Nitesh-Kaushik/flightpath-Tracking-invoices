import { extractOtpFromSms, otpSessionManager } from '@flipkart/automation';
import { env } from '../../config/env';
import { OtpWebhookSchema, HeartbeatSchema } from './webhook.validators';
import * as webhookRepo from './webhook.repository';

function validateWebhookSecret(secret: unknown) {
  return secret === env.OTP_WEBHOOK_SECRET;
}

export async function handleOtpWebhook(headers: Record<string, unknown>, body: unknown) {
  if (!validateWebhookSecret(headers['x-webhook-secret'])) {
    return { status: 401 as const, body: { error: 'Invalid webhook secret' } };
  }

  const parsed = OtpWebhookSchema.parse(body);

  let otp = parsed.otp;
  if (!otp && parsed.smsBody) {
    otp = extractOtpFromSms(parsed.smsBody) ?? undefined;
  }

  if (!otp) {
    return { status: 400 as const, body: { error: 'OTP not found in payload or SMS body' } };
  }

  const result = await otpSessionManager.resolveOtp({
    sessionId: parsed.sessionId,
    otp,
    deviceId: parsed.deviceId,
    accountEmail: parsed.accountEmail,
  });

  if (!result.success) {
    return { status: 422 as const, body: result };
  }

  await webhookRepo.upsertApkHeartbeat(
    parsed.deviceId,
    (await webhookRepo.findFirstUser())?.id ?? 'system',
  );

  return { status: 200 as const, body: { success: true, message: 'OTP injected — Playwright session resumed' } };
}

export async function handleApkHeartbeat(headers: Record<string, unknown>, body: unknown) {
  if (!validateWebhookSecret(headers['x-webhook-secret'])) {
    return { status: 401 as const, body: { error: 'Invalid webhook secret' } };
  }

  const parsed = HeartbeatSchema.parse(body);
  const user = parsed.userId
    ? await webhookRepo.findUserById(parsed.userId)
    : await webhookRepo.findFirstUser();

  if (!user) return { status: 404 as const, body: { error: 'User not found' } };

  await webhookRepo.upsertApkSession(parsed.deviceId, {
    deviceName: parsed.deviceName,
    userId: user.id,
    isConnected: true,
    lastHeartbeat: new Date(),
  });

  return { status: 200 as const, body: { connected: true } };
}
