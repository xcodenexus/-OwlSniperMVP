import { CONSTANTS } from '../config/constants';

/** Returns the fee in lamports for a given SOL input (in lamports). */
export function calculateFeeLamports(solLamports: number): number {
  return Math.floor(solLamports * CONSTANTS.TRADE_FEE_PERCENT);
}

/** Returns the net SOL lamports after deducting the 1% fee. */
export function netLamportsAfterFee(solLamports: number): number {
  return solLamports - calculateFeeLamports(solLamports);
}
