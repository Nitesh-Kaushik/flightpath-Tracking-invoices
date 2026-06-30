import { Router } from 'express';
import { requireAuth, requirePermission } from '../../shared/middleware/auth';
import * as inventoryController from './inventory.controller';

export const inventoryRoutes = Router();
inventoryRoutes.use(requireAuth);

inventoryRoutes.get('/', requirePermission('inventory'), inventoryController.list);
inventoryRoutes.get('/export', requirePermission('inventory'), inventoryController.exportInventory);
inventoryRoutes.post('/', requirePermission('inventory'), inventoryController.create);
inventoryRoutes.patch('/:id', requirePermission('inventory'), inventoryController.update);
inventoryRoutes.delete('/:id', requirePermission('inventory'), inventoryController.remove);
inventoryRoutes.post('/import', requirePermission('inventory'), inventoryController.importInventory);
