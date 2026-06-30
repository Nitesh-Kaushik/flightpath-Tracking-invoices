import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import * as authService from './auth.service';

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.login(req.body);
  res.status(result.status).json(result.body);
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.refresh(req.body);
  res.status(result.status).json(result.body);
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.getMe(req.user!.sub);
  res.status(result.status).json(result.body);
});

export const changeCredentials = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.changeCredentials(req.user!.sub, req.body);
  res.status(result.status).json(result.body);
});

export const bootstrap = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.bootstrap(req.body);
  res.status(result.status).json(result.body);
});
