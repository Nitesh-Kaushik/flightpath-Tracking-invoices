import {
  hashPassword,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../../shared/auth/jwt';
import { loginOtpPlatform } from '../../shared/services/otp-platform';
import { isSubscriptionActive } from '../../shared/services/tenant-subscription';
import { env } from '../../config/env';
import {
  BootstrapSchema,
  ChangeCredentialsSchema,
  LoginSchema,
  RefreshSchema,
} from './auth.validators';
import * as authRepo from './auth.repository';

function formatUserResponse(user: {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: { id: string }[];
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    permissions: user.permissions[0] ?? null,
  };
}

export async function login(body: unknown) {
  const { email, password } = LoginSchema.parse(body);
  let user = await authRepo.findUserByEmail(email);

  let otpPlatformLogin = false;

  if (user?.isActive) {
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      const otpSession = await loginOtpPlatform(email, password);
      if (!otpSession) {
        return { status: 401 as const, body: { error: 'Invalid credentials' } };
      }
      user = await authRepo.ensureFlipkartAdminFromOtpLogin(email, password, otpSession.user.name);
      if (!user) {
        return { status: 401 as const, body: { error: 'Invalid credentials' } };
      }
      otpPlatformLogin = true;
    }
  } else {
    const otpSession = await loginOtpPlatform(email, password);
    if (!otpSession) {
      return { status: 401 as const, body: { error: 'Invalid credentials' } };
    }
    user = await authRepo.ensureFlipkartAdminFromOtpLogin(
      email,
      password,
      otpSession.user.name,
    );
    if (!user) {
      return { status: 401 as const, body: { error: 'Invalid credentials' } };
    }
    otpPlatformLogin = true;
  }

  if (user.tenantId && user.role !== 'SUPER_ADMIN') {
    const tenant = await authRepo.findTenantById(user.tenantId);
    if (!tenant || !isSubscriptionActive(tenant)) {
      return {
        status: 403 as const,
        body: {
          error: 'Tenant subscription has expired. Contact your platform administrator to renew.',
        },
      };
    }
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  return {
    status: 200 as const,
    body: {
      accessToken,
      refreshToken,
      otpPlatformLogin,
      user: formatUserResponse(user),
    },
  };
}

export async function refresh(body: unknown) {
  try {
    const { refreshToken } = RefreshSchema.parse(body);
    const payload = verifyRefreshToken(refreshToken);

    const user = await authRepo.findUserById(payload.sub);

    if (!user || !user.isActive) {
      return { status: 401 as const, body: { error: 'User not found' } };
    }

    return {
      status: 200 as const,
      body: {
        accessToken: signAccessToken(user),
        refreshToken: signRefreshToken(user),
      },
    };
  } catch {
    return { status: 401 as const, body: { error: 'Invalid refresh token' } };
  }
}

export async function getMe(userId: string) {
  const user = await authRepo.findUserById(userId);
  if (!user) return { status: 404 as const, body: { error: 'Not found' } };
  const { passwordHash: _, ...safe } = user;
  return { status: 200 as const, body: { ...safe, permissions: user.permissions[0] ?? null } };
}

export async function changeCredentials(userId: string, body: unknown) {
  const data = ChangeCredentialsSchema.parse(body);
  const user = await authRepo.findUserById(userId);
  if (!user || !user.isActive) {
    return { status: 404 as const, body: { error: 'User not found' } };
  }

  const valid = await verifyPassword(data.currentPassword, user.passwordHash);
  if (!valid) {
    return { status: 403 as const, body: { error: 'Current password is incorrect' } };
  }

  if (data.newEmail && data.newEmail !== user.email) {
    const taken = await authRepo.findUserByEmailExcluding(data.newEmail);
    if (taken) {
      return { status: 409 as const, body: { error: 'Email already in use' } };
    }
  }

  const updated = await authRepo.updateUserCredentials(user.id, {
    ...(data.newEmail ? { email: data.newEmail } : {}),
    ...(data.name ? { name: data.name } : {}),
    ...(data.newPassword ? { passwordHash: await hashPassword(data.newPassword) } : {}),
  });

  const accessToken = signAccessToken(updated);
  const refreshToken = signRefreshToken(updated);

  return {
    status: 200 as const,
    body: {
      message: 'Credentials updated',
      accessToken,
      refreshToken,
      user: formatUserResponse(updated),
    },
  };
}

export async function bootstrap(body: unknown) {
  if (env.NODE_ENV === 'production' && !env.ALLOW_BOOTSTRAP) {
    return { status: 403 as const, body: { error: 'Bootstrap disabled in production' } };
  }

  const count = await authRepo.countUsers();
  if (count > 0) {
    return { status: 409 as const, body: { error: 'Admin already exists' } };
  }

  const { email, password, name } = BootstrapSchema.parse(body);

  const user = await authRepo.createBootstrapAdmin({
    email,
    name,
    passwordHash: await hashPassword(password),
  });

  return {
    status: 201 as const,
    body: {
      message: 'Admin created',
      accessToken: signAccessToken(user),
      refreshToken: signRefreshToken(user),
      user,
    },
  };
}
