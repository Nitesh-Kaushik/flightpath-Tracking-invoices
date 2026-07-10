import { OtpSessionStatus } from '@flipkart/database';
import { otpSessionManager } from '@flipkart/automation';
import { env } from '../../config/env';
import { SubmitManualOtpSchema } from './otp-sessions.validators';
import * as otpSessionsRepo from './otp-sessions.repository';

export function authorizePendingAccess(headers: Record<string, unknown>) {
  const secret = headers['x-webhook-secret'];
  const auth = headers.authorization;
  const hasJwt = typeof auth === 'string' && auth.startsWith('Bearer ');
  return secret === env.OTP_WEBHOOK_SECRET || hasJwt;
}

export function authorizeWebhookSecret(headers: Record<string, unknown>) {
  return headers['x-webhook-secret'] === env.OTP_WEBHOOK_SECRET;
}

export async function listPending(headers: Record<string, unknown>) {
  if (!authorizePendingAccess(headers)) {
    return { status: 401 as const, body: { error: 'Unauthorized' } };
  }
  const sessions = await otpSessionsRepo.findPendingSessions();
  return { status: 200 as const, body: { sessions } };
}

export async function subscribe(id: string, headers: Record<string, unknown>) {
  if (!authorizeWebhookSecret(headers)) {
    return { status: 401 as const, body: { error: 'Unauthorized' } };
  }
  const session = await otpSessionsRepo.findSessionById(id);
  if (!session || session.status !== OtpSessionStatus.Pending) {
    return { status: 404 as const, body: { error: 'Session not available' } };
  }
  return { status: 200 as const, body: { sessionId: session.id, accountEmail: session.accountEmail } };
}

export async function listAll() {
  const sessions = await otpSessionsRepo.findRecentSessions();
  return { status: 200 as const, body: sessions };
}

/**
 * Generic manual OTP submit — for flows without an OrderRun (e.g. Tracking sync).
 * Requires the caller to be authenticated (requireAuth on the route).
 */
export async function submitManual(id: string, body: unknown) {
  const { otp } = SubmitManualOtpSchema.parse(body);
  const session = await otpSessionsRepo.findSessionById(id);
  if (!session || session.status !== OtpSessionStatus.Pending) {
    return { status: 404 as const, body: { error: 'OTP session not found or already resolved' } };
  }
  await otpSessionManager.resolveManualOtp(id, otp);
  return { status: 200 as const, body: { success: true } };
}
