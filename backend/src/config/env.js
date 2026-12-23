import dotenv from 'dotenv';
dotenv.config();

const isProd = process.env.NODE_ENV === 'production';
if (isProd && !process.env.JWT_SECRET) throw new Error('JWT_SECRET must be set in production');

export const env = {
  isProd,
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/worksync',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpires: process.env.JWT_EXPIRES_IN || '7d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  cronSecret: process.env.CRON_SECRET || '',
  groqKey: process.env.GROQ_API_KEY || '',
  strictWorkflow: process.env.STRICT_WORKFLOW === 'true',
  groqModel: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
};
