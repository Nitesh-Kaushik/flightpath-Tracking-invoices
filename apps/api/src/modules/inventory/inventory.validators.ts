import { z } from 'zod';

export const InventorySchema = z.object({
  sku: z.string().min(1),
  productName: z.string().min(1),
  purchasedQty: z.coerce.number().int().min(0).default(0),
  assignedQty: z.coerce.number().int().min(0).default(0),
  returnedQty: z.coerce.number().int().min(0).default(0),
  notes: z.string().optional().nullable(),
});

export const ImportInventorySchema = z.array(InventorySchema);
