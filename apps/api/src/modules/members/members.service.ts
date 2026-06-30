import type { AuthUser } from '../../shared/auth/jwt';
import { hashPassword } from '../../shared/auth/jwt';
import {
  ADMIN_MODULE_PERMISSIONS,
  canAssignAdminRole,
  canDeleteMembers,
  isAdmin,
  isSuperAdmin,
} from '../../shared/services/rbac';
import { CreateMemberSchema, PermissionsSchema, UpdateMemberSchema } from './members.validators';
import * as membersRepo from './members.repository';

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

export async function listMembers(user: AuthUser | undefined) {
  const users = await membersRepo.findMembers(memberListWhere(user));
  return users.map((u) => ({ ...stripUser(u), permissions: u.permissions[0] ?? null }));
}

export async function createMember(user: AuthUser, body: unknown) {
  const data = CreateMemberSchema.parse(body);
  if (data.role === 'ADMIN' && !canAssignAdminRole(user)) {
    return { status: 403 as const, body: { error: 'Only super-admin can create admin users' } };
  }

  const permissions =
    data.role === 'ADMIN' ? { ...ADMIN_MODULE_PERMISSIONS } : data.permissions;

  const created = await membersRepo.createMember({
    email: data.email,
    name: data.name,
    passwordHash: await hashPassword(data.password),
    role: data.role,
    permissions,
  });
  return { status: 201 as const, body: { ...stripUser(created), permissions: created.permissions[0] ?? null } };
}

export async function updateMember(user: AuthUser, id: string, body: unknown) {
  const data = UpdateMemberSchema.parse(body);
  const target = await membersRepo.findUserById(id);
  if (!target) return { status: 404 as const, body: { error: 'Not found' } };
  if (!canManageTarget(user, target)) {
    return { status: 403 as const, body: { error: 'Cannot modify this user' } };
  }
  if (data.role === 'ADMIN' && !canAssignAdminRole(user)) {
    return { status: 403 as const, body: { error: 'Only super-admin can assign admin role' } };
  }
  if (data.role === 'MEMBER' && target.role === 'ADMIN' && !isSuperAdmin(user.role)) {
    return { status: 403 as const, body: { error: 'Only super-admin can demote admins' } };
  }

  const update: { name?: string; email?: string; passwordHash?: string; role?: 'MEMBER' | 'ADMIN' } = {};
  if (data.name) update.name = data.name;
  if (data.email) update.email = data.email;
  if (data.password) update.passwordHash = await hashPassword(data.password);
  if (data.role) update.role = data.role;

  const updated = await membersRepo.updateMember(id, update);

  if (data.role === 'ADMIN') {
    await membersRepo.upsertMemberPermissions(id, { ...ADMIN_MODULE_PERMISSIONS });
  }

  return { status: 200 as const, body: { ...stripUser(updated), permissions: updated.permissions[0] ?? null } };
}

export async function updatePermissions(user: AuthUser, id: string, body: unknown) {
  const permissions = PermissionsSchema.parse(body);
  const target = await membersRepo.findUserById(id);
  if (!target) return { status: 404 as const, body: { error: 'Not found' } };
  if (!canManageTarget(user, target)) {
    return { status: 403 as const, body: { error: 'Cannot modify this user' } };
  }
  if (target.role === 'ADMIN') {
    return { status: 403 as const, body: { error: 'Admin users have fixed permissions' } };
  }

  const updated = await membersRepo.upsertMemberPermissions(id, permissions);
  return { status: 200 as const, body: updated };
}

export async function toggleMember(user: AuthUser, id: string) {
  const member = await membersRepo.findUserById(id);
  if (!member) return { status: 404 as const, body: { error: 'Not found' } };
  if (!canManageTarget(user, member)) {
    return { status: 403 as const, body: { error: 'Cannot modify this user' } };
  }
  const updated = await membersRepo.toggleMemberActive(id, !member.isActive);
  return { status: 200 as const, body: stripUser(updated) };
}

export async function deleteMember(user: AuthUser, id: string) {
  if (!canDeleteMembers(user)) {
    return { status: 403 as const, body: { error: 'Only super-admin can delete members' } };
  }
  const target = await membersRepo.findUserById(id);
  if (!target) return { status: 404 as const, body: { error: 'Not found' } };
  if (target.role === 'SUPER_ADMIN') {
    return { status: 403 as const, body: { error: 'Cannot delete super-admin' } };
  }
  if (target.id === user.sub) {
    return { status: 403 as const, body: { error: 'Cannot delete yourself' } };
  }
  await membersRepo.deleteMember(id);
  return { status: 200 as const, body: { deleted: true } };
}
