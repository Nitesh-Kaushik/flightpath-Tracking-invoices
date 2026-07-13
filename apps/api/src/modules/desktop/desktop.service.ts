/**
 * Desktop bootstrap + sync — always scoped by ownerScope (members = own rows only).
 */
import { prisma } from '@flipkart/database';
import type { AuthUser, PermissionKey } from '../../shared/auth/jwt';
import {
  ADMIN_MODULE_PERMISSIONS,
  hasModulePermission,
  isElevated,
  ownerScope,
} from '../../shared/services/rbac';

const MODULE_CATALOG: { key: PermissionKey; label: string; href: string }[] = [
  { key: 'members', label: 'Members', href: '/management/members' },
  { key: 'tenants', label: 'Tenants', href: '/management/tenants' },
  { key: 'inventory', label: 'Inventory', href: '/management/inventory' },
  { key: 'cards', label: 'Cards', href: '/management/cards' },
  { key: 'giftCards', label: 'Gift Cards', href: '/management/gift-cards' },
  { key: 'invoices', label: 'Invoices', href: '/management/invoices' },
  { key: 'flipkartAccounts', label: 'Flipkart Accounts', href: '/workspace/accounts' },
  { key: 'couponsSuperCoins', label: 'Coupons', href: '/workspace/coupons' },
  { key: 'checkout', label: 'Checkout', href: '/workspace/checkout' },
  { key: 'processingOrders', label: 'Processing Orders', href: '/workspace/processing' },
  { key: 'tracking', label: 'Tracking', href: '/workspace/tracking' },
  { key: 'invoiceOrders', label: 'Invoice Orders', href: '/workspace/invoice-orders' },
  { key: 'smsApk', label: 'SMS OTP Platform', href: '/workspace/sms-apk' },
];

export async function getBootstrap(user: AuthUser) {
  const permissions =
    isElevated(user.role) && user.role !== 'SUPER_ADMIN'
      ? { ...ADMIN_MODULE_PERMISSIONS }
      : user.permissions;

  const modules = MODULE_CATALOG.filter((m) => hasModulePermission(user, m.key)).map((m) => ({
    key: m.key,
    label: m.label,
    href: m.href,
  }));

  return {
    serverTime: new Date().toISOString(),
    client: 'FlipkartSuite-Desktop',
    dataMode: 'server', // all CRUD lives on API/DB — EXE does not own a separate DB of truth
    user: {
      id: user.sub,
      email: user.email,
      role: user.role,
      permissions,
    },
    modules,
    notes: {
      rbac: 'ADMIN/SUPER_ADMIN see all records; MEMBER sees only ownerId = self',
      automation:
        'Playwright runs on the machine hosting the API (local PC when using Local, VPS when using production URL)',
    },
  };
}

export async function getSync(user: AuthUser) {
  const scope = ownerScope(user);
  const where = { ...scope };

  const [accounts, giftCards, coupons, cards, orderRuns, tracking] = await Promise.all([
    hasModulePermission(user, 'flipkartAccounts')
      ? prisma.account.count({ where })
      : Promise.resolve(0),
    hasModulePermission(user, 'giftCards')
      ? prisma.giftCard.count({ where })
      : Promise.resolve(0),
    hasModulePermission(user, 'couponsSuperCoins')
      ? prisma.coupon.count({
          where: isElevated(user.role) ? {} : { account: { ownerId: user.sub } },
        })
      : Promise.resolve(0),
    hasModulePermission(user, 'cards') ? prisma.card.count({ where }) : Promise.resolve(0),
    hasModulePermission(user, 'checkout') || hasModulePermission(user, 'processingOrders')
      ? prisma.orderRun.count({ where })
      : Promise.resolve(0),
    hasModulePermission(user, 'tracking')
      ? prisma.trackingEntry.count({ where })
      : Promise.resolve(0),
  ]);

  const recentAccounts = hasModulePermission(user, 'flipkartAccounts')
    ? await prisma.account.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        take: 20,
        select: {
          id: true,
          email: true,
          accountType: true,
          status: true,
          mobile: true,
          lastLoginAt: true,
          ownerId: true,
        },
      })
    : [];

  return {
    serverTime: new Date().toISOString(),
    scope: isElevated(user.role) ? 'all' : 'owned',
    counts: { accounts, giftCards, coupons, cards, orderRuns, tracking },
    recentAccounts,
  };
}
