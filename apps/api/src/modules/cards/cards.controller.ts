import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as cardsService from './cards.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  res.json(await cardsService.listCards(req.user!));
});

export const exportCards = asyncHandler(async (req: Request, res: Response) => {
  await cardsService.exportCards(req.user!, res);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const result = await cardsService.createCard(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const result = await cardsService.updateCard(req.user!, paramId(req), req.body, res);
  if (result) res.status(result.status).json(result.body);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const result = await cardsService.deleteCard(req.user!, paramId(req), res);
  if (result) res.status(result.status).json(result.body);
});

export const importCards = asyncHandler(async (req: Request, res: Response) => {
  const result = await cardsService.importCards(req.user!, req.body);
  res.status(result.status).json(result.body);
});
