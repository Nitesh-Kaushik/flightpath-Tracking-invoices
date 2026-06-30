import { Router } from 'express';
import { requireAuth, requirePermission } from '../../shared/middleware/auth';
import * as couponsController from './coupons.controller';

export const couponsRoutes = Router();
couponsRoutes.use(requireAuth);

couponsRoutes.get('/', requirePermission('couponsSuperCoins'), couponsController.list);
couponsRoutes.get('/export', requirePermission('couponsSuperCoins'), couponsController.exportCoupons);
couponsRoutes.post('/', requirePermission('couponsSuperCoins'), couponsController.create);
couponsRoutes.delete('/:id', requirePermission('couponsSuperCoins'), couponsController.remove);
couponsRoutes.post('/import', requirePermission('couponsSuperCoins'), couponsController.importCoupons);
couponsRoutes.post('/refresh-supercoins', requirePermission('couponsSuperCoins'), couponsController.refreshSupercoins);
