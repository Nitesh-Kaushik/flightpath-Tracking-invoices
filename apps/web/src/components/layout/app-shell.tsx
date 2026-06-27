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
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        <header className="h-12 border-b border-[var(--border)] flex items-center justify-end px-6 gap-3 text-sm text-gray-400">
          <span>{user?.name} ({user?.role})</span>
          <Link href="/settings/account" className="flex items-center gap-1 hover:text-gray-200">
            <Settings size={14} /> Account
          </Link>
          <button type="button" onClick={logout} className="flex items-center gap-1 hover:text-gray-200">
            <LogOut size={14} /> Logout
          </button>
        </header>
        <main className="flex-1 p-6 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
