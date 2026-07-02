'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  CreditCard,
  Gift,
  FileText,
  ShoppingBag,
  Ticket,
  Zap,
  ListOrdered,
  MapPin,
  Receipt,
  Smartphone,
  Settings,
  Package,
  Coins,
} from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '@/context/auth-context';

export function Sidebar() {
  const pathname = usePathname();
  const { hasPermission } = useAuth();

  const filterChildren = (children: { href: string; label: string; icon: React.ComponentType<{ size?: number }>; perm?: string }[]) =>
    children.filter((item) => !item.perm || hasPermission(item.perm as keyof import('@/context/auth-context').Permissions));

  const managementItems = filterChildren([
    { href: '/management/members', label: 'Members', icon: Users, perm: 'members' },
    { href: '/management/tenants', label: 'Tenants', icon: Users, perm: 'tenants' },
    { href: '/management/inventory', label: 'Inventory', icon: Package, perm: 'inventory' },
    { href: '/management/cards', label: 'Cards', icon: CreditCard, perm: 'cards' },
    { href: '/management/gift-cards', label: 'Gift Cards', icon: Gift, perm: 'giftCards' },
    { href: '/management/invoices', label: 'Invoices', icon: FileText, perm: 'invoices' },
  ]);

  /**
   * Workspace sidebar links — order matters for team UX.
   * Accounts → Coupons → SuperCoins is the daily workflow.
   *
   * | Label                      | Feature folder              | API module              |
   * | Flipkart Accounts          | features/workspace/accounts | modules/accounts        |
   * | Coupons                    | features/workspace/coupons  | modules/coupons         |
   * | SuperCoins & Wallet balance| features/workspace/supercoins | modules/accounts (balances) |
   *
   * Full guide: apps/web/src/features/workspace/TEAM_GUIDE.md
   */
  const workspaceItems = filterChildren([
    { href: '/workspace/accounts', label: 'Flipkart Accounts', icon: ShoppingBag, perm: 'flipkartAccounts' },
    { href: '/workspace/coupons', label: 'Coupons', icon: Ticket, perm: 'couponsSuperCoins' },
    { href: '/workspace/supercoins', label: 'SuperCoins & Wallet balance', icon: Coins, perm: 'flipkartAccounts' },
    { href: '/workspace/checkout', label: 'Checkout', icon: Zap, perm: 'checkout' },
    { href: '/workspace/processing', label: 'Processing Orders', icon: ListOrdered, perm: 'processingOrders' },
    { href: '/workspace/tracking', label: 'Tracking', icon: MapPin, perm: 'tracking' },
    { href: '/workspace/invoice-orders', label: 'Invoice Orders', icon: Receipt, perm: 'invoiceOrders' },
    { href: '/workspace/sms-apk', label: 'SMS OTP Platform', icon: Smartphone, perm: 'smsApk' },
  ]);

  return (
    <aside
      className="sticky top-0 h-screen w-[var(--sidebar-width)] shrink-0 border-r border-[var(--border)] bg-[var(--surface)] flex flex-col"
    >
      <div className="p-5 border-b border-[var(--border)]">
        <h1 className="text-lg font-bold tracking-tight">Flipkart Suite</h1>
        <p className="text-xs text-gray-500 mt-1">Automation Control Center</p>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-4">
        {hasPermission('dashboard') && (
          <Link
            href="/"
            className={clsx(
              'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm',
              pathname === '/' ? 'bg-blue-600/20 text-blue-400' : 'text-gray-400 hover:bg-white/5',
            )}
          >
            <LayoutDashboard size={16} />
            Dashboard
          </Link>
        )}

        {managementItems.length > 0 && (
          <div>
            <p className="px-3 mb-1 text-[10px] uppercase tracking-widest text-gray-500">Management</p>
            <ul className="space-y-0.5">
              {managementItems.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors',
                      pathname === item.href ? 'bg-blue-600/20 text-blue-400' : 'text-gray-400 hover:bg-white/5',
                    )}
                  >
                    <item.icon size={16} />
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {workspaceItems.length > 0 && (
          <div>
            <p className="px-3 mb-1 text-[10px] uppercase tracking-widest text-gray-500">Workspace</p>
            <ul className="space-y-0.5">
              {workspaceItems.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={clsx(
                      'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors',
                      pathname === item.href ? 'bg-blue-600/20 text-blue-400' : 'text-gray-400 hover:bg-white/5',
                    )}
                  >
                    <item.icon size={16} />
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </nav>

      <div className="p-3 border-t border-[var(--border)]">
        <Link
          href="/settings/account"
            className={clsx(
              'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors',
              pathname === '/settings/account' ? 'bg-blue-600/20 text-blue-400' : 'text-gray-400 hover:bg-white/5',
            )}
          >
            <Settings size={16} />
            Account / Login
          </Link>
      </div>
    </aside>
  );
}
