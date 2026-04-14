import { Bot } from 'grammy';
import { getCurrentRate } from '../../services/rate.service';
import { formatNGN } from '../../utils/format';

export function registerRateCommand(bot: Bot): void {
  bot.command('rate', async (ctx) => {
    const loading = await ctx.reply('🔄 Fetching current rates...');

    try {
      const rate = await getCurrentRate();
      const ageSeconds = Math.round((Date.now() - rate.fetchedAt) / 1000);
      const ageLabel = ageSeconds < 5 ? 'just now' : `${ageSeconds}s ago`;

      const msg =
        `📊 *NGN/USDT Exchange Rates*\n\n` +
        `🏦 *${rate.source}*\n` +
        `  💸 Sell USDT → NGN: *${formatNGN(rate.sellRate)}*\n` +
        `  💰 Buy USDT ← NGN: *${formatNGN(rate.buyRate)}*\n\n` +
        `_OwlSniper uses the sell rate for all NGN calculations._\n` +
        `_This is what you'd actually receive when cashing out._\n\n` +
        `🕒 Updated ${ageLabel}`;

      await ctx.api.editMessageText(ctx.chat.id, loading.message_id, msg, {
        parse_mode: 'Markdown',
      });
    } catch (error) {
      console.error('Error in /rate command:', error);
      await ctx.api.editMessageText(
        ctx.chat.id,
        loading.message_id,
        '❌ Failed to fetch rates. Please try again later.'
      );
    }
  });
}
