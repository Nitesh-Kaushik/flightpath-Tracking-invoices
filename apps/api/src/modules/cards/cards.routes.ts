import { Router } from 'express';
import { requireAuth, requirePermission } from '../../shared/middleware/auth';
import * as cardsController from './cards.controller';

export const cardsRoutes = Router();
cardsRoutes.use(requireAuth);

cardsRoutes.get('/', requirePermission('cards'), cardsController.list);
cardsRoutes.get('/export', requirePermission('cards'), cardsController.exportCards);
cardsRoutes.post('/', requirePermission('cards'), cardsController.create);
cardsRoutes.patch('/:id', requirePermission('cards'), cardsController.update);
cardsRoutes.delete('/:id', requirePermission('cards'), cardsController.remove);
cardsRoutes.post('/import', requirePermission('cards'), cardsController.importCards);
