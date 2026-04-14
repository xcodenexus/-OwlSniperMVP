import { Connection, PublicKey } from '@solana/web3.js';
import { CONSTANTS } from '../config/constants';
import { env } from '../config/env';
import { fetchWalletAssets } from '../utils/helius';
import { getTokenPnLData } from '../db/database';

export interface TokenHolding {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  balanceRaw: number;    // raw units (for sell calculations)
  balance: number;       // human-readable
  priceUsd: number | null;
  valueUsd: number | null;
  pnlPct: number | null; // vs. USD cost basis from DB
  costBasisUsd: number;
}

export interface Portfolio {
  solBalance: number;       // in SOL
  solValueUsd: number | null;
  holdings: TokenHolding[];
  totalValueUsd: number | null;
}

async function fetchJupiterPrices(mints: string[]): Promise<Record<string, number>> {
  if (mints.length === 0) return {};
  try {
    const ids = mints.join(',');
    const res = await fetch(`https://api.jup.ag/price/v2?ids=${ids}`);
    if (!res.ok) return {};
    const json = await res.json() as { data?: Record<string, { price?: string }> };
    const prices: Record<string, number> = {};
    for (const [mint, info] of Object.entries(json.data ?? {})) {
      const p = parseFloat(info.price ?? '0');
      if (p > 0) prices[mint] = p;
    }
    return prices;
  } catch {
    return {};
  }
}

export async function getPortfolio(
  walletId: number,
  publicKey: string,
): Promise<Portfolio> {
  const connection = new Connection(CONSTANTS.SOLANA_RPC_URL(env.HELIUS_API_KEY), 'confirmed');

  const [solLamports, assets] = await Promise.all([
    connection.getBalance(new PublicKey(publicKey)),
    fetchWalletAssets(publicKey),
  ]);

  const solBalance = solLamports / 1_000_000_000;

  // Fetch prices for all tokens + SOL in one call
  const tokenMints = assets.map(a => a.address);
  const allMints = [CONSTANTS.SOL_MINT, ...tokenMints];
  const prices = await fetchJupiterPrices(allMints);

  const solPriceUsd = prices[CONSTANTS.SOL_MINT] ?? null;

  const holdings: TokenHolding[] = assets
    .map(asset => {
      const raw = (asset as typeof asset & { balance: number }).balance ?? 0;
      const balance = raw / Math.pow(10, asset.decimals);
      if (balance <= 0) return null;

      const priceUsd = prices[asset.address] ?? null;
      const valueUsd = priceUsd !== null ? balance * priceUsd : null;

      const pnlData = getTokenPnLData(walletId, asset.address);
      const pnlPct =
        valueUsd !== null && pnlData.totalUsdSpent > 0
          ? ((valueUsd - pnlData.totalUsdSpent) / pnlData.totalUsdSpent) * 100
          : null;

      return {
        address: asset.address,
        symbol: asset.symbol,
        name: asset.name,
        decimals: asset.decimals,
        balanceRaw: raw,
        balance,
        priceUsd,
        valueUsd,
        pnlPct,
        costBasisUsd: pnlData.totalUsdSpent,
      } as TokenHolding;
    })
    .filter((h): h is TokenHolding => h !== null);

  const totalValueUsd =
    solPriceUsd !== null || holdings.some(h => h.valueUsd !== null)
      ? (solPriceUsd ? solBalance * solPriceUsd : 0) +
        holdings.reduce((sum, h) => sum + (h.valueUsd ?? 0), 0)
      : null;

  return {
    solBalance,
    solValueUsd: solPriceUsd ? solBalance * solPriceUsd : null,
    holdings,
    totalValueUsd,
  };
}
