import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as trackingService from './tracking.service';

export const listRecent = asyncHandler(async (req: Request, res: Response) => {
  res.json(await trackingService.listRecent(req.user!));
});

export const listFast = asyncHandler(async (req: Request, res: Response) => {
  res.json(await trackingService.listFast(req.user!));
});

export const createFast = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.createFast(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const listMerged = asyncHandler(async (req: Request, res: Response) => {
  res.json(await trackingService.listMerged(req.user!));
});

export const exportTracking = asyncHandler(async (req: Request, res: Response) => {
  await trackingService.exportTracking(req.user!, res);
});

export const updateReturnRefund = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.updateReturnRefund(req.user!, paramId(req), req.body, res);
  if (result) res.status(result.status).json(result.body);
});

export const scrapeTracking = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.scrapeTracking(req.user!, req.body);
  res.status(result.status).json(result.body);
});
