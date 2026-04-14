export const CONSTANTS = {
  // Fee settings
  TRADE_FEE_PERCENT: 0.01, // 1%

  // Slippage defaults
  DEFAULT_SLIPPAGE_BPS: 100, // 1% in basis points

  // Rate settings
  RATE_REFRESH_INTERVAL_MS: 60_000, // 60 seconds

  // Rate limiting
  MAX_TRADES_PER_MINUTE: 10,

  // NGN rate sources
  RATE_SOURCES: ['binance', 'bybit', 'quidax'] as const,

  // Solana
  SOLANA_RPC_URL: (apiKey: string) =>
    `https://mainnet.helius-rpc.com/?api-key=${apiKey}`,

  // Jupiter
  JUPITER_QUOTE_URL: 'https://quote-api.jup.ag/v6/quote',
  JUPITER_SWAP_URL: 'https://quote-api.jup.ag/v6/swap',

  // SOL mint address (for quotes)
  SOL_MINT: 'So11111111111111111111111111111111111111112',

  // Buy amount presets (in SOL)
  BUY_PRESETS: [0.1, 0.5, 1.0],
};
