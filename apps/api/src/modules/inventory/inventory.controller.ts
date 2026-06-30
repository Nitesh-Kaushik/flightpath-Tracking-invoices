import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as inventoryService from './inventory.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  res.json(await inventoryService.listInventory(req.user!));
});

export const exportInventory = asyncHandler(async (req: Request, res: Response) => {
  await inventoryService.exportInventory(req.user!, res);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const result = await inventoryService.createInventory(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const result = await inventoryService.updateInventory(req.user!, paramId(req), req.body, res);
  if (result) res.status(result.status).json(result.body);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const result = await inventoryService.deleteInventory(req.user!, paramId(req), res);
  if (result) res.status(result.status).json(result.body);
});

export const importInventory = asyncHandler(async (req: Request, res: Response) => {
  const result = await inventoryService.importInventory(req.user!, req.body);
  res.status(result.status).json(result.body);
});
