import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as trackingService from './tracking.service';

export const listRecent = asyncHandler(async (req: Request, res: Response) => {
  res.json(await trackingService.listRecent(req.user!, req.query));
});

export const listFast = asyncHandler(async (req: Request, res: Response) => {
  res.json(await trackingService.listFast(req.user!, req.query));
});

export const createFast = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.createFast(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const listMerged = asyncHandler(async (req: Request, res: Response) => {
  res.json(await trackingService.listMerged(req.user!, req.query));
});

export const exportTracking = asyncHandler(async (req: Request, res: Response) => {
  await trackingService.exportTracking(req.user!, res);
});

export const updateReturnRefund = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.updateReturnRefund(req.user!, paramId(req), req.body, res);
  if (result) res.status(result.status).json(result.body);
});

/** Legacy/agent path: shallow My Orders scrape via DesktopAutomationJob TRACKING_SCRAPE */
export const scrapeTracking = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.scrapeTracking(req.user!, req.body);
  res.status(result.status).json(result.body);
});

/** POST /sync — Tracking tab "Run": Orders → See All Updates (Vishal) */
export const runSync = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.runTrackingSync(req.user!, req.body);
  res.status(result.status).json(result.body);
});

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

export const cancelSync = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.cancelTrackingSync(req.user!, paramId(req));
  res.status(result.status).json(result.body);
});

export const cancelAllSync = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.cancelAllTrackingSync(req.user!);
  res.status(result.status).json(result.body);
});

export const deleteSync = asyncHandler(async (req: Request, res: Response) => {
  const result = await trackingService.deleteTrackingSyncRun(req.user!, paramId(req), res);
  if (result) res.status(result.status).json(result.body);
});
