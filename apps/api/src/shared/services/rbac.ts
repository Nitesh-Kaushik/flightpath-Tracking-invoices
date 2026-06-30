import type { UserRole } from '@flipkart/database';
import type { AuthUser, PermissionKey } from '../auth/jwt';

export const ADMIN_MODULE_PERMISSIONS = {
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
  smsApk: false,
  inventory: true,
  tenants: false,
} as const;

/** Super-admin only modules */
export const SUPER_ADMIN_ONLY_PERMISSIONS: PermissionKey[] = ['smsApk', 'tenants'];

export function isSuperAdmin(role: UserRole): boolean {
  return role === 'SUPER_ADMIN';
}

export function isAdmin(role: UserRole): boolean {
  return role === 'ADMIN';
}

export function isMember(role: UserRole): boolean {
  return role === 'MEMBER';
}

/** Admin or super-admin — sees all tenant data */
export function isElevated(role: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

export function canManageMembers(user: AuthUser): boolean {
  if (isSuperAdmin(user.role) || isAdmin(user.role)) return true;
  return user.permissions?.members === true;
}

export function canDeleteMembers(user: AuthUser): boolean {
  return isSuperAdmin(user.role);
}

export function canAssignAdminRole(user: AuthUser): boolean {
  return isSuperAdmin(user.role);
}

export function hasModulePermission(user: AuthUser, key: PermissionKey): boolean {
  if (isSuperAdmin(user.role)) return true;
  if (isAdmin(user.role)) {
    if (SUPER_ADMIN_ONLY_PERMISSIONS.includes(key)) return false;
    return true;
  }
  return user.permissions?.[key] === true;
}

/** Prisma where-clause: members see only their records; admins see all */
export function ownerScope(user: AuthUser): { ownerId?: string } {
  if (isElevated(user.role)) return {};
  return { ownerId: user.sub };
}

export function assignOwnerId(user: AuthUser): string {
  return user.sub;
}
