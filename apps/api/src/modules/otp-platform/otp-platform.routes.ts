import { Router } from 'express';
import { requireAuth, requirePermission } from '../../shared/middleware/auth';
import * as otpPlatformController from './otp-platform.controller';

export const otpPlatformRoutes = Router();

otpPlatformRoutes.use(requireAuth, requirePermission('smsApk'));

otpPlatformRoutes.get('/status', otpPlatformController.getStatus);
otpPlatformRoutes.get('/config', otpPlatformController.getConfig);
otpPlatformRoutes.get('/users', otpPlatformController.listUsers);
otpPlatformRoutes.get('/users/:id/otp-info', otpPlatformController.getUserOtpInfo);
