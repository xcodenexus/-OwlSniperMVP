import * as dotenv from 'dotenv';
dotenv.config();

function requireEnv(key: string): string {
  const val = process.env[key];
  if (!val) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return val;
}

export const env = {
  BOT_TOKEN: requireEnv('BOT_TOKEN'),
  HELIUS_API_KEY: requireEnv('HELIUS_API_KEY'),
  ENCRYPTION_KEY: requireEnv('ENCRYPTION_KEY'),
  DATABASE_PATH: process.env.DATABASE_PATH || './owlsniper.db',
  FEE_WALLET_ADDRESS: process.env.FEE_WALLET_ADDRESS || '',
  ADMIN_CHAT_ID: process.env.ADMIN_CHAT_ID || '',  // optional: Telegram chat ID for error alerts
  NODE_ENV: process.env.NODE_ENV || 'development',
};
