import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@flipkart/database';
import { hashPassword } from '../lib/auth';
import { requireAuth, requirePermission } from '../middleware/auth';
import { paramId } from '../lib/params';
import type { AuthUser } from '../lib/auth';
import {
  ADMIN_MODULE_PERMISSIONS,
  canAssignAdminRole,
  canDeleteMembers,
  isAdmin,
  isSuperAdmin,
} from '../lib/rbac';

export const membersRouter = Router();
membersRouter.use(requireAuth);

const PermissionsSchema = z.object({
  dashboard: z.boolean().optional(),
  members: z.boolean().optional(),
  cards: z.boolean().optional(),
  giftCards: z.boolean().optional(),
  invoices: z.boolean().optional(),
  flipkartAccounts: z.boolean().optional(),
  couponsSuperCoins: z.boolean().optional(),
  checkout: z.boolean().optional(),
  processingOrders: z.boolean().optional(),
  tracking: z.boolean().optional(),
  invoiceOrders: z.boolean().optional(),
  smsApk: z.boolean().optional(),
  inventory: z.boolean().optional(),
  tenants: z.boolean().optional(),
});

const CreateMemberSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  password: z.string().min(8),
  role: z.enum(['MEMBER', 'ADMIN']).default('MEMBER'),
  permissions: PermissionsSchema.default({}),
});

const UpdateMemberSchema = z.object({
  name: z.string().min(1).optional(),
  email: z.string().email().optional(),
  password: z.string().min(8).optional(),
  role: z.enum(['MEMBER', 'ADMIN']).optional(),
});

function memberListWhere(user: AuthUser | undefined) {
  if (!user) return { role: 'MEMBER' as const };
  if (isSuperAdmin(user.role)) return { role: { in: ['MEMBER', 'ADMIN'] as ('MEMBER' | 'ADMIN')[] } };
  if (isAdmin(user.role)) return { role: 'MEMBER' as const };
  return { role: 'MEMBER' as const };
}

function canManageTarget(actor: AuthUser | undefined, target: { role: string; id: string }) {
  if (!actor) return false;
  if (target.id === actor.sub) return false;
  if (target.role === 'SUPER_ADMIN') return false;
  if (target.role === 'ADMIN' && !isSuperAdmin(actor.role)) return false;
  return true;
}

function stripUser<T extends { passwordHash?: string }>(user: T) {
  const { passwordHash: _, ...safe } = user;
  return safe;
}

membersRouter.get('/', requirePermission('members'), async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      where: memberListWhere(req.user),
      include: { permissions: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(users.map((u) => ({ ...stripUser(u), permissions: u.permissions[0] ?? null })));
  } catch (err) {
    next(err);
  }
});

membersRouter.post('/', requirePermission('members'), async (req, res, next) => {
  try {
    const data = CreateMemberSchema.parse(req.body);
    if (data.role === 'ADMIN' && !canAssignAdminRole(req.user!)) {
      return res.status(403).json({ error: 'Only super-admin can create admin users' });
    }

    const permissions =
      data.role === 'ADMIN' ? { ...ADMIN_MODULE_PERMISSIONS } : data.permissions;

    const user = await prisma.user.create({
      data: {
        email: data.email,
        name: data.name,
        passwordHash: await hashPassword(data.password),
        role: data.role,
        permissions: { create: permissions },
      },
      include: { permissions: true },
    });
    res.status(201).json({ ...stripUser(user), permissions: user.permissions[0] ?? null });
  } catch (err) {
    next(err);
  }
});

membersRouter.patch('/:id', requirePermission('members'), async (req, res, next) => {
  try {
    const data = UpdateMemberSchema.parse(req.body);
    const id = paramId(req);
    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ error: 'Not found' });
    if (!canManageTarget(req.user, target)) {
      return res.status(403).json({ error: 'Cannot modify this user' });
    }
    if (data.role === 'ADMIN' && !canAssignAdminRole(req.user!)) {
      return res.status(403).json({ error: 'Only super-admin can assign admin role' });
    }
    if (data.role === 'MEMBER' && target.role === 'ADMIN' && !isSuperAdmin(req.user!.role)) {
      return res.status(403).json({ error: 'Only super-admin can demote admins' });
    }

    const update: { name?: string; email?: string; passwordHash?: string; role?: 'MEMBER' | 'ADMIN' } = {};
    if (data.name) update.name = data.name;
    if (data.email) update.email = data.email;
    if (data.password) update.passwordHash = await hashPassword(data.password);
    if (data.role) update.role = data.role;

    const user = await prisma.user.update({
      where: { id },
      data: update,
      include: { permissions: true },
    });

    if (data.role === 'ADMIN') {
      await prisma.memberPermission.upsert({
        where: { userId: id },
        create: { userId: id, ...ADMIN_MODULE_PERMISSIONS },
        update: { ...ADMIN_MODULE_PERMISSIONS },
      });
    }

    res.json({ ...stripUser(user), permissions: user.permissions[0] ?? null });
  } catch (err) {
    next(err);
  }
});

membersRouter.patch('/:id/permissions', requirePermission('members'), async (req, res, next) => {
  try {
    const permissions = PermissionsSchema.parse(req.body);
    const id = paramId(req);
    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ error: 'Not found' });
    if (!canManageTarget(req.user, target)) {
      return res.status(403).json({ error: 'Cannot modify this user' });
    }
    if (target.role === 'ADMIN') {
      return res.status(403).json({ error: 'Admin users have fixed permissions' });
    }

    const updated = await prisma.memberPermission.upsert({
      where: { userId: id },
      create: { userId: id, ...permissions },
      update: permissions,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

membersRouter.patch('/:id/toggle', requirePermission('members'), async (req, res, next) => {
  try {
    const id = paramId(req);
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return res.status(404).json({ error: 'Not found' });
    if (!canManageTarget(req.user, user)) {
      return res.status(403).json({ error: 'Cannot modify this user' });
    }
    const updated = await prisma.user.update({
      where: { id },
      data: { isActive: !user.isActive },
    });
    res.json(stripUser(updated));
  } catch (err) {
    next(err);
  }
});

membersRouter.delete('/:id', requirePermission('members'), async (req, res, next) => {
  try {
    if (!canDeleteMembers(req.user!)) {
      return res.status(403).json({ error: 'Only super-admin can delete members' });
    }
    const id = paramId(req);
    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) return res.status(404).json({ error: 'Not found' });
    if (target.role === 'SUPER_ADMIN') {
      return res.status(403).json({ error: 'Cannot delete super-admin' });
    }
    if (target.id === req.user!.sub) {
      return res.status(403).json({ error: 'Cannot delete yourself' });
    }
    await prisma.user.delete({ where: { id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});
