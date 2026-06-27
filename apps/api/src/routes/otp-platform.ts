import { Router } from 'express';
import { requireAuth, requirePermission } from '../middleware/auth';
import { isOtpPlatformConfigured, otpPlatformFetch } from '../lib/otp-platform';

export const otpPlatformRouter = Router();

otpPlatformRouter.use(requireAuth, requirePermission('smsApk'));

otpPlatformRouter.get('/status', (_req, res) => {
  res.json({
    configured: isOtpPlatformConfigured(),
    url: process.env.OTP_PLATFORM_URL?.replace(/\/$/, '') ?? null,
    adminWebPath: '/admin.html',
  });
});

otpPlatformRouter.get('/config', async (_req, res, next) => {
  try {
    if (!isOtpPlatformConfigured()) {
      return res.status(503).json({ error: 'OTP platform not configured (set OTP_PLATFORM_URL and admin credentials)' });
    }
    const config = await otpPlatformFetch('/api/admin/config');
    res.json(config);
  } catch (err) {
    next(err);
  }
});

otpPlatformRouter.get('/users', async (req, res, next) => {
  try {
    if (!isOtpPlatformConfigured()) {
      return res.status(503).json({ error: 'OTP platform not configured' });
    }
    const qs = new URLSearchParams();
    if (typeof req.query.search === 'string') qs.set('search', req.query.search);
    if (typeof req.query.status === 'string') qs.set('status', req.query.status);
    const suffix = qs.toString() ? `?${qs}` : '';
    const data = await otpPlatformFetch<{ users: unknown[]; total: number }>(`/api/users${suffix}`);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

otpPlatformRouter.get('/users/:id/otp-info', async (req, res, next) => {
  try {
    if (!isOtpPlatformConfigured()) {
      return res.status(503).json({ error: 'OTP platform not configured' });
    }
    const info = await otpPlatformFetch(`/api/admin/user-otp-info/${req.params.id}`);
    res.json(info);
  } catch (err) {
    next(err);
  }
});
