import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/middleware/async-handler';
import { paramId } from '../../shared/utils/params';
import * as giftCardsService from './gift-cards.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  res.json(await giftCardsService.listGiftCards(req.user!));
});

export const exportGiftCards = asyncHandler(async (req: Request, res: Response) => {
  await giftCardsService.exportGiftCards(req.user!, res);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const result = await giftCardsService.createGiftCard(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const result = await giftCardsService.deleteGiftCard(req.user!, paramId(req), res);
  if (result) res.status(result.status).json(result.body);
});

export const importGiftCards = asyncHandler(async (req: Request, res: Response) => {
  const result = await giftCardsService.importGiftCards(req.user!, req.body);
  res.status(result.status).json(result.body);
});

export const runAutomation = asyncHandler(async (req: Request, res: Response) => {
  const result = await giftCardsService.runGiftCardAutomation(req.user!, req.body);
  res.status(result.status).json(result.body);
});
