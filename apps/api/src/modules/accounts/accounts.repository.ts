import { prisma } from '@flipkart/database';

/** Data access for accounts module — keep SQL/Prisma out of accounts.service.ts. */
export async function findAccounts(where: object) {
  return prisma.account.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
  });
}

export async function findAccountsForExport(where: object) {
  return prisma.account.findMany({
    where,
    orderBy: { email: 'asc' },
  });
}

export async function createAccount(data: object) {
  return prisma.account.create({ data: data as Parameters<typeof prisma.account.create>[0]['data'] });
}

export async function updateAccount(id: string, data: object) {
  return prisma.account.update({ where: { id }, data: data as Parameters<typeof prisma.account.update>[0]['data'] });
}

export async function deleteAccount(id: string) {
  return prisma.account.delete({ where: { id } });
}

export async function findAccountByEmail(email: string) {
  return prisma.account.findUnique({ where: { email } });
}

export async function findAccountByEmailScoped(email: string, where: object) {
  return prisma.account.findFirst({
    where: { email: email.toLowerCase(), ...where },
  });
}

export async function findAccountsByIds(ids: string[], where: object) {
  return prisma.account.findMany({
    where: { id: { in: ids }, ...where },
  });
}

/** Accounts with storageState set (logged in via Accounts tab). Used for balance refresh queue. */
export async function findLoggedInAccounts(where: object) {
  const accounts = await prisma.account.findMany({
    where,
    orderBy: { email: 'asc' },
  });
  return accounts.filter((a) => a.storageState != null);
}

export async function upsertAccount(email: string, create: object, update: object) {
  return prisma.account.upsert({
    where: { email },
    create: create as Parameters<typeof prisma.account.upsert>[0]['create'],
    update: update as Parameters<typeof prisma.account.upsert>[0]['update'],
  });
}
