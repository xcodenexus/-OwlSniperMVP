import { Keypair } from '@solana/web3.js';
import bs58 from 'bs58';
import { encrypt, decrypt } from '../utils/crypto';
import { env } from '../config/env';
import {
  createWallet,
  getWalletByTelegramId,
  WalletRow,
} from '../db/database';

export interface WalletInfo {
  id: number;
  telegramId: string;
  publicKey: string;
  createdAt: number;
}

/**
 * Creates a new Solana wallet for a Telegram user and stores it encrypted in the DB.
 * If the user already has a wallet, returns their existing one.
 */
export async function getOrCreateWallet(telegramId: string): Promise<WalletInfo> {
  const existing = getWalletByTelegramId(telegramId);
  if (existing) {
    return {
      id: existing.id,
      telegramId: existing.telegram_id,
      publicKey: existing.public_key,
      createdAt: existing.created_at,
    };
  }

  // Generate a fresh Solana keypair
  const keypair = Keypair.generate();
  const publicKey = keypair.publicKey.toBase58();
  const privateKeyBase58 = bs58.encode(keypair.secretKey);

  // Encrypt the private key before storing
  const encryptedPrivateKey = encrypt(privateKeyBase58, env.ENCRYPTION_KEY);

  const wallet = createWallet(telegramId, publicKey, encryptedPrivateKey);

  console.log(`✅ Wallet created for user ${telegramId}: ${publicKey}`);

  return {
    id: wallet.id,
    telegramId: wallet.telegram_id,
    publicKey: wallet.public_key,
    createdAt: wallet.created_at,
  };
}

/**
 * Decrypts and returns the Keypair for a wallet row.
 * Private key is only in memory for the duration of the transaction.
 */
export function decryptKeypair(walletRow: WalletRow): Keypair {
  const privateKeyBase58 = decrypt(walletRow.encrypted_private_key, env.ENCRYPTION_KEY);
  const secretKey = bs58.decode(privateKeyBase58);
  return Keypair.fromSecretKey(secretKey);
}

/**
 * Returns a wallet row for a telegram user, or null if they don't have one.
 */
export function getWallet(telegramId: string): WalletRow | null {
  return getWalletByTelegramId(telegramId);
}

/**
 * Returns the exported private key in base58 format for the /export command.
 * This is the raw key the user needs to import into other wallets.
 * ⚠️ Only call this when the user explicitly requests /export.
 */
export function exportPrivateKey(walletRow: WalletRow): string {
  return decrypt(walletRow.encrypted_private_key, env.ENCRYPTION_KEY);
}
