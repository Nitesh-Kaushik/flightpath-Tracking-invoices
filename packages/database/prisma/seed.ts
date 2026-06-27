import { config } from 'dotenv';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

config({ path: resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

const ADMIN_PERMISSIONS = {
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
  smsApk: true,
  inventory: true,
  tenants: true,
} as const;

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@flipkart-suite.local';
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345';
  const passwordHash = await bcrypt.hash(password, 12);
  const forcePasswordSync = process.env.SEED_ADMIN_FORCE_SYNC === 'true';

  let existing = await prisma.user.findUnique({
    where: { email },
    include: { permissions: true },
  });

  if (!existing) {
    existing = await prisma.user.findFirst({
      where: { role: 'SUPER_ADMIN' },
      include: { permissions: true },
    });
  }

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        role: 'SUPER_ADMIN',
        isActive: true,
        ...(forcePasswordSync ? { passwordHash } : {}),
      },
    });
    if (!existing.permissions.length) {
      await prisma.memberPermission.create({
        data: { userId: existing.id, ...ADMIN_PERMISSIONS },
      });
    }
    console.log(
      forcePasswordSync
        ? `Super-admin password reset from SEED_ADMIN_PASSWORD (${existing.email})`
        : `Super-admin ensured (${existing.email}); password unchanged (set SEED_ADMIN_FORCE_SYNC=true to reset)`,
    );
    return;
  }

  await prisma.user.create({
    data: {
      email,
      name: 'System Admin',
      passwordHash,
      role: 'SUPER_ADMIN',
      permissions: { create: { ...ADMIN_PERMISSIONS } },
    },
  });

  console.log('Seeded super-admin:', email);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
