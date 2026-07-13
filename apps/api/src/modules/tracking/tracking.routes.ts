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
