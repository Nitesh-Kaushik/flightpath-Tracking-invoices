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

/** POST /sync — Tracking tab "Run" button: enqueue Orders -> See All Updates scrape */
export const runSync = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.runTrackingSync(req.user!, req.body);
  res.status(result.status).json(result.body);
});

/** GET /sync — recent sync runs (for live status polling / history) */
export const listSyncRuns = asyncHandler(async (req: Request, res: Response) => {
  res.json(await trackingService.listTrackingSyncRuns(req.user!));
});

export const pendingOtp = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.getPendingOtp(req.user!, paramId(req), res);
  if (result) res.status(result.status).json(result.body);
});

export const submitManualOtp = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.submitManualOtp(req.user!, paramId(req), req.body, res);
  if (result) res.status(result.status).json(result.body);
});

/** POST /sync/:id/cancel — Stop button for one sync run */
export const cancelSync = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.cancelTrackingSync(req.user!, paramId(req));
  res.status(result.status).json(result.body);
});

/** POST /sync/cancel-all — master Stop All button */
export const cancelAllSync = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.cancelAllTrackingSync(req.user!);
  res.status(result.status).json(result.body);
});
