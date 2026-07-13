import { Router } from 'express';
import { requireAuth } from '../../shared/middleware/auth';
import * as otpSessionsController from './otp-sessions.controller';

export const otpSessionsRoutes = Router();

otpSessionsRoutes.get('/pending', otpSessionsController.listPending);
otpSessionsRoutes.post('/:id/subscribe', otpSessionsController.subscribe);
otpSessionsRoutes.get('/', requireAuth, otpSessionsController.listAll);
otpSessionsRoutes.post('/:id/manual', requireAuth, otpSessionsController.submitManual);
