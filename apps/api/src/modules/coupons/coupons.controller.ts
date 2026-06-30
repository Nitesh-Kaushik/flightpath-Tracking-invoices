import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as couponsService from './coupons.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  res.json(await couponsService.listCoupons(req.user!));
});

export const exportCoupons = asyncHandler(async (req: Request, res: Response) => {
  await couponsService.exportCoupons(req.user!, res);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const result = await couponsService.createCoupon(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const result = await couponsService.deleteCoupon(req.user!, paramId(req));
  res.status(result.status).json(result.body);
});

export const importCoupons = asyncHandler(async (req: Request, res: Response) => {
  const result = await couponsService.importCoupons(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const refreshSupercoins = asyncHandler(async (req: Request, res: Response) => {
  const result = await couponsService.refreshSupercoins(req.user!);
  res.status(result.status).json(result.body);
});
