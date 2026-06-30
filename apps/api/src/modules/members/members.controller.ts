import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as membersService from './members.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  const body = await membersService.listMembers(req.user);
  res.json(body);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const result = await membersService.createMember(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const result = await membersService.updateMember(req.user!, paramId(req), req.body);
  res.status(result.status).json(result.body);
});

export const updatePermissions = asyncHandler(async (req: Request, res: Response) => {
  const result = await membersService.updatePermissions(req.user!, paramId(req), req.body);
  res.status(result.status).json(result.body);
});

export const toggle = asyncHandler(async (req: Request, res: Response) => {
  const result = await membersService.toggleMember(req.user!, paramId(req));
  res.status(result.status).json(result.body);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const result = await membersService.deleteMember(req.user!, paramId(req));
  res.status(result.status).json(result.body);
});
