import { Bot } from 'grammy';
import { isValidSolanaAddress } from '../../utils/solana';
import { runScanFlow } from '../scanFlow';

export function registerBuyCommand(bot: Bot): void {
  bot.command('buy', async (ctx) => {
    const args = ctx.message?.text?.split(' ').slice(1) ?? [];
    const address = args[0]?.trim();

    if (!address) {
      await ctx.reply(
        '📋 *How to buy:*\n\n' +
        '• Paste any Solana token address directly in the chat\n' +
        '• Or use: `/buy <token_address>`\n\n' +
        'The bot will scan the token for safety and show buy options.',
        { parse_mode: 'Markdown' }
      );
      return;
    }

    if (!isValidSolanaAddress(address)) {
      await ctx.reply('❌ Invalid Solana address. Please double-check and try again.');
      return;
    }

    const loading = await ctx.reply(`🔍 Scanning \`${address}\`...`, {
      parse_mode: 'Markdown',
    });
    await runScanFlow(ctx, address, loading.message_id);
  });
}
