import { Context, InlineKeyboard } from 'grammy';
import { scanToken, ScanResult } from '../services/scanner.service';
import { getCurrentRate } from '../services/rate.service';
import { formatUSD, formatNGN } from '../utils/format';
import { CONSTANTS } from '../config/constants';

// ─── Pending buy state ────────────────────────────────────────────────────────

export interface PendingBuy {
  tokenAddress: string;
  name: string;
  symbol: string;
  decimals: number;
  scanResult: ScanResult;
  expiresAt: number;
}

export const pendingBuys = new Map<string, PendingBuy>();

// Prune expired entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, val] of pendingBuys.entries()) {
    if (val.expiresAt < now) pendingBuys.delete(key);
  }
}, 5 * 60 * 1000);

// ─── UI builders ──────────────────────────────────────────────────────────────

function ratingEmoji(rating: 'SAFE' | 'CAUTION' | 'DANGER'): string {
  return rating === 'SAFE' ? '🟢' : rating === 'CAUTION' ? '🟡' : '🔴';
}

function buildSafetyCard(result: ScanResult, ngnRate: number | null): string {
  const checksText = result.checks
    .map(c => `${c.passed ? '✅' : '❌'} *${c.label}*: ${c.detail}`)
    .join('\n');

  let priceText = '';
  if (result.priceUsd !== null) {
    priceText = `\n💵 *Price:* ${formatUSD(result.priceUsd)}`;
    if (ngnRate !== null) priceText += ` / ${formatNGN(result.priceUsd * ngnRate)}`;
  }

  return (
    `🔍 *${result.name}* (${result.symbol})\n` +
    `${ratingEmoji(result.rating)} *${result.rating}* — Score: ${result.score}/100\n\n` +
    `*Safety Checks:*\n${checksText}` +
    priceText +
    `\n\n📋 \`${result.tokenAddress}\`\n\n` +
    `_Tap a button to buy, or ❌ to cancel._`
  );
}

function buildBuyKeyboard(): InlineKeyboard {
  return new InlineKeyboard()
    .text(`Buy ${CONSTANTS.BUY_PRESETS[0]} SOL`, `buy:${CONSTANTS.BUY_PRESETS[0]}`)
    .text(`Buy ${CONSTANTS.BUY_PRESETS[1]} SOL`, `buy:${CONSTANTS.BUY_PRESETS[1]}`)
    .text(`Buy ${CONSTANTS.BUY_PRESETS[2]} SOL`, `buy:${CONSTANTS.BUY_PRESETS[2]}`)
    .row()
    .text('❌ Cancel', 'buy:cancel');
}

// ─── Main flow ────────────────────────────────────────────────────────────────

/**
 * Runs the full scan flow for a token address:
 * 1. Scans the token for safety
 * 2. Shows the safety card with buy buttons
 * 3. Stores pending buy state for the callback handler
 *
 * Pass `loadingMessageId` to edit an existing "scanning..." message,
 * or omit to send a fresh reply.
 */
export async function runScanFlow(
  ctx: Context,
  tokenAddress: string,
  loadingMessageId?: number
): Promise<void> {
  const telegramId = String(ctx.from?.id);
  const chatId = ctx.chat?.id;
  if (!telegramId || !chatId) return;

  const edit = async (text: string, extra?: object) => {
    if (loadingMessageId) {
      return ctx.api.editMessageText(chatId, loadingMessageId, text, extra);
    }
    return ctx.reply(text, extra);
  };

  try {
    const [result, rateData] = await Promise.all([
      scanToken(tokenAddress),
      getCurrentRate().catch(() => null),
    ]);

    const ngnRate = rateData?.sellRate ?? null;
    const msg = buildSafetyCard(result, ngnRate);
    const keyboard = buildBuyKeyboard();

    // Store pending buy (expires 10 minutes)
    pendingBuys.set(telegramId, {
      tokenAddress,
      name: result.name,
      symbol: result.symbol,
      decimals: result.decimals,
      scanResult: result,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    await edit(msg, { parse_mode: 'Markdown', reply_markup: keyboard });
  } catch (error) {
    console.error('runScanFlow error:', error);
    await edit('❌ Scan failed. Please try again.');
  }
}
