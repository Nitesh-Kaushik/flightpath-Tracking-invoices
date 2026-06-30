import { Router } from 'express';
import { requireAuth } from '../../shared/middleware/auth';
import * as authController from './auth.controller';

export const authRoutes = Router();

authRoutes.post('/login', authController.login);
authRoutes.post('/refresh', authController.refresh);
authRoutes.get('/me', requireAuth, authController.getMe);
authRoutes.patch('/credentials', requireAuth, authController.changeCredentials);
authRoutes.post('/bootstrap', authController.bootstrap);
