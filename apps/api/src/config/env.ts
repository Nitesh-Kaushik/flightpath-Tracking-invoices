export const env = {
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  PORT: Number(process.env.PORT ?? 4000),
  JWT_SECRET: process.env.JWT_SECRET ?? 'dev-secret-change-me',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret',
  REDIS_URL: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
  SOCKET_CORS_ORIGIN: process.env.SOCKET_CORS_ORIGIN ?? 'http://localhost:3000',
  OTP_WEBHOOK_SECRET: process.env.OTP_WEBHOOK_SECRET ?? '',
  OTP_PLATFORM_URL: process.env.OTP_PLATFORM_URL?.trim() ?? '',
  OTP_PLATFORM_ADMIN_EMAIL:
    process.env.OTP_PLATFORM_ADMIN_EMAIL?.trim() ||
    process.env.OTP_ADMIN_EMAIL?.trim() ||
    process.env.ADMIN_EMAIL?.trim() ||
    '',
  OTP_PLATFORM_ADMIN_PASSWORD:
    process.env.OTP_PLATFORM_ADMIN_PASSWORD?.trim() ||
    process.env.OTP_ADMIN_PASSWORD?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    '',
  ALLOW_BOOTSTRAP: process.env.ALLOW_BOOTSTRAP ?? '',
} as const;
