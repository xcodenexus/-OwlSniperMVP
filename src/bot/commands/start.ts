import { Bot } from 'grammy';
import { getOrCreateWallet } from '../../services/wallet.service';
import { shortenAddress } from '../../utils/format';

/**
 * Registers the /start command handler.
 * Creates a Solana wallet for new users, shows address for returning users.
 */
export function registerStartCommand(bot: Bot): void {
  bot.command('start', async (ctx) => {
    const telegramId = String(ctx.from?.id);
    if (!telegramId || telegramId === 'undefined') {
      await ctx.reply('❌ Could not identify your Telegram account. Please try again.');
      return;
    }

    await ctx.reply('🦉 Welcome to *OwlSniper*! Setting up your wallet...', {
      parse_mode: 'Markdown',
    });

    try {
      const wallet = await getOrCreateWallet(telegramId);
      const isNew = Date.now() / 1000 - wallet.createdAt < 5; // created within last 5 seconds

      if (isNew) {
        await ctx.reply(
          `✅ *Your Solana wallet has been created!*\n\n` +
          `📬 *Address:*\n\`${wallet.publicKey}\`\n\n` +
          `🔐 Your private key is encrypted and stored securely.\n` +
          `You can export it anytime with /export\n\n` +
          `*Next steps:*\n` +
          `1. Fund your wallet by sending SOL to the address above\n` +
          `2. Paste any Solana token address to start trading\n` +
          `3. Use /wallet to check your balance\n\n` +
          `Need help? Use /help`,
          { parse_mode: 'Markdown' }
        );
      } else {
        await ctx.reply(
          `👋 *Welcome back!*\n\n` +
          `📬 *Your wallet:* \`${wallet.publicKey}\`\n\n` +
          `Use /wallet to check your balance\n` +
          `Paste a token address to start trading`,
          { parse_mode: 'Markdown' }
        );
      }
    } catch (error) {
      console.error('Error in /start command:', error);
      await ctx.reply(
        '❌ Something went wrong setting up your wallet. Please try again or contact support.'
      );
    }
  });
}
