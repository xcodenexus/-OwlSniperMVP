import { PublicKey } from '@solana/web3.js';

/**
 * Returns true if the string is a valid Solana public key (base58, 32 bytes).
 */
export function isValidSolanaAddress(address: string): boolean {
  try {
    const key = new PublicKey(address);
    return PublicKey.isOnCurve(key.toBytes());
  } catch {
    return false;
  }
}

/**
 * Returns a Solscan explorer URL for an address.
 */
export function addressExplorerUrl(address: string): string {
  return `https://solscan.io/address/${address}`;
}

/**
 * Returns a Solscan explorer URL for a transaction signature.
 */
export function txExplorerUrl(signature: string): string {
  return `https://solscan.io/tx/${signature}`;
}
