'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Sidebar } from './sidebar';
import { useAuth } from '@/context/auth-context';
import { LogOut, Settings } from 'lucide-react';

const PUBLIC_PATHS = ['/login'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  if (PUBLIC_PATHS.includes(pathname)) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen bg-[var(--bg)]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-12 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-end px-6 gap-3 text-sm text-slate-600">
          <span className="text-slate-800 font-medium">{user?.name}</span>
          <span className="text-slate-500">({user?.role})</span>
          <Link href="/settings/account" className="flex items-center gap-1 text-slate-600 hover:text-slate-900">
            <Settings size={14} /> Account
          </Link>
          <button type="button" onClick={logout} className="flex items-center gap-1 text-slate-600 hover:text-slate-900">
            <LogOut size={14} /> Logout
          </button>
        </header>
        <main className="flex-1 p-6 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
