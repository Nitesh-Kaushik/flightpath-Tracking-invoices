/**
 * Desktop automation jobs + persist for local Playwright agent.
 * Production/EXE: LOGIN_EXECUTION defaults to agent → Chrome on operator PC.
 * Local PULL-AND-RUN: automation runs on the API host unless LOGIN_EXECUTION=agent.
 *
 * Job actions: LOGIN | REFRESH_BALANCES | ADD_GIFT_CARD | CHECKOUT | TRACKING_SCRAPE | TRACKING_SYNC
 */
import { prisma, DesktopJobStatus } from '@flipkart/database';
import { decryptAccountPassword, decryptGiftCard } from '@flipkart/automation';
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

/**
 * Where Playwright Chromium runs.
 * - LOGIN_EXECUTION=server → API host (local PULL-AND-RUN sets this)
 * - LOGIN_EXECUTION=agent  → operator PC (desktop-agent)
 * - unset → agent (safe default — never burn VPS RAM on Chromium profiles)
 *
 * Do not infer from NODE_ENV alone: VPS may run `npm run dev` with
 * NODE_ENV=development, which previously opened Chrome on the server.
 */
export function shouldRunAutomationOnServer(): boolean {
  const mode = (process.env.LOGIN_EXECUTION ?? '').toLowerCase();
  if (mode === 'server') return true;
  return false;
}

