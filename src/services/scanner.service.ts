import { Connection, PublicKey } from '@solana/web3.js';
import { env } from '../config/env';
import { CONSTANTS } from '../config/constants';
import { fetchTokenAsset } from '../utils/helius';

export interface ScanCheck {
  label: string;
  passed: boolean;
  detail: string;
  points: number;
}

export interface ScanResult {
  tokenAddress: string;
  name: string;
  symbol: string;
  decimals: number;
  supply: number | null;
  mintAuthorityRevoked: boolean | null;  // null = data unavailable
  freezeAuthorityRevoked: boolean | null;
  topHoldersPercent: number | null;
  priceUsd: number | null;
  score: number;        // 0–100 normalised
  rating: 'SAFE' | 'CAUTION' | 'DANGER';
  checks: ScanCheck[];
}

// ─── Data fetchers ────────────────────────────────────────────────────────────

async function getTopHoldersPercent(
  tokenAddress: string,
  supply: number
): Promise<number | null> {
  if (supply <= 0) return null;
  try {
    const connection = new Connection(CONSTANTS.SOLANA_RPC_URL(env.HELIUS_API_KEY));
    const result = await connection.getTokenLargestAccounts(new PublicKey(tokenAddress));
    const top10 = result.value.slice(0, 10);
    const top10Total = top10.reduce((sum, acc) => sum + Number(acc.amount), 0);
    return (top10Total / supply) * 100;
  } catch {
    return null;
  }
}

async function getTokenPrice(tokenAddress: string): Promise<number | null> {
  try {
    const res = await fetch(`https://api.jup.ag/price/v2?ids=${tokenAddress}`);
    if (!res.ok) return null;
    const data = await res.json() as { data?: Record<string, { price?: number }> };
    return data?.data?.[tokenAddress]?.price ?? null;
  } catch {
    return null;
  }
}

async function checkJupiterLiquidity(tokenAddress: string): Promise<boolean> {
  // A successful quote for 0.01 SOL confirms the token is tradeable on Jupiter.
  try {
    const url =
      `${CONSTANTS.JUPITER_QUOTE_URL}` +
      `?inputMint=${CONSTANTS.SOL_MINT}` +
      `&outputMint=${tokenAddress}` +
      `&amount=10000000` + // 0.01 SOL in lamports
      `&slippageBps=1000`;
    const res = await fetch(url);
    if (!res.ok) return false;
    const data = await res.json() as { outAmount?: string; error?: string };
    return !!data.outAmount && !data.error;
  } catch {
    return false;
  }
}

// ─── Scanner ──────────────────────────────────────────────────────────────────

export async function scanToken(tokenAddress: string): Promise<ScanResult> {
  // Fetch all data in parallel
  const [asset, priceUsd, hasLiquidity] = await Promise.all([
    fetchTokenAsset(tokenAddress),
    getTokenPrice(tokenAddress),
    checkJupiterLiquidity(tokenAddress),
  ]);

  // Top holders needs supply from asset — fetch sequentially only if we have asset
  const topHoldersPercent =
    asset && asset.supply > 0
      ? await getTopHoldersPercent(tokenAddress, asset.supply)
      : null;

  // ── Build checks ────────────────────────────────────────────────────────────
  const checks: ScanCheck[] = [];
  let rawScore = 0;
  let possibleScore = 0;

  function addCheck(
    label: string,
    passed: boolean,
    passDetail: string,
    failDetail: string,
    points: number
  ) {
    checks.push({ label, passed, detail: passed ? passDetail : failDetail, points });
    possibleScore += points;
    if (passed) rawScore += points;
  }

  if (asset !== null) {
    addCheck(
      'Mint Authority',
      asset.mintAuthority === null,
      'Revoked — no new tokens can be minted',
      'Active — creator can mint unlimited tokens',
      35
    );

    addCheck(
      'Freeze Authority',
      asset.freezeAuthority === null,
      'Revoked — tokens cannot be frozen',
      'Active — creator can freeze your tokens',
      20
    );
  }

  if (topHoldersPercent !== null) {
    addCheck(
      'Holder Distribution',
      topHoldersPercent <= 50,
      `Top 10 holders own ${topHoldersPercent.toFixed(1)}% — well distributed`,
      `Top 10 holders own ${topHoldersPercent.toFixed(1)}% — high concentration risk`,
      25
    );
  }

  addCheck(
    'Jupiter Liquidity',
    hasLiquidity,
    'Tradeable on Jupiter',
    'No liquidity found — may not be sellable',
    15
  );

  addCheck(
    'Token Metadata',
    !!(asset?.name && asset.name !== 'Unknown Token'),
    `Name: ${asset?.name ?? '?'}, Symbol: ${asset?.symbol ?? '?'}`,
    'No metadata — anonymous token',
    5
  );

  const score = possibleScore > 0 ? Math.round((rawScore / possibleScore) * 100) : 0;
  const rating: ScanResult['rating'] =
    score >= 75 ? 'SAFE' : score >= 45 ? 'CAUTION' : 'DANGER';

  return {
    tokenAddress,
    name: asset?.name ?? 'Unknown Token',
    symbol: asset?.symbol ?? '???',
    decimals: asset?.decimals ?? 6,
    supply: asset?.supply ?? null,
    mintAuthorityRevoked: asset ? asset.mintAuthority === null : null,
    freezeAuthorityRevoked: asset ? asset.freezeAuthority === null : null,
    topHoldersPercent,
    priceUsd,
    score,
    rating,
    checks,
  };
}
