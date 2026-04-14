import {
  Connection,
  PublicKey,
  Keypair,
  VersionedTransaction,
  Transaction,
  SystemProgram,
  sendAndConfirmTransaction,
} from '@solana/web3.js';
import { env } from '../config/env';
import { CONSTANTS } from '../config/constants';
import { WalletRow } from '../db/database';
import { decryptKeypair } from './wallet.service';

export interface SwapQuote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct: string;
  // raw Jupiter quote — kept opaque so we can pass it straight back to /swap
  _raw: unknown;
}

export interface SwapResult {
  signature: string;
  tokenAmount: number;   // raw units (divide by 10^decimals for display)
  solSpent: number;      // in SOL (float)
  feeLamports: number;
  priceImpactPct: number;
}

// ─── Jupiter helpers ──────────────────────────────────────────────────────────

export async function getSwapQuote(
  tokenAddress: string,
  solLamports: number,
  slippageBps: number = CONSTANTS.DEFAULT_SLIPPAGE_BPS
): Promise<SwapQuote> {
  const url =
    `${CONSTANTS.JUPITER_QUOTE_URL}` +
    `?inputMint=${CONSTANTS.SOL_MINT}` +
    `&outputMint=${tokenAddress}` +
    `&amount=${solLamports}` +
    `&slippageBps=${slippageBps}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Jupiter quote HTTP ${res.status}: ${await res.text()}`);

  const data = await res.json() as {
    inputMint?: string;
    outputMint?: string;
    inAmount?: string;
    outAmount?: string;
    priceImpactPct?: string;
    error?: string;
  };

  if (data.error) throw new Error(`Jupiter quote error: ${data.error}`);
  if (!data.outAmount) throw new Error('Jupiter returned no quote');

  return {
    inputMint: data.inputMint ?? CONSTANTS.SOL_MINT,
    outputMint: data.outputMint ?? tokenAddress,
    inAmount: data.inAmount ?? String(solLamports),
    outAmount: data.outAmount,
    priceImpactPct: data.priceImpactPct ?? '0',
    _raw: data,
  };
}

// ─── Fee collection ───────────────────────────────────────────────────────────

async function collectSolFee(
  connection: Connection,
  keypair: Keypair,
  feeLamports: number
): Promise<void> {
  if (!env.FEE_WALLET_ADDRESS || feeLamports < 5000) return; // skip dust fees

  const tx = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: keypair.publicKey,
      toPubkey: new PublicKey(env.FEE_WALLET_ADDRESS),
      lamports: feeLamports,
    })
  );

  await sendAndConfirmTransaction(connection, tx, [keypair], { commitment: 'confirmed' });
}

// ─── Buy execution ────────────────────────────────────────────────────────────

export async function executeBuy(
  walletRow: WalletRow,
  tokenAddress: string,
  solLamports: number
): Promise<SwapResult> {
  const connection = new Connection(CONSTANTS.SOLANA_RPC_URL(env.HELIUS_API_KEY), 'confirmed');
  const keypair = decryptKeypair(walletRow);

  // Deduct 1% fee from input SOL, swap the rest
  const feeLamports = Math.floor(solLamports * CONSTANTS.TRADE_FEE_PERCENT);
  const swapLamports = solLamports - feeLamports;

  // Collect fee (best-effort — don't let fee failure block the trade)
  await collectSolFee(connection, keypair, feeLamports).catch((err) =>
    console.error('Fee collection failed, continuing with swap:', err)
  );

  // Get Jupiter quote for the net swap amount
  const quote = await getSwapQuote(tokenAddress, swapLamports);

  // Get signed swap transaction from Jupiter
  const swapRes = await fetch(CONSTANTS.JUPITER_SWAP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      quoteResponse: quote._raw,
      userPublicKey: keypair.publicKey.toBase58(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: 'auto',
    }),
  });

  if (!swapRes.ok) throw new Error(`Jupiter swap HTTP ${swapRes.status}: ${await swapRes.text()}`);

  const swapData = await swapRes.json() as { swapTransaction?: string; error?: string };
  if (swapData.error || !swapData.swapTransaction) {
    throw new Error(`Jupiter swap error: ${swapData.error ?? 'no transaction returned'}`);
  }

  // Deserialize, sign, and submit
  const tx = VersionedTransaction.deserialize(Buffer.from(swapData.swapTransaction, 'base64'));
  tx.sign([keypair]);

  const signature = await connection.sendRawTransaction(tx.serialize(), {
    skipPreflight: false,
    maxRetries: 2,
  });

  // Confirm (retry once on timeout)
  const latestBlockhash = await connection.getLatestBlockhash();
  try {
    await connection.confirmTransaction({ signature, ...latestBlockhash }, 'confirmed');
  } catch {
    // One retry
    const sig2 = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: true });
    const lb2 = await connection.getLatestBlockhash();
    await connection.confirmTransaction({ signature: sig2, ...lb2 }, 'confirmed');
  }

  return {
    signature,
    tokenAmount: Number(quote.outAmount),
    solSpent: solLamports / 1_000_000_000,
    feeLamports,
    priceImpactPct: parseFloat(quote.priceImpactPct),
  };
}

