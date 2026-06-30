import { prisma } from '@flipkart/database';
import { hashPassword } from '../../shared/auth/jwt';
import { ADMIN_PERMISSIONS } from './auth.validators';

export async function findUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email },
    include: { permissions: true },
  });
}

export async function findUserById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    include: { permissions: true },
  });
}

export async function findTenantById(id: string) {
  return prisma.tenant.findUnique({ where: { id } });
}

export async function countUsers() {
  return prisma.user.count();
}

export async function ensureFlipkartAdminFromOtpLogin(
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

export async function updateUserCredentials(
  userId: string,
  data: { email?: string; name?: string; passwordHash?: string },
) {
  return prisma.user.update({
    where: { id: userId },
    data,
    include: { permissions: true },
  });
}

export async function findUserByEmailExcluding(email: string) {
  return prisma.user.findUnique({ where: { email } });
}

export async function createBootstrapAdmin(data: {
  email: string;
  name: string;
  passwordHash: string;
}) {
  return prisma.user.create({
    data: {
      email: data.email,
      name: data.name,
      passwordHash: data.passwordHash,
      role: 'SUPER_ADMIN',
      permissions: {
        create: { ...ADMIN_PERMISSIONS },
      },
    },
    include: { permissions: true },
  });
}
