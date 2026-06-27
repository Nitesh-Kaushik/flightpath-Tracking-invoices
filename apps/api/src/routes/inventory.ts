import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@flipkart/database';
import { requireAuth, requirePermission } from '../middleware/auth';
import { paramId } from '../lib/params';
import { sendExcel } from '../lib/export';
import { assignOwnerId, ownerScope } from '../lib/rbac';
import { assertOwnsRecord } from '../lib/ownership';

export const inventoryRouter = Router();
inventoryRouter.use(requireAuth);

const InventorySchema = z.object({
  sku: z.string().min(1),
  productName: z.string().min(1),
  purchasedQty: z.coerce.number().int().min(0).default(0),
  assignedQty: z.coerce.number().int().min(0).default(0),
  returnedQty: z.coerce.number().int().min(0).default(0),
  notes: z.string().optional().nullable(),
});

inventoryRouter.get('/', requirePermission('inventory'), async (req, res, next) => {
  try {
    const items = await prisma.inventoryItem.findMany({
      where: ownerScope(req.user!),
      orderBy: { updatedAt: 'desc' },
    });
    res.json(items);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.get('/export', requirePermission('inventory'), async (req, res, next) => {
  try {
    const items = await prisma.inventoryItem.findMany({
      where: ownerScope(req.user!),
      orderBy: { sku: 'asc' },
    });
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
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post('/', requirePermission('inventory'), async (req, res, next) => {
  try {
    const data = InventorySchema.parse(req.body);
    const item = await prisma.inventoryItem.create({
      data: {
        ...data,
        ownerId: assignOwnerId(req.user!),
        tenantId: (await prisma.user.findUnique({ where: { id: req.user!.sub }, select: { tenantId: true } }))?.tenantId ?? undefined,
      },
    });
    res.status(201).json(item);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.patch('/:id', requirePermission('inventory'), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (!(await assertOwnsRecord(req.user!, 'inventoryItem', id, res))) return;
    const data = InventorySchema.partial().parse(req.body);
    const item = await prisma.inventoryItem.update({ where: { id }, data });
    res.json(item);
  } catch (err) {
    next(err);
  }
});

inventoryRouter.delete('/:id', requirePermission('inventory'), async (req, res, next) => {
  try {
    const id = paramId(req);
    if (!(await assertOwnsRecord(req.user!, 'inventoryItem', id, res))) return;
    await prisma.inventoryItem.delete({ where: { id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

inventoryRouter.post('/import', requirePermission('inventory'), async (req, res, next) => {
  try {
    const rows = z.array(InventorySchema).parse(req.body);
    const ownerId = assignOwnerId(req.user!);
    let imported = 0;
    for (const row of rows) {
      await prisma.inventoryItem.upsert({
        where: { sku_ownerId: { sku: row.sku, ownerId } },
        create: { ...row, ownerId, tenantId: (await prisma.user.findUnique({ where: { id: req.user!.sub }, select: { tenantId: true } }))?.tenantId ?? undefined },
        update: row,
      });
      imported++;
    }
    res.json({ imported });
  } catch (err) {
    next(err);
  }
});
