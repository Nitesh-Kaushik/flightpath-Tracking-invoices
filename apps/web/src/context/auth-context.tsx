'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { apiFetch, setTokens, clearTokens, restoreSession } from '@/lib/api';

export interface Permissions {
  dashboard?: boolean;
  members?: boolean;
  cards?: boolean;
  giftCards?: boolean;
  invoices?: boolean;
  flipkartAccounts?: boolean;
  couponsSuperCoins?: boolean;
  checkout?: boolean;
  processingOrders?: boolean;
  tracking?: boolean;
  invoiceOrders?: boolean;
  smsApk?: boolean;
  inventory?: boolean;
  tenants?: boolean;
}

export type UserRole = 'SUPER_ADMIN' | 'ADMIN' | 'MEMBER';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  permissions: Permissions | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  updateCredentials: (payload: {
    currentPassword: string;
    newEmail?: string;
    newPassword?: string;
    name?: string;
  }) => Promise<void>;
  hasPermission: (key: keyof Permissions) => boolean;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  canDeleteMembers: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PUBLIC_PATHS = ['/login'];

const SUPER_ADMIN_ONLY: (keyof Permissions)[] = ['smsApk', 'tenants'];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  const loadUser = useCallback(async () => {
    try {
      const cached = localStorage.getItem('user');
      if (cached) {
        try {
          setUser(JSON.parse(cached) as AuthUser);
          // Show shell immediately while we re-validate the session
          setLoading(false);
        } catch {
          /* ignore bad cache */
        }
      }
      const restored = await restoreSession();
      if (restored) {
        setUser(restored.user as AuthUser);
        if (restored.accessToken && restored.refreshToken) {
          setTokens(restored.accessToken, restored.refreshToken);
        }
        return;
      }
      const me = await apiFetch<AuthUser>('/api/auth/me');
      setUser(me);
      localStorage.setItem('user', JSON.stringify(me));
    } catch {
      setUser(null);
      clearTokens();
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (PUBLIC_PATHS.includes(pathname)) {
      let cancelled = false;
      (async () => {
        setLoading(true);
        const restored = await restoreSession();
        if (cancelled) return;
        if (restored) {
          setUser(restored.user as AuthUser);
          if (restored.accessToken && restored.refreshToken) {
            setTokens(restored.accessToken, restored.refreshToken);
          }
          setLoading(false);
          router.replace('/');
          return;
        }
        setLoading(false);
      })();
      return () => {
        cancelled = true;
      };
    }
    void loadUser();
  }, [pathname, loadUser, router]);

  useEffect(() => {
    if (!loading && !user && !PUBLIC_PATHS.includes(pathname)) {
      router.replace('/login');
    }
  }, [loading, user, pathname, router]);

  const login = async (email: string, password: string) => {
    const data = await apiFetch<{
      accessToken: string;
      refreshToken: string;
      user: AuthUser;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    localStorage.setItem('user', JSON.stringify(data.user));
    router.replace('/');
  };

  const updateCredentials = async (payload: {
    currentPassword: string;
    newEmail?: string;
    newPassword?: string;
    name?: string;
  }) => {
    const data = await apiFetch<{
      accessToken: string;
      refreshToken: string;
      user: AuthUser;
      message: string;
    }>('/api/auth/credentials', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    setTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    localStorage.setItem('user', JSON.stringify(data.user));
  };

  const logout = () => {
    clearTokens();
    setUser(null);
    router.replace('/login');
  };

  const hasPermission = (key: keyof Permissions) => {
    if (!user) return false;
    if (user.role === 'SUPER_ADMIN') return true;
    if (user.role === 'ADMIN') {
      if (SUPER_ADMIN_ONLY.includes(key)) return false;
      return true;
    }
    return user.permissions?.[key] === true;
  };

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isAdmin = user?.role === 'ADMIN' || isSuperAdmin;
  const canDeleteMembers = isSuperAdmin;

  const value = {
    user,
    loading,
    login,
    logout,
    updateCredentials,
    hasPermission,
    isSuperAdmin,
    isAdmin,
    canDeleteMembers,
  };

  if (PUBLIC_PATHS.includes(pathname)) {
    if (loading) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg)]">
          <p className="text-slate-500">Restoring session…</p>
        </div>
      );
    }
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)]">
        <p className="text-slate-500">Loading…</p>
      </div>
    );
  }

  if (!user) return null;

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
