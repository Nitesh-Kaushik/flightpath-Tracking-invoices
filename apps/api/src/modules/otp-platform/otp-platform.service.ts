import { env } from '../../config/env';
import { isOtpPlatformConfigured, otpPlatformFetch } from '../../shared/services/otp-platform';

export function getStatus() {
  return {
    configured: isOtpPlatformConfigured(),
    url: env.OTP_PLATFORM_URL?.replace(/\/$/, '') ?? null,
    adminWebPath: '/admin.html',
  };
}

export async function getConfig() {
  if (!isOtpPlatformConfigured()) {
    return { status: 503 as const, body: { error: 'OTP platform not configured (set OTP_PLATFORM_URL and admin credentials)' } };
  }
  const config = await otpPlatformFetch('/api/admin/config');
  return { status: 200 as const, body: config };
}

export async function listUsers(query: Record<string, unknown>) {
  if (!isOtpPlatformConfigured()) {
    return { status: 503 as const, body: { error: 'OTP platform not configured' } };
  }
  const qs = new URLSearchParams();
  if (typeof query.search === 'string') qs.set('search', query.search);
  if (typeof query.status === 'string') qs.set('status', query.status);
  const suffix = qs.toString() ? `?${qs}` : '';
  const data = await otpPlatformFetch<{ users: unknown[]; total: number }>(`/api/users${suffix}`);
  return { status: 200 as const, body: data };
}

export async function getUserOtpInfo(id: string) {
  if (!isOtpPlatformConfigured()) {
    return { status: 503 as const, body: { error: 'OTP platform not configured' } };
  }
  const info = await otpPlatformFetch(`/api/admin/user-otp-info/${id}`);
  return { status: 200 as const, body: info };
}
