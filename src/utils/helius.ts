import { env } from '../config/env';
import { CONSTANTS } from '../config/constants';

export interface TokenMetadata {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
}

/** Full token asset data including authority and supply info for safety scanning. */
export interface TokenAsset extends TokenMetadata {
  supply: number;
  mintAuthority: string | null;  // null = revoked (safer)
  freezeAuthority: string | null; // null = revoked (safer)
}

interface HeliusAssetResponse {
  result?: {
    id?: string;
    content?: { metadata?: { name?: string; symbol?: string } };
    token_info?: {
      decimals?: number;
      supply?: number;
      mint_authority?: string | null;
      freeze_authority?: string | null;
    };
  };
  error?: { message: string };
}

async function callGetAsset(tokenAddress: string): Promise<HeliusAssetResponse | null> {
  try {
    const res = await fetch(CONSTANTS.SOLANA_RPC_URL(env.HELIUS_API_KEY), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'owlsniper',
        method: 'getAsset',
        params: { id: tokenAddress },
      }),
    });
    if (!res.ok) return null;
    return await res.json() as HeliusAssetResponse;
  } catch (err) {
    console.error('Helius getAsset failed:', err);
    return null;
  }
}

/**
 * Fetches basic token metadata (name, symbol, decimals).
 * Returns null if the token is not found or fetch fails.
 */
export async function fetchTokenMetadata(
  tokenAddress: string
): Promise<TokenMetadata | null> {
  const json = await callGetAsset(tokenAddress);
  if (!json || json.error || !json.result) return null;

  const meta = json.result.content?.metadata;
  return {
    address: tokenAddress,
    name: meta?.name?.trim() || 'Unknown Token',
    symbol: meta?.symbol?.trim() || '???',
    decimals: json.result.token_info?.decimals ?? 6,
  };
}

/**
 * Fetches full token asset data including supply and authority info for safety scanning.
 * Returns null if the token is not found or fetch fails.
 */
export async function fetchTokenAsset(
  tokenAddress: string
): Promise<TokenAsset | null> {
  const json = await callGetAsset(tokenAddress);
  if (!json || json.error || !json.result) return null;

  const meta = json.result.content?.metadata;
  const info = json.result.token_info;

  return {
    address: tokenAddress,
    name: meta?.name?.trim() || 'Unknown Token',
    symbol: meta?.symbol?.trim() || '???',
    decimals: info?.decimals ?? 6,
    supply: info?.supply ?? 0,
    // Helius returns the authority address or omits the key entirely when revoked.
    // Treat missing/null/empty as revoked.
    mintAuthority: info?.mint_authority || null,
    freezeAuthority: info?.freeze_authority || null,
  };
}

/**
 * Fetches all fungible token assets owned by a wallet.
 * Uses Helius getAssetsByOwner DAS API.
 */
export async function fetchWalletAssets(ownerAddress: string): Promise<TokenAsset[]> {
  try {
    const res = await fetch(CONSTANTS.SOLANA_RPC_URL(env.HELIUS_API_KEY), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'owlsniper',
        method: 'getAssetsByOwner',
        params: {
          ownerAddress,
          page: 1,
          limit: 1000,
          displayOptions: {
            showFungible: true,
          },
        },
      }),
    });

    if (!res.ok) return [];
    const json = await res.json() as { result?: { items?: any[] } };
    const items = json.result?.items ?? [];

    return items
      .filter((item: any) => item.interface === 'FungibleToken' || item.interface === 'FungibleAsset')
      .map((item: any) => {
        const meta = item.content?.metadata;
        const info = item.token_info;
        return {
          address: item.id,
          name: meta?.name?.trim() || 'Unknown Token',
          symbol: meta?.symbol?.trim() || '???',
          decimals: info?.decimals ?? 6,
          supply: info?.supply ?? 0,
          mintAuthority: info?.mint_authority || null,
          freezeAuthority: info?.freeze_authority || null,
          balance: info?.balance ?? 0, // Inclusion of balance for portfolio
        };
      }) as (TokenAsset & { balance: number })[];
  } catch (err) {
    console.error('Helius getAssetsByOwner failed:', err);
    return [];
  }
}
