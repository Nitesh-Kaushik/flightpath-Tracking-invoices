import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@flipkart/database';
import {
  hashPassword,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../lib/auth';
import { requireAuth } from '../middleware/auth';
import { loginOtpPlatform } from '../lib/otp-platform';
import { isSubscriptionActive } from '../lib/tenant-subscription';

export const authRouter = Router();

const ADMIN_PERMISSIONS = {
  dashboard: true,
  members: true,
  cards: true,
  giftCards: true,
  invoices: true,
  flipkartAccounts: true,
  couponsSuperCoins: true,
  checkout: true,
  processingOrders: true,
  tracking: true,
  invoiceOrders: true,
  smsApk: true,
  inventory: true,
  tenants: false,
} as const;

async function ensureFlipkartAdminFromOtpLogin(
  email: string,
  password: string,
  name?: string,
) {
  const existing = await prisma.user.findUnique({
    where: { email },
    include: { permissions: true },
  });

  if (existing) {
    if (!existing.isActive) return null;
    const passwordHash = await hashPassword(password);
    const user =
      existing.role === 'ADMIN' || existing.role === 'SUPER_ADMIN'
        ? existing
        : await prisma.user.update({
            where: { id: existing.id },
            data: { role: 'ADMIN' },
            include: { permissions: true },
          });
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, name: name || user.name },
    });
    if (!user.permissions.length) {
      await prisma.memberPermission.create({
        data: { userId: user.id, ...ADMIN_PERMISSIONS },
      });
    }
    return prisma.user.findUnique({
      where: { id: user.id },
      include: { permissions: true },
    });
  }

  return prisma.user.create({
    data: {
      email,
      name: name || 'OTP Platform Admin',
      passwordHash: await hashPassword(password),
      role: 'ADMIN',
      permissions: { create: { ...ADMIN_PERMISSIONS } },
    },
    include: { permissions: true },
  });
}

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const { email, password } = LoginSchema.parse(req.body);
    let user = await prisma.user.findUnique({
      where: { email },
      include: { permissions: true },
    });

    let otpPlatformLogin = false;

    if (user?.isActive) {
      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        const otpSession = await loginOtpPlatform(email, password);
        if (!otpSession) {
          return res.status(401).json({ error: 'Invalid credentials' });
        }
        user = await ensureFlipkartAdminFromOtpLogin(email, password, otpSession.user.name);
        if (!user) {
          return res.status(401).json({ error: 'Invalid credentials' });
        }
        otpPlatformLogin = true;
      }
    } else {
      const otpSession = await loginOtpPlatform(email, password);
      if (!otpSession) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      user = await ensureFlipkartAdminFromOtpLogin(
        email,
        password,
        otpSession.user.name,
      );
      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      otpPlatformLogin = true;
    }

    if (user.tenantId && user.role !== 'SUPER_ADMIN') {
      const tenant = await prisma.tenant.findUnique({ where: { id: user.tenantId } });
      if (!tenant || !isSubscriptionActive(tenant)) {
        return res.status(403).json({
          error: 'Tenant subscription has expired. Contact your platform administrator to renew.',
        });
      }
    }

    const accessToken = signAccessToken(user);
    const refreshToken = signRefreshToken(user);

    return res.json({
      accessToken,
      refreshToken,
      otpPlatformLogin,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        permissions: user.permissions[0] ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = z.object({ refreshToken: z.string() }).parse(req.body);
    const payload = verifyRefreshToken(refreshToken);

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { permissions: true },
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'User not found' });
    }

    return res.json({
      accessToken: signAccessToken(user),
      refreshToken: signRefreshToken(user),
    });
  } catch (err) {
    res.status(401).json({ error: 'Invalid refresh token' });
  }
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.sub },
    include: { permissions: true },
  });
  if (!user) return res.status(404).json({ error: 'Not found' });
  const { passwordHash: _, ...safe } = user;
  res.json({ ...safe, permissions: user.permissions[0] ?? null });
});

const ChangeCredentialsSchema = z.object({
  currentPassword: z.string().min(1),
  newEmail: z.string().email().optional(),
  newPassword: z.string().min(8).optional(),
  name: z.string().min(1).optional(),
}).refine((d) => d.newEmail || d.newPassword || d.name, {
  message: 'Provide new email, password, or name',
});

authRouter.patch('/credentials', requireAuth, async (req, res, next) => {
  try {
    const data = ChangeCredentialsSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { id: req.user!.sub },
      include: { permissions: true },
    });
    if (!user || !user.isActive) {
      return res.status(404).json({ error: 'User not found' });
    }

    const valid = await verifyPassword(data.currentPassword, user.passwordHash);
    if (!valid) {
      return res.status(403).json({ error: 'Current password is incorrect' });
    }

    if (data.newEmail && data.newEmail !== user.email) {
      const taken = await prisma.user.findUnique({ where: { email: data.newEmail } });
      if (taken) {
        return res.status(409).json({ error: 'Email already in use' });
      }
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(data.newEmail ? { email: data.newEmail } : {}),
        ...(data.name ? { name: data.name } : {}),
        ...(data.newPassword ? { passwordHash: await hashPassword(data.newPassword) } : {}),
      },
      include: { permissions: true },
    });

    const accessToken = signAccessToken(updated);
    const refreshToken = signRefreshToken(updated);

    return res.json({
      message: 'Credentials updated',
      accessToken,
      refreshToken,
      user: {
        id: updated.id,
        email: updated.email,
        name: updated.name,
        role: updated.role,
        permissions: updated.permissions[0] ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Bootstrap: create first admin if none exists (dev only)
authRouter.post('/bootstrap', async (req, res, next) => {
  try {
    if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_BOOTSTRAP) {
      return res.status(403).json({ error: 'Bootstrap disabled in production' });
    }

    const count = await prisma.user.count();
    if (count > 0) {
      return res.status(409).json({ error: 'Admin already exists' });
    }

    const { email, password, name } = z
      .object({
        email: z.string().email(),
        password: z.string().min(8),
        name: z.string().min(1),
      })
      .parse(req.body);

    const user = await prisma.user.create({
      data: {
        email,
        name,
        passwordHash: await hashPassword(password),
        role: 'SUPER_ADMIN',
        permissions: {
          create: { ...ADMIN_PERMISSIONS },
        },
      },
      include: { permissions: true },
    });

    return res.status(201).json({
      message: 'Admin created',
      accessToken: signAccessToken(user),
      refreshToken: signRefreshToken(user),
      user,
    });
  } catch (err) {
    next(err);
  }
});
