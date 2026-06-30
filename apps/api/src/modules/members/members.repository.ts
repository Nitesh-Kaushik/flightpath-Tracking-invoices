import { prisma } from '@flipkart/database';
import type { UserRole } from '@flipkart/database';

export async function findMembers(where: object) {
  return prisma.user.findMany({
    where,
    include: { permissions: true },
    orderBy: { createdAt: 'desc' },
  });
}

export async function findUserById(id: string) {
  return prisma.user.findUnique({ where: { id } });
}

export async function createMember(data: {
  email: string;
  name: string;
  passwordHash: string;
  role: 'MEMBER' | 'ADMIN';
  permissions: Record<string, boolean>;
}) {
  return prisma.user.create({
    data: {
      email: data.email,
      name: data.name,
      passwordHash: data.passwordHash,
      role: data.role,
      permissions: { create: data.permissions },
    },
    include: { permissions: true },
  });
}

export async function updateMember(
  id: string,
  update: { name?: string; email?: string; passwordHash?: string; role?: 'MEMBER' | 'ADMIN' },
) {
  return prisma.user.update({
    where: { id },
    data: update,
    include: { permissions: true },
  });
}

export async function upsertMemberPermissions(userId: string, permissions: Record<string, boolean>) {
  return prisma.memberPermission.upsert({
    where: { userId },
    create: { userId, ...permissions },
    update: permissions,
  });
}

export async function toggleMemberActive(id: string, isActive: boolean) {
  return prisma.user.update({
    where: { id },
    data: { isActive },
  });
}

export async function deleteMember(id: string) {
  return prisma.user.delete({ where: { id } });
}
