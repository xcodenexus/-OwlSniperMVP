/**
 * Formats a number to a fixed number of decimal places, removing trailing zeros.
 */
export function formatNumber(value: number, decimals: number = 4): string {
  return parseFloat(value.toFixed(decimals)).toString();
}

/**
 * Formats a SOL balance for display.
 */
export function formatSOL(lamports: number): string {
  const sol = lamports / 1_000_000_000;
  return `${formatNumber(sol, 4)} SOL`;
}

/**
 * Formats a USD value for display.
 */
export function formatUSD(amount: number): string {
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Formats a NGN value for display.
 */
export function formatNGN(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

/**
 * Converts USD to NGN using given rate.
 */
export function usdToNgn(usdAmount: number, ngnRate: number): number {
  return usdAmount * ngnRate;
}

/**
 * Formats a P&L percentage for display with sign and color emoji.
 */
export function formatPnL(percent: number): string {
  const sign = percent >= 0 ? '+' : '';
  const emoji = percent >= 0 ? '🟢' : '🔴';
  return `${emoji} ${sign}${formatNumber(percent, 2)}%`;
}

/**
 * Shortens a Solana address for display.
 * e.g. "7GCihg...mW2hr"
 */
export function shortenAddress(address: string, chars: number = 6): string {
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}
