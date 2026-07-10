import { Router } from 'express';
import { requirePermission } from '../../shared/middleware/auth';
import * as orderRunsController from './order-runs.controller';

export const orderRunsRoutes = Router();

orderRunsRoutes.get('/', requirePermission('processingOrders'), orderRunsController.list);
orderRunsRoutes.post('/', requirePermission('checkout'), orderRunsController.create);
orderRunsRoutes.post('/import', requirePermission('checkout'), orderRunsController.importCsv);
orderRunsRoutes.post('/run-batch', requirePermission('processingOrders'), orderRunsController.runBatch);
orderRunsRoutes.get('/:id/otp/pending', requirePermission('processingOrders'), orderRunsController.pendingOtp);
orderRunsRoutes.post('/:id/otp/manual', requirePermission('processingOrders'), orderRunsController.submitManualOtp);
orderRunsRoutes.get('/:id/bank-offers/pending', requirePermission('processingOrders'), orderRunsController.pendingBankOffers);
orderRunsRoutes.post('/:id/bank-offers/select', requirePermission('processingOrders'), orderRunsController.selectBankOffer);
orderRunsRoutes.post('/:id/run', requirePermission('processingOrders'), orderRunsController.run);
orderRunsRoutes.post('/:id/retry', requirePermission('processingOrders'), orderRunsController.retry);
