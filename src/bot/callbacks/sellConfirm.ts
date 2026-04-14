import { Bot, InlineKeyboard } from 'grammy';
import { getWallet } from '../../services/wallet.service';
import { getPortfolio } from '../../services/portfolio.service';
import { executeSell } from '../../services/swap.service';
import { getCurrentRate } from '../../services/rate.service';
import { formatNumber, formatUSD } from '../../utils/format';
import { txExplorerUrl } from '../../utils/solana';
import { createTransaction, updateTransactionDetails } from '../../db/database';

const SELL_PERCENTAGES = [25, 50, 75, 100];

export function registerSellCallbacks(bot: Bot): void {

  // Step 1: User picked a token — show % buttons
  bot.callbackQuery(/^sell:token:(.+)$/, async (ctx) => {
    const tokenAddress = ctx.match[1];
    const telegramId = String(ctx.from.id);
    await ctx.answerCallbackQuery();

    const wallet = getWallet(telegramId);
    if (!wallet) return;

    try {
      const portfolio = await getPortfolio(wallet.id, wallet.public_key);
      const holding = portfolio.holdings.find(h => h.address === tokenAddress);

      if (!holding || holding.balance <= 0) {
        await ctx.editMessageText('❌ Token not found in your wallet.', {
          reply_markup: new InlineKeyboard(),
        });
        return;
      }

      const valueStr = holding.valueUsd !== null ? ` ≈ ${formatUSD(holding.valueUsd)}` : '';
      const msg =
        `💸 *Sell ${holding.symbol}*\n\n` +
        `Balance: ${formatNumber(holding.balance, 4)} ${holding.symbol}${valueStr}\n\n` +
        `_How much do you want to sell?_`;

      const keyboard = new InlineKeyboard();
      for (const pct of SELL_PERCENTAGES) {
        // "sell:pct:<address>:<pct>" — max: 11+44+4 = 59 bytes ✓
        keyboard.text(`${pct}%`, `sell:pct:${tokenAddress}:${pct}`);
      }
      keyboard.row().text('❌ Cancel', 'sell:cancel');

      await ctx.editMessageText(msg, { parse_mode: 'Markdown', reply_markup: keyboard });
    } catch (err) {
      console.error('Sell token select error:', err);
      await ctx.editMessageText('❌ Failed to load token data. Try again.');
    }
  });

  // Step 2: User picked a % — execute the sell
  bot.callbackQuery(/^sell:pct:(.+):(\d+)$/, async (ctx) => {
    const tokenAddress = ctx.match[1];
    const pct = parseInt(ctx.match[2], 10);
    const telegramId = String(ctx.from.id);
    await ctx.answerCallbackQuery();

    const wallet = getWallet(telegramId);
    if (!wallet) {
      await ctx.editMessageText('❌ Wallet not found. Use /start to create one.', {
        reply_markup: new InlineKeyboard(),
      });
      return;
    }

    // Fetch fresh balance at execution time
    let portfolio;
    try {
      portfolio = await getPortfolio(wallet.id, wallet.public_key);
    } catch {
      await ctx.editMessageText('❌ Failed to fetch wallet data. Try again.', {
        reply_markup: new InlineKeyboard(),
      });
      return;
    }

    const holding = portfolio.holdings.find(h => h.address === tokenAddress);
    if (!holding || holding.balance <= 0) {
      await ctx.editMessageText('❌ Token not found or zero balance.', {
        reply_markup: new InlineKeyboard(),
      });
      return;
    }

    const tokenAmountRaw = Math.floor(holding.balanceRaw * pct / 100);
    if (tokenAmountRaw <= 0) {
      await ctx.editMessageText('❌ Amount too small to sell.', {
        reply_markup: new InlineKeyboard(),
      });
      return;
    }

    const humanAmount = holding.balance * pct / 100;

    await ctx.editMessageText(
      `⏳ *Selling ${pct}% of ${holding.symbol}...*\n\n` +
      `Amount: ${formatNumber(humanAmount, 4)} ${holding.symbol}\nPlease wait...`,
      { parse_mode: 'Markdown', reply_markup: new InlineKeyboard() }
    );

    // Log the pending transaction (sol_amount updated to actual after swap)
    const txRecord = createTransaction({
      wallet_id: wallet.id,
      type: 'sell',
      token_address: tokenAddress,
      token_symbol: holding.symbol,
      token_amount: humanAmount,
      sol_amount: 0,
      fee_sol: 0,
    });

    try {
      const [swapResult, rateData] = await Promise.all([
        executeSell(wallet, tokenAddress, tokenAmountRaw),
        getCurrentRate().catch(() => null),
      ]);

      // solSpent is negative for sells (SOL received = absolute value)
      const solReceived = Math.abs(swapResult.solSpent);
      const feeSol = swapResult.feeLamports / 1_000_000_000;
      const ngnRate = rateData?.sellRate ?? null;

      updateTransactionDetails(txRecord.id, 'confirmed', {
        txSignature: swapResult.signature,
        tokenAmount: humanAmount,
        solAmount: solReceived,
        ngnRate: ngnRate ?? undefined,
      });

      let msg =
        `✅ *Sell Confirmed!*\n\n` +
        `🪙 Sold: *${formatNumber(humanAmount, 4)} ${holding.symbol}*\n` +
        `💰 Received: *${formatNumber(solReceived, 6)} SOL*\n` +
        `💸 Fee: ${formatNumber(feeSol, 6)} SOL`;

      if (swapResult.priceImpactPct > 1) {
        msg += `\n⚠️ Price impact: ${swapResult.priceImpactPct.toFixed(2)}%`;
      }

      msg += `\n\n🔗 [View Transaction](${txExplorerUrl(swapResult.signature)})`;

      await ctx.editMessageText(msg, {
        parse_mode: 'Markdown',
        link_preview_options: { is_disabled: true },
      });
    } catch (err) {
      console.error('Sell execution error:', err);
      updateTransactionDetails(txRecord.id, 'failed', {});

      const detail = err instanceof Error ? err.message : 'Unknown error';
      await ctx.editMessageText(
        `❌ *Sell failed*\n\n${detail}\n\nCheck your balance with /portfolio.`,
        { parse_mode: 'Markdown' }
      );
    }
  });

  // Cancel
  bot.callbackQuery('sell:cancel', async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.editMessageText('❌ Cancelled.', { reply_markup: new InlineKeyboard() });
  });
}
