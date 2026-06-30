import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as tenantsService from './tenants.service';

export const list = asyncHandler(async (_req: Request, res: Response) => {
  const body = await tenantsService.listTenants();
  res.json(body);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const result = await tenantsService.createTenant(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const result = await tenantsService.updateTenant(req.user!, paramId(req), req.body);
  res.status(result.status).json(result.body);
});

export const renew = asyncHandler(async (req: Request, res: Response) => {
  const result = await tenantsService.renewTenant(req.user!, paramId(req), req.body);
  res.status(result.status).json(result.body);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const result = await tenantsService.deleteTenant(req.user!, paramId(req));
  res.status(result.status).json(result.body);
});
