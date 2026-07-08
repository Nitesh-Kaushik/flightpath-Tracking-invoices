import { Router } from 'express';
import { requireAuth, requirePermission } from '../../shared/middleware/auth';
import * as giftCardsController from './gift-cards.controller';

export const giftCardsRoutes = Router();
giftCardsRoutes.use(requireAuth);

giftCardsRoutes.get('/', requirePermission('giftCards'), giftCardsController.list);
giftCardsRoutes.get('/export', requirePermission('giftCards'), giftCardsController.exportGiftCards);
giftCardsRoutes.post('/', requirePermission('giftCards'), giftCardsController.create);
giftCardsRoutes.delete('/:id', requirePermission('giftCards'), giftCardsController.remove);
giftCardsRoutes.post('/import', requirePermission('giftCards'), giftCardsController.importGiftCards);
giftCardsRoutes.post('/run-automation', requirePermission('giftCards'), giftCardsController.runAutomation);
