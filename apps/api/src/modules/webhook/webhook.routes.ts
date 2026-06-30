import { Router } from 'express';
import { otpLimiter } from './webhook.validators';
import * as webhookController from './webhook.controller';

export const webhookRoutes = Router();

webhookRoutes.post('/otp', otpLimiter, webhookController.handleOtp);
webhookRoutes.post('/apk/heartbeat', webhookController.handleApkHeartbeat);
