import { Router } from 'express';
import { requirePermission } from '../../shared/middleware/auth';
import * as trackingController from './tracking.controller';

export const trackingRoutes = Router();

trackingRoutes.get('/recent', requirePermission('tracking'), trackingController.listRecent);
trackingRoutes.get('/fast', requirePermission('tracking'), trackingController.listFast);
trackingRoutes.post('/fast', requirePermission('tracking'), trackingController.createFast);
trackingRoutes.get('/merged', requirePermission('tracking'), trackingController.listMerged);
trackingRoutes.get('/export', requirePermission('tracking'), trackingController.exportTracking);
trackingRoutes.post('/scrape', requirePermission('tracking'), trackingController.scrapeTracking);
trackingRoutes.patch('/:id/return-refund', requirePermission('tracking'), trackingController.updateReturnRefund);
trackingRoutes.get('/sync', requirePermission('tracking'), trackingController.listSyncRuns);
trackingRoutes.post('/sync', requirePermission('tracking'), trackingController.runSync);
trackingRoutes.get('/sync/:id/otp/pending', requirePermission('tracking'), trackingController.pendingOtp);
trackingRoutes.post('/sync/:id/otp/manual', requirePermission('tracking'), trackingController.submitManualOtp);
trackingRoutes.post('/sync/cancel-all', requirePermission('tracking'), trackingController.cancelAllSync);
trackingRoutes.post('/sync/:id/cancel', requirePermission('tracking'), trackingController.cancelSync);
trackingRoutes.delete('/sync/:id', requirePermission('tracking'), trackingController.deleteSync);
