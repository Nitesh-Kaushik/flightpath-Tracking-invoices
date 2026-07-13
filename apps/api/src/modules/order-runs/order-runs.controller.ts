import type { Request, Response } from 'express';
import { ZodError } from 'zod';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as orderRunsService from './order-runs.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  res.json(await orderRunsService.listOrderRuns(req.user!));
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  try {
    const result = await orderRunsService.createOrderRun(req.user!, req.body);
    res.status(result.status).json(result.body);
  } catch (err) {
    if (err instanceof ZodError) {
      res.status(400).json({ error: orderRunsService.formatZodError(err), details: err.flatten() });
      return;
    }
    if (err instanceof Error && err.message.includes('not found')) {
      res.status(400).json({ error: err.message });
      return;
    }
    throw err;
  }
});

export const importCsv = asyncHandler(async (req: Request, res: Response) => {
  try {
    const result = await orderRunsService.importOrderRuns(req.user!, req.body);
    res.status(result.status).json(result.body);
  } catch (err) {
    if (err instanceof ZodError) {
      res.status(400).json({ error: orderRunsService.formatZodError(err) });
      return;
    }
    throw err;
  }
});

export const runBatch = asyncHandler(async (req: Request, res: Response) => {
  try {
    const result = await orderRunsService.runBatchOrderRuns(req.user!, req.body);
    res.status(result.status).json(result.body);
  } catch (err) {
    if (err instanceof ZodError) {
      res.status(400).json({ error: orderRunsService.formatZodError(err) });
      return;
    }
    throw err;
  }
});

export const pendingOtp = asyncHandler(async (req: Request, res: Response) => {
  const result = await orderRunsService.getPendingOtp(req.user!, paramId(req), res);
  if (result) res.status(result.status).json(result.body);
});

export const submitManualOtp = asyncHandler(async (req: Request, res: Response) => {
  const result = await orderRunsService.submitManualOtp(req.user!, paramId(req), req.body, res);
  if (result) res.status(result.status).json(result.body);
});

export const pendingBankOffers = asyncHandler(async (req: Request, res: Response) => {
  const result = await orderRunsService.getPendingBankOffers(req.user!, paramId(req), res);
  if (result) res.status(result.status).json(result.body);
});

export const selectBankOffer = asyncHandler(async (req: Request, res: Response) => {
  try {
    const result = await orderRunsService.selectBankOffer(req.user!, paramId(req), req.body, res);
    if (result) res.status(result.status).json(result.body);
  } catch (err) {
    if (err instanceof ZodError) {
      res.status(400).json({ error: orderRunsService.formatZodError(err) });
      return;
    }
    throw err;
  }
});

export const run = asyncHandler(async (req: Request, res: Response) => {
  const result = await orderRunsService.runOrderRun(req.user!, paramId(req), res);
  if (result) res.status(result.status).json(result.body);
});

export const retry = asyncHandler(async (req: Request, res: Response) => {
  const result = await orderRunsService.retryOrderRun(req.user!, paramId(req), res);
  if (result) res.status(result.status).json(result.body);
});
