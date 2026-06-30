import { prisma } from '@flipkart/database';

export async function findInventoryItems(where: object, orderBy: { updatedAt?: 'desc'; sku?: 'asc' } = { updatedAt: 'desc' }) {
  return prisma.inventoryItem.findMany({ where, orderBy });
}

export async function createInventoryItem(data: object) {
  return prisma.inventoryItem.create({ data: data as Parameters<typeof prisma.inventoryItem.create>[0]['data'] });
}

export async function updateInventoryItem(id: string, data: object) {
  return prisma.inventoryItem.update({ where: { id }, data: data as Parameters<typeof prisma.inventoryItem.update>[0]['data'] });
}

export async function deleteInventoryItem(id: string) {
  return prisma.inventoryItem.delete({ where: { id } });
}

export async function upsertInventoryItem(sku: string, ownerId: string, create: object, update: object) {
  return prisma.inventoryItem.upsert({
    where: { sku_ownerId: { sku, ownerId } },
    create: create as Parameters<typeof prisma.inventoryItem.upsert>[0]['create'],
    update: update as Parameters<typeof prisma.inventoryItem.upsert>[0]['update'],
  });
}

export async function findUserTenantId(userId: string) {
  return prisma.user.findUnique({ where: { id: userId }, select: { tenantId: true } });
}
