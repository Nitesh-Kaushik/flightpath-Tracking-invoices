import type { Response } from 'express';
import type { AuthUser } from '../../shared/auth/jwt';
import { sendExcel } from '../../shared/utils/export';
import { assignOwnerId, ownerScope } from '../../shared/services/rbac';
import { assertOwnsRecord } from '../../shared/services/ownership';
import { InventorySchema, ImportInventorySchema } from './inventory.validators';
import * as inventoryRepo from './inventory.repository';

async function tenantIdForUser(userId: string) {
  return (await inventoryRepo.findUserTenantId(userId))?.tenantId ?? undefined;
}

export async function listInventory(user: AuthUser) {
  return inventoryRepo.findInventoryItems(ownerScope(user));
}

export async function exportInventory(user: AuthUser, res: Response) {
  const items = await inventoryRepo.findInventoryItems(ownerScope(user), { sku: 'asc' });
  sendExcel(
    res,
    items.map((i) => ({
      sku: i.sku,
      product_name: i.productName,
      purchased_qty: i.purchasedQty,
      assigned_qty: i.assignedQty,
      returned_qty: i.returnedQty,
      available_qty: i.purchasedQty - i.assignedQty + i.returnedQty,
      notes: i.notes,
    })),
    'inventory-export.xlsx',
  );
}

export async function createInventory(user: AuthUser, body: unknown) {
  const data = InventorySchema.parse(body);
  const item = await inventoryRepo.createInventoryItem({
    ...data,
    ownerId: assignOwnerId(user),
    tenantId: await tenantIdForUser(user.sub),
  });
  return { status: 201 as const, body: item };
}

export async function updateInventory(user: AuthUser, id: string, body: unknown, res: Response) {
  if (!(await assertOwnsRecord(user, 'inventoryItem', id, res))) return null;
  const data = InventorySchema.partial().parse(body);
  const item = await inventoryRepo.updateInventoryItem(id, data);
  return { status: 200 as const, body: item };
}

export async function deleteInventory(user: AuthUser, id: string, res: Response) {
  if (!(await assertOwnsRecord(user, 'inventoryItem', id, res))) return null;
  await inventoryRepo.deleteInventoryItem(id);
  return { status: 200 as const, body: { deleted: true } };
}

export async function importInventory(user: AuthUser, body: unknown) {
  const rows = ImportInventorySchema.parse(body);
  const ownerId = assignOwnerId(user);
  const tenantId = await tenantIdForUser(user.sub);
  let imported = 0;
  for (const row of rows) {
    await inventoryRepo.upsertInventoryItem(row.sku, ownerId, { ...row, ownerId, tenantId }, row);
    imported++;
  }
  return { status: 200 as const, body: { imported } };
}
