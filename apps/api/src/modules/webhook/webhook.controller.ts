import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import * as webhookService from './webhook.service';

export const handleOtp = asyncHandler(async (req: Request, res: Response) => {
  const result = await webhookService.handleOtpWebhook(req.headers as Record<string, unknown>, req.body);
  res.status(result.status).json(result.body);
});

export const handleApkHeartbeat = asyncHandler(async (req: Request, res: Response) => {
  const result = await webhookService.handleApkHeartbeat(req.headers as Record<string, unknown>, req.body);
  res.status(result.status).json(result.body);
});