// ─── Sell execution ───────────────────────────────────────────────────────────

export async function executeSell(
  walletRow: WalletRow,
  tokenAddress: string,
  tokenAmountRaw: number,  // raw token units (already adjusted for decimals)
): Promise<SwapResult> {
  const connection = new Connection(CONSTANTS.SOLANA_RPC_URL(env.HELIUS_API_KEY), 'confirmed');
  const keypair = decryptKeypair(walletRow);

  // Get Jupiter quote: token → SOL
  const url =
    `${CONSTANTS.JUPITER_QUOTE_URL}` +
    `?inputMint=${tokenAddress}` +
    `&outputMint=${CONSTANTS.SOL_MINT}` +
    `&amount=${tokenAmountRaw}` +
    `&slippageBps=${CONSTANTS.DEFAULT_SLIPPAGE_BPS}`;

  const quoteRes = await fetch(url);
  if (!quoteRes.ok) throw new Error(`Jupiter quote HTTP ${quoteRes.status}: ${await quoteRes.text()}`);

  const quoteData = await quoteRes.json() as {
    inputMint?: string;
    outputMint?: string;
    inAmount?: string;
    outAmount?: string;
    priceImpactPct?: string;
    error?: string;
  };

  if (quoteData.error) throw new Error(`Jupiter quote error: ${quoteData.error}`);
  if (!quoteData.outAmount) throw new Error('Jupiter returned no quote');

  const quote: SwapQuote = {
    inputMint: quoteData.inputMint ?? tokenAddress,
    outputMint: quoteData.outputMint ?? CONSTANTS.SOL_MINT,
    inAmount: quoteData.inAmount ?? String(tokenAmountRaw),
    outAmount: quoteData.outAmount,
    priceImpactPct: quoteData.priceImpactPct ?? '0',
    _raw: quoteData,
  };

  // Get signed swap transaction from Jupiter
  const swapRes = await fetch(CONSTANTS.JUPITER_SWAP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      quoteResponse: quote._raw,
      userPublicKey: keypair.publicKey.toBase58(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: 'auto',
    }),
  });

  if (!swapRes.ok) throw new Error(`Jupiter swap HTTP ${swapRes.status}: ${await swapRes.text()}`);

  const swapData = await swapRes.json() as { swapTransaction?: string; error?: string };
  if (swapData.error || !swapData.swapTransaction) {
    throw new Error(`Jupiter swap error: ${swapData.error ?? 'no transaction returned'}`);
  }

  // Deserialize, sign, and submit
  const tx = VersionedTransaction.deserialize(Buffer.from(swapData.swapTransaction, 'base64'));
  tx.sign([keypair]);

  const signature = await connection.sendRawTransaction(tx.serialize(), {
    skipPreflight: false,
    maxRetries: 2,
  });

  // Confirm (retry once on timeout)
  const latestBlockhash = await connection.getLatestBlockhash();
  try {
    await connection.confirmTransaction({ signature, ...latestBlockhash }, 'confirmed');
  } catch {
    const sig2 = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: true });
    const lb2 = await connection.getLatestBlockhash();
    await connection.confirmTransaction({ signature: sig2, ...lb2 }, 'confirmed');
  }

  // Deduct 1% fee from the SOL received
  const grossSolLamports = Number(quote.outAmount);
  const feeLamports = Math.floor(grossSolLamports * CONSTANTS.TRADE_FEE_PERCENT);
  const netSolLamports = grossSolLamports - feeLamports;

  // Collect fee (best-effort)
  await collectSolFee(connection, keypair, feeLamports).catch((err) =>
    console.error('Fee collection failed, continuing:', err)
  );

  return {
    signature,
    tokenAmount: tokenAmountRaw,
    solSpent: -(netSolLamports / 1_000_000_000), // negative = SOL received
    feeLamports,
    priceImpactPct: parseFloat(quote.priceImpactPct),
  };
}
