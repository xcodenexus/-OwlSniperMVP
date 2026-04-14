import { CONSTANTS } from '../config/constants';
import { insertRateHistory } from '../db/database';

export interface RateData {
  source: string;
  sellRate: number; // NGN per 1 USDT — what you get when cashing out
  buyRate: number;  // NGN per 1 USDT — what you pay when buying USDT
  fetchedAt: number;
}

let cache: RateData | null = null;
let lastFetch = 0;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

async function queryBinanceP2P(tradeType: 'BUY' | 'SELL'): Promise<number | null> {
  // tradeType BUY  = merchants buying USDT from users  = user cashes out (sell rate)
  // tradeType SELL = merchants selling USDT to users   = user buys USDT  (buy rate)
  try {
    const res = await fetch('https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      body: JSON.stringify({
        asset: 'USDT',
        fiat: 'NGN',
        merchantCheck: false,
        page: 1,
        payTypes: [],
        rows: 10,
        tradeType,
      }),
    });

    if (!res.ok) return null;
    const data = await res.json() as { data?: Array<{ adv?: { price?: string } }> };
    const prices = (data?.data ?? [])
      .map(ad => parseFloat(ad.adv?.price ?? '0'))
      .filter(p => p > 0);

    return prices.length ? median(prices) : null;
  } catch (err) {
    console.error(`Binance P2P ${tradeType} fetch failed:`, err);
    return null;
  }
}

async function fetchBinanceRates(): Promise<RateData | null> {
  const [sellRate, buyRate] = await Promise.all([
    queryBinanceP2P('BUY'),  // merchants buying USDT = user's cash-out rate
    queryBinanceP2P('SELL'), // merchants selling USDT = user's purchase rate
  ]);

  if (!sellRate) return null;

  return {
    source: 'Binance P2P',
    sellRate,
    buyRate: buyRate ?? sellRate * 1.01,
    fetchedAt: Date.now(),
  };
}

async function fetchFallbackRate(): Promise<RateData | null> {
  // Free public API — no key required. Returns USD→NGN rate.
  // USDT ≈ USD so we use this directly as the NGN/USDT rate.
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD');
    if (!res.ok) return null;
    const data = await res.json() as { rates?: Record<string, number>; result?: string };
    if (data.result !== 'success' || !data.rates?.NGN) return null;
    const rate = data.rates.NGN;
    return {
      source: 'ExchangeRate-API',
      sellRate: rate,
      buyRate: rate * 1.01,
      fetchedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

/**
 * Returns the current NGN/USDT rate, using cache if fresh (< 60s).
 * Tries Binance P2P first, falls back to open.er-api.com.
 * Falls back to stale cache if all fetches fail.
 * Throws only if no data has ever been fetched.
 */
export async function getCurrentRate(): Promise<RateData> {
  const now = Date.now();
  if (cache && now - lastFetch < CONSTANTS.RATE_REFRESH_INTERVAL_MS) {
    return cache;
  }

  const rate = (await fetchBinanceRates()) ?? (await fetchFallbackRate());

  if (rate) {
    cache = rate;
    lastFetch = now;

    try {
      insertRateHistory(rate.source, rate.buyRate, rate.sellRate);
    } catch (err) {
      console.error('Failed to log rate to DB:', err);
    }

    return rate;
  }

  if (cache) {
    console.warn('Using stale NGN rate (all fetches failed)');
    return cache;
  }

  throw new Error('Unable to fetch NGN/USDT rate');
}
