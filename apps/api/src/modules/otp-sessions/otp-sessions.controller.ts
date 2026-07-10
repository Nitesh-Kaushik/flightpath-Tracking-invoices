import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as otpSessionsService from './otp-sessions.service';

export const listPending = asyncHandler(async (req: Request, res: Response) => {
  const result = await otpSessionsService.listPending(req.headers as Record<string, unknown>);
  res.status(result.status).json(result.body);
});

export const subscribe = asyncHandler(async (req: Request, res: Response) => {
  const result = await otpSessionsService.subscribe(paramId(req), req.headers as Record<string, unknown>);
  res.status(result.status).json(result.body);
});

export const listAll = asyncHandler(async (_req: Request, res: Response) => {
  const result = await otpSessionsService.listAll();
  res.status(result.status).json(result.body);
});

export const submitManual = asyncHandler(async (req: Request, res: Response) => {
  const result = await otpSessionsService.submitManual(paramId(req), req.body);
  res.status(result.status).json(result.body);
});
