import { Bot } from 'grammy';
import { isValidSolanaAddress } from '../../utils/solana';
import { runScanFlow } from '../scanFlow';

export function registerScanCommand(bot: Bot): void {
  bot.command('scan', async (ctx) => {
    const args = ctx.message?.text?.split(' ').slice(1) ?? [];
    const address = args[0]?.trim();

    if (!address || !isValidSolanaAddress(address)) {
      await ctx.reply(
        '❌ Provide a valid Solana token address.\n\nUsage: `/scan <token_address>`',
        { parse_mode: 'Markdown' }
      );
      return;
    }

    const loading = await ctx.reply(`🔍 Scanning \`${address}\`...`, {
      parse_mode: 'Markdown',
    });
    await runScanFlow(ctx, address, loading.message_id);
  });
}
