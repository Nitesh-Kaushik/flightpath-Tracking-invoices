import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import type { User, MemberPermission, UserRole } from '@flipkart/database';
import { hasModulePermission } from '../services/rbac';
import { env } from '../../config/env';

const ACCESS_EXPIRY = '15m';
const REFRESH_EXPIRY = '7d';
const ADMIN_ACCESS_EXPIRY = '12h';
const ADMIN_REFRESH_EXPIRY = '30d';

function isAdminRole(role: UserRole) {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
}

export interface AuthUser extends JwtPayload {
  permissions: MemberPermission | null;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signAccessToken(user: Pick<User, 'id' | 'email' | 'role'>): string {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role }, env.JWT_SECRET, {
    expiresIn: isAdminRole(user.role) ? ADMIN_ACCESS_EXPIRY : ACCESS_EXPIRY,
  });
}

export function signRefreshToken(user: Pick<User, 'id' | 'email' | 'role'>): string {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role }, env.JWT_REFRESH_SECRET, {
    expiresIn: isAdminRole(user.role) ? ADMIN_REFRESH_EXPIRY : REFRESH_EXPIRY,
  });
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}

export function verifyRefreshToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as JwtPayload;
}

export type PermissionKey = keyof Omit<MemberPermission, 'id' | 'userId' | 'user'>;

export function hasPermission(user: AuthUser, key: PermissionKey): boolean {
  return hasModulePermission(user, key);
}
