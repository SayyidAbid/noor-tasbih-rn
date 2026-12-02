import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri:
    process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/noor_tasbih',
  jwtSecret:
    process.env.JWT_SECRET || 'dev-only-change-me-in-production-secret-key',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  corsOrigin: process.env.CORS_ORIGIN || '*',
} as const;
