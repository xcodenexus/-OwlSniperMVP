import { Bot, InlineKeyboard } from 'grammy';
import { pendingBuys } from '../scanFlow';
import { getWallet } from '../../services/wallet.service';
import { executeBuy } from '../../services/swap.service';
import { getCurrentRate } from '../../services/rate.service';
import { formatNumber, formatUSD, formatNGN } from '../../utils/format';
import { txExplorerUrl } from '../../utils/solana';
import { createTransaction, updateTransactionDetails } from '../../db/database';
import { CONSTANTS } from '../../config/constants';

export function registerBuyCallbacks(bot: Bot): void {
  // Matches callbacks like buy:0.1  buy:0.5  buy:1  buy:cancel
  bot.callbackQuery(/^buy:(.+)$/, async (ctx) => {
    const telegramId = String(ctx.from.id);
    const action = ctx.match[1];

    await ctx.answerCallbackQuery();

    if (action === 'cancel') {
      pendingBuys.delete(telegramId);
      await ctx.editMessageText('❌ Cancelled.', { reply_markup: new InlineKeyboard() });
      return;
    }

    const solAmount = parseFloat(action);
    if (isNaN(solAmount) || solAmount <= 0) return;

    const pending = pendingBuys.get(telegramId);
    if (!pending || Date.now() > pending.expiresAt) {
      pendingBuys.delete(telegramId);
      await ctx.editMessageText(
        '⏱ Session expired. Please paste the token address again.',
        { reply_markup: new InlineKeyboard() }
      );
      return;
    }

    // Remove immediately to prevent double-buy
    pendingBuys.delete(telegramId);

    const wallet = getWallet(telegramId);
    if (!wallet) {
      await ctx.editMessageText("❌ Wallet not found. Use /start to create one.", {
        reply_markup: new InlineKeyboard(),
      });
      return;
    }

    // Show executing state (strip buttons)
    await ctx.editMessageText(
      `⏳ *Buying ${pending.symbol}...*\n\nAmount: ${solAmount} SOL\nPlease wait...`,
      { parse_mode: 'Markdown', reply_markup: new InlineKeyboard() }
    );

    const solLamports = Math.floor(solAmount * 1_000_000_000);

    // Log pending transaction
    const txRecord = createTransaction({
      wallet_id: wallet.id,
      type: 'buy',
      token_address: pending.tokenAddress,
      token_symbol: pending.symbol,
      sol_amount: solAmount,
      fee_sol: solAmount * CONSTANTS.TRADE_FEE_PERCENT,
    });

    try {
      const [swapResult, rateData] = await Promise.all([
        executeBuy(wallet, pending.tokenAddress, solLamports),
        getCurrentRate().catch(() => null),
      ]);

      const tokenAmount = swapResult.tokenAmount / Math.pow(10, pending.decimals);
      const feeSol = swapResult.feeLamports / 1_000_000_000;

      // Best-effort USD/NGN calculation using scan-time price
      const usdValue =
        pending.scanResult.priceUsd !== null
          ? tokenAmount * pending.scanResult.priceUsd
          : null;
      const ngnValue =
        usdValue !== null && rateData ? usdValue * rateData.sellRate : null;
      const ngnRate = rateData?.sellRate ?? null;

      // Update DB record
      updateTransactionDetails(txRecord.id, 'confirmed', {
        txSignature: swapResult.signature,
        tokenAmount,
        usdValue: usdValue ?? undefined,
        ngnValue: ngnValue ?? undefined,
        ngnRate: ngnRate ?? undefined,
      });

      let msg =
        `✅ *Buy Confirmed!*\n\n` +
        `🪙 *${formatNumber(tokenAmount, 2)} ${pending.symbol}*\n` +
        `💸 Spent: ${solAmount} SOL`;

      if (usdValue !== null) {
        msg += ` (${formatUSD(usdValue)}`;
        if (ngnValue !== null) msg += ` / ${formatNGN(ngnValue)}`;
        msg += `)`;
      }

      msg += `\n💰 Fee: ${formatNumber(feeSol, 4)} SOL`;

      if (swapResult.priceImpactPct > 1) {
        msg += `\n⚠️ Price impact: ${swapResult.priceImpactPct.toFixed(2)}%`;
      }

      msg += `\n\n🔗 [View Transaction](${txExplorerUrl(swapResult.signature)})`;

      await ctx.editMessageText(msg, {
        parse_mode: 'Markdown',
        link_preview_options: { is_disabled: true },
      });
    } catch (error) {
      console.error('Buy execution error:', error);
      updateTransactionDetails(txRecord.id, 'failed', {});

      const detail = error instanceof Error ? error.message : 'Unknown error';
      await ctx.editMessageText(
        `❌ *Buy failed*\n\n${detail}\n\nCheck your SOL balance with /wallet.`,
        { parse_mode: 'Markdown' }
      );
    }
  });
}
