import { Bot, InlineKeyboard } from 'grammy';
import { getWallet } from '../../services/wallet.service';
import { getPortfolio, Portfolio } from '../../services/portfolio.service';
import { getCurrentRate, RateData } from '../../services/rate.service';
import { formatNumber, formatUSD, formatNGN, formatPnL, usdToNgn } from '../../utils/format';

function buildPortfolioMessage(portfolio: Portfolio, rateData: RateData | null): string {
  const ngnRate = rateData?.sellRate ?? null;

  let msg = `💼 *Your Portfolio*\n━━━━━━━━━━━━━━\n`;

  const solUsd = portfolio.solValueUsd;
  msg += `🟣 *SOL:* ${formatNumber(portfolio.solBalance, 4)}`;
  if (solUsd !== null) {
    msg += ` (${formatUSD(solUsd)}`;
    if (ngnRate) msg += ` / ${formatNGN(usdToNgn(solUsd, ngnRate))}`;
    msg += `)`;
  }
  msg += `\n`;

  if (portfolio.holdings.length === 0) {
    msg += `\n_No token holdings found._\n`;
  } else {
    msg += `\n`;
    for (const h of portfolio.holdings) {
      const pnlStr = h.pnlPct !== null ? ` ${formatPnL(h.pnlPct)}` : '';
      msg += `🪙 *${h.symbol}:* ${formatNumber(h.balance, 2)}${pnlStr}`;
      if (h.valueUsd !== null) {
        msg += ` — ${formatUSD(h.valueUsd)}`;
        if (ngnRate) msg += ` / ${formatNGN(usdToNgn(h.valueUsd, ngnRate))}`;
      }
      msg += `\n`;
    }
  }

  msg += `━━━━━━━━━━━━━━\n`;
  if (portfolio.totalValueUsd !== null) {
    msg += `*Total:* ${formatUSD(portfolio.totalValueUsd)}`;
    if (ngnRate) msg += ` / ${formatNGN(usdToNgn(portfolio.totalValueUsd, ngnRate))}`;
    msg += `\n`;
  }
  if (ngnRate) {
    msg += `\n_Rate: 1 USDT = ${formatNGN(ngnRate)} (Binance P2P)_`;
  }

  return msg;
}

const PORTFOLIO_KEYBOARD = new InlineKeyboard()
  .text('💸 Sell', 'sell:menu')
  .text('🔄 Refresh', 'portfolio:refresh');

export function registerPortfolioCommand(bot: Bot): void {
  bot.command('portfolio', async (ctx) => {
    const telegramId = String(ctx.from?.id);
    const wallet = getWallet(telegramId);

    if (!wallet) {
      await ctx.reply('👋 You don\'t have a wallet yet. Use /start to create one.');
      return;
    }

    const loading = await ctx.reply('📊 Loading portfolio...');

    try {
      const [portfolio, rateData] = await Promise.all([
        getPortfolio(wallet.id, wallet.public_key),
        getCurrentRate().catch(() => null),
      ]);

      await ctx.api.editMessageText(
        ctx.chat!.id,
        loading.message_id,
        buildPortfolioMessage(portfolio, rateData),
        { parse_mode: 'Markdown', reply_markup: PORTFOLIO_KEYBOARD }
      );
    } catch (err) {
      console.error('Portfolio error:', err);
      await ctx.api.editMessageText(
        ctx.chat!.id,
        loading.message_id,
        '❌ Failed to load portfolio. Please try again.'
      );
    }
  });

  bot.callbackQuery('portfolio:refresh', async (ctx) => {
    await ctx.answerCallbackQuery('Refreshing...');
    const telegramId = String(ctx.from.id);
    const wallet = getWallet(telegramId);
    if (!wallet) return;

    try {
      const [portfolio, rateData] = await Promise.all([
        getPortfolio(wallet.id, wallet.public_key),
        getCurrentRate().catch(() => null),
      ]);

      await ctx.editMessageText(
        buildPortfolioMessage(portfolio, rateData),
        { parse_mode: 'Markdown', reply_markup: PORTFOLIO_KEYBOARD }
      );
    } catch (err) {
      console.error('Portfolio refresh error:', err);
      await ctx.answerCallbackQuery('Failed to refresh. Try again.');
    }
  });
}
