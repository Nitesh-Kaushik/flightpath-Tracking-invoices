import { Router } from 'express';
import { requirePermission } from '../../shared/middleware/auth';
import * as orderRunsController from './order-runs.controller';

export const orderRunsRoutes = Router();

orderRunsRoutes.get('/', requirePermission('processingOrders'), orderRunsController.list);
orderRunsRoutes.post('/', requirePermission('checkout'), orderRunsController.create);
orderRunsRoutes.post('/:id/otp/manual', requirePermission('processingOrders'), orderRunsController.submitManualOtp);
orderRunsRoutes.post('/:id/retry', requirePermission('processingOrders'), orderRunsController.retry);
