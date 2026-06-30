import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import * as settingsService from './settings.service';

export const getConcurrency = asyncHandler(async (_req: Request, res: Response) => {
  res.json(await settingsService.getConcurrency());
});

export const updateConcurrency = asyncHandler(async (req: Request, res: Response) => {
  res.json(await settingsService.updateConcurrency(req.body));
});

export const getApkStatus = asyncHandler(async (_req: Request, res: Response) => {
  res.json(await settingsService.getApkStatus());
});
