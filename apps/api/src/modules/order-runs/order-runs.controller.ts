import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as orderRunsService from './order-runs.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  res.json(await orderRunsService.listOrderRuns(req.user!));
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const result = await orderRunsService.createOrderRun(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const submitManualOtp = asyncHandler(async (req: Request, res: Response) => {
  const result = await orderRunsService.submitManualOtp(req.user!, paramId(req), req.body, res);
  if (result) res.status(result.status).json(result.body);
});

export const retry = asyncHandler(async (req: Request, res: Response) => {
  const result = await orderRunsService.retryOrderRun(req.user!, paramId(req), res);
  if (result) res.status(result.status).json(result.body);
});
