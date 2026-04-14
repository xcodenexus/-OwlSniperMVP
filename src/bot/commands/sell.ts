import { Bot, InlineKeyboard } from 'grammy';
import { getWallet } from '../../services/wallet.service';
import { getPortfolio } from '../../services/portfolio.service';
import { formatNumber, formatUSD } from '../../utils/format';

export function registerSellCommand(bot: Bot): void {
  bot.command('sell', async (ctx) => {
    await showSellMenu(ctx);
  });

  // Also triggered from portfolio "Sell" button
  bot.callbackQuery('sell:menu', async (ctx) => {
    await ctx.answerCallbackQuery();
    await showSellMenu(ctx);
  });
}

async function showSellMenu(ctx: any): Promise<void> {
  const telegramId = String(ctx.from?.id);
  const wallet = getWallet(telegramId);

  if (!wallet) {
    await ctx.reply('👋 You don\'t have a wallet yet. Use /start to create one.');
    return;
  }

  const loading = await ctx.reply('📊 Loading holdings...');

  try {
    const portfolio = await getPortfolio(wallet.id, wallet.public_key);

    if (portfolio.holdings.length === 0) {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        loading.message_id,
        '🪹 *No token holdings found.*\n\nYour wallet has no tokens to sell.',
        { parse_mode: 'Markdown' }
      );
      return;
    }

    let msg = `💸 *Select a token to sell:*\n\n`;
    const keyboard = new InlineKeyboard();

    for (const h of portfolio.holdings) {
      const valueStr = h.valueUsd !== null ? ` (${formatUSD(h.valueUsd)})` : '';
      msg += `• *${h.symbol}:* ${formatNumber(h.balance, 4)}${valueStr}\n`;

      // Telegram callback_data max is 64 bytes. "sell:token:" = 11 chars + 44 addr = 55 chars ✓
      keyboard.text(`${h.symbol} — ${formatNumber(h.balance, 4)}`, `sell:token:${h.address}`).row();
    }

    keyboard.text('❌ Cancel', 'sell:cancel');

    await ctx.api.editMessageText(
      ctx.chat!.id,
      loading.message_id,
      msg,
      { parse_mode: 'Markdown', reply_markup: keyboard }
    );
  } catch (err) {
    console.error('Sell menu error:', err);
    await ctx.api.editMessageText(
      ctx.chat!.id,
      loading.message_id,
      '❌ Failed to load holdings. Please try again.'
    );
  }
}
