import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as accountsService from './accounts.service';

/** Thin HTTP layer — delegates to accounts.service.ts */
export const list = asyncHandler(async (req: Request, res: Response) => {
  const body = await accountsService.listAccounts(req.user!);
  res.json(body);
});

export const exportAccounts = asyncHandler(async (req: Request, res: Response) => {
  await accountsService.exportAccounts(req.user!, res);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const result = await accountsService.createAccount(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const result = await accountsService.updateAccount(req.user!, paramId(req), req.body, res);
  if (result) res.status(result.status).json(result.body);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const result = await accountsService.deleteAccount(req.user!, paramId(req), res);
  if (result) res.status(result.status).json(result.body);
});

export const importAccounts = asyncHandler(async (req: Request, res: Response) => {
  const result = await accountsService.importAccounts(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const getImportTemplate = asyncHandler(async (_req: Request, res: Response) => {
  accountsService.getImportTemplate(res);
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await accountsService.loginAccounts(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const listBalances = asyncHandler(async (req: Request, res: Response) => {
  const body = await accountsService.listAccountBalances(req.user!);
  res.json(body);
});

export const refreshBalances = asyncHandler(async (req: Request, res: Response) => {
  const result = await accountsService.refreshAccountBalances(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const syncOtpKeys = asyncHandler(async (req: Request, res: Response) => {
  const result = await accountsService.syncOtpKeys(req.user!);
  res.status(result.status).json(result.body);
});