/** @deprecated use shouldRunAutomationOnServer */
export function shouldRunLoginOnServer(): boolean {
  return shouldRunAutomationOnServer();
}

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

  const agent = await prisma.desktopAgentHeartbeat.findUnique({ where: { userId: user.sub } });
  const agentOnline = Boolean(agent && Date.now() - agent.lastSeenAt.getTime() < 90_000);

  return {
    serverTime: new Date().toISOString(),
    client: 'FlipkartSuite-Desktop',
    dataMode: 'server',
    loginExecution: shouldRunAutomationOnServer() ? 'server' : 'agent',
    agentOnline,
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
        'EXE/VPS mode: Playwright (Login, Gift Cards, SuperCoins, Checkout) runs on your PC via local agent; data syncs to server. Local repo (PULL-AND-RUN) uses local DB + local Chrome. Exports/invoice files download to your PC only.',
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

export async function enqueueDesktopJob(
  user: AuthUser,
  input: {
    action: string;
    accountIds: string[];
    giftCardIds?: string[];
    payload?: object;
  },
) {
  return prisma.desktopAutomationJob.create({
    data: {
      ownerId: user.sub,
      action: input.action,
      accountIds: input.accountIds,
      giftCardIds: input.giftCardIds ?? [],
      payload: input.payload ?? undefined,
      status: DesktopJobStatus.Queued,
    },
  });
}

export async function enqueueLoginJob(user: AuthUser, accountIds: string[]) {
  return enqueueDesktopJob(user, { action: 'LOGIN', accountIds });
}

export async function heartbeat(user: AuthUser, label?: string) {
  await prisma.desktopAgentHeartbeat.upsert({
    where: { userId: user.sub },
    create: { userId: user.sub, label: label ?? 'FlipkartSuite-Agent', lastSeenAt: new Date() },
    update: { label: label ?? undefined, lastSeenAt: new Date() },
  });
  return { ok: true, serverTime: new Date().toISOString() };
}

export async function claimJob(user: AuthUser, agentLabel?: string) {
  await heartbeat(user, agentLabel);

  const job = await prisma.$transaction(async (tx) => {
    const next = await tx.desktopAutomationJob.findFirst({
      where: { ownerId: user.sub, status: DesktopJobStatus.Queued },
      orderBy: { createdAt: 'asc' },
    });
    if (!next) return null;
    return tx.desktopAutomationJob.update({
      where: { id: next.id },
      data: {
        status: DesktopJobStatus.Claimed,
        claimedBy: agentLabel ?? user.email,
        claimedAt: new Date(),
      },
    });
  });

  if (!job) return { job: null, accounts: [] as unknown[], giftCards: [] as unknown[] };

  const scope = ownerScope(user);
  const accounts = await prisma.account.findMany({
    where: { id: { in: job.accountIds }, ...scope },
  });

  // Send plaintext password to agent over HTTPS+JWT; agent must not log it
  const accountPayload = accounts.map((a) => {
    const password = decryptAccountPassword(a);
    return {
      id: a.id,
      email: a.email,
      password,
      passwordEnc: null,
      proxyUrl: a.proxyUrl,
      url: a.url,
      manualOtp: a.manualOtp,
      domainEmail: a.domainEmail,
      gmail: a.gmail,
      mobile: a.mobile,
      otpKey: a.otpKey,
      accountType: a.accountType,
      status: a.status,
      ownerId: a.ownerId,
      storageState: null,
    };
  });

  let giftCards: { cardNumber: string; pin: string }[] = [];
  if (job.action === 'ADD_GIFT_CARD' && job.giftCardIds.length) {
    const rows = await prisma.giftCard.findMany({
      where: { id: { in: job.giftCardIds }, ...scope },
    });
    for (const row of rows) {
      try {
        const d = decryptGiftCard(row);
        giftCards.push({ cardNumber: d.giftCardNo, pin: d.giftCardPassword });
      } catch {
        /* skip bad card */
      }
    }
  }

  await prisma.desktopAutomationJob.update({
    where: { id: job.id },
    data: { status: DesktopJobStatus.Running },
  });

  return {
    job: {
      id: job.id,
      action: job.action,
      accountIds: job.accountIds,
      giftCardIds: job.giftCardIds,
      payload: job.payload,
    },
    accounts: accountPayload,
    giftCards,
  };
}

export async function completeJob(
  user: AuthUser,
  jobId: string,
  body: { ok?: boolean; error?: string; result?: unknown },
) {
  const job = await prisma.desktopAutomationJob.findFirst({
    where: { id: jobId, ownerId: user.sub },
  });
  if (!job) return { status: 404 as const, body: { error: 'Job not found' } };

  await prisma.desktopAutomationJob.update({
    where: { id: jobId },
    data: {
      status: body.ok === false ? DesktopJobStatus.Failed : DesktopJobStatus.Done,
      error: body.error ?? null,
      resultJson: (body.result as object) ?? undefined,
    },
  });

  const outcome = body.ok === false ? 'FAILURE' : 'SUCCESS';
  console.log(
    `[desktop-job] ${outcome} id=${job.id} action=${job.action} owner=${user.sub}` +
      (body.error ? ` error=${String(body.error).slice(0, 300)}` : ''),
  );

  return { status: 200 as const, body: { ok: true } };
}

export async function persistAccount(user: AuthUser, body: Record<string, unknown>) {
  const accountId = String(body.accountId ?? '');
  if (!accountId) return { status: 400 as const, body: { error: 'accountId required' } };

  const scope = ownerScope(user);
  const existing = await prisma.account.findFirst({ where: { id: accountId, ...scope } });
  if (!existing) return { status: 404 as const, body: { error: 'Account not found' } };

  const data: Record<string, unknown> = {};
  if (body.storageState !== undefined) data.storageState = body.storageState;
  if (body.status !== undefined) data.status = body.status;
  if (body.lastLoginAt !== undefined) data.lastLoginAt = new Date(String(body.lastLoginAt));
  if (body.superCoinBalance !== undefined) data.superCoinBalance = Number(body.superCoinBalance);
  if (body.walletBalance !== undefined) data.walletBalance = Number(body.walletBalance);
  if (body.superCoinUpdatedAt !== undefined) {
    data.superCoinUpdatedAt = new Date(String(body.superCoinUpdatedAt));
  }
  if (body.walletUpdatedAt !== undefined) {
    data.walletUpdatedAt = new Date(String(body.walletUpdatedAt));
  }

  await prisma.account.update({ where: { id: accountId }, data: data as never });
  return { status: 200 as const, body: { ok: true } };
}

export async function listQueuedJobs(user: AuthUser) {
  const jobs = await prisma.desktopAutomationJob.findMany({
    where: {
      ownerId: user.sub,
      status: { in: [DesktopJobStatus.Queued, DesktopJobStatus.Claimed, DesktopJobStatus.Running] },
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
  return { jobs };
}
