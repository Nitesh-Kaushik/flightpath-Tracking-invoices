import multer from 'multer';
import { Router } from 'express';
import { requirePermission } from '../../shared/middleware/auth';
import * as invoicesController from './invoices.controller';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

export const invoicesRoutes = Router();

invoicesRoutes.get('/', requirePermission('invoiceOrders'), invoicesController.list);
invoicesRoutes.post('/parse', requirePermission('invoices'), upload.array('pdfs', 50), invoicesController.parse);
