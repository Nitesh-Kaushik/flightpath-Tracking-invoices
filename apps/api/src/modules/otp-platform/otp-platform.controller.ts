import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as otpPlatformService from './otp-platform.service';

export const getStatus = asyncHandler(async (_req: Request, res: Response) => {
  res.json(otpPlatformService.getStatus());
});

export const getConfig = asyncHandler(async (_req: Request, res: Response) => {
  const result = await otpPlatformService.getConfig();
  res.status(result.status).json(result.body);
});

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const result = await otpPlatformService.listUsers(req.query as Record<string, unknown>);
  res.status(result.status).json(result.body);
});

export const getUserOtpInfo = asyncHandler(async (req: Request, res: Response) => {
  const result = await otpPlatformService.getUserOtpInfo(paramId(req));
  res.status(result.status).json(result.body);
});
