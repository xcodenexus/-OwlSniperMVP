import { bot } from './bot/bot';
import { registerStartCommand } from './bot/commands/start';
import { registerWalletCommand } from './bot/commands/wallet';
import { registerRateCommand } from './bot/commands/rate';
import { registerScanCommand } from './bot/commands/scan';
import { registerBuyCommand } from './bot/commands/buy';
import { registerSellCommand } from './bot/commands/sell';
import { registerPortfolioCommand } from './bot/commands/portfolio';
import { registerHistoryCommand } from './bot/commands/history';
import { registerSettingsCommand } from './bot/commands/settings';
import { registerExportCommand } from './bot/commands/export';
import { registerHelpCommand } from './bot/commands/help';
import { registerBuyCallbacks } from './bot/callbacks/buyConfirm';
import { registerSellCallbacks } from './bot/callbacks/sellConfirm';
import { runScanFlow } from './bot/scanFlow';
import { getDb, closeDb } from './db/database';
import { isValidSolanaAddress } from './utils/solana';
import { initAdminNotifier, notifyAdmin } from './utils/admin';

async function main() {
  console.log('🦉 OwlSniper is starting...');

  // Initialize database (runs migrations)
  getDb();

  // Commands
  registerStartCommand(bot);
  registerWalletCommand(bot);
  registerRateCommand(bot);
  registerScanCommand(bot);
  registerBuyCommand(bot);
  registerSellCommand(bot);
  registerPortfolioCommand(bot);
  registerHistoryCommand(bot);
  registerSettingsCommand(bot);
  registerExportCommand(bot);
  registerHelpCommand(bot);

  // Inline keyboard callbacks
  registerBuyCallbacks(bot);
  registerSellCallbacks(bot);

  // Paste-detection: user pastes a Solana token address directly in chat
  bot.on('message:text', async (ctx) => {
    const text = ctx.message.text.trim();
    if (text.startsWith('/')) return; // ignore commands
    if (!isValidSolanaAddress(text)) return;

    const loading = await ctx.reply(`🔍 Scanning \`${text}\`...`, {
      parse_mode: 'Markdown',
    });
    await runScanFlow(ctx, text, loading.message_id);
  });

  // Global error handler — logs to console and alerts admin
  bot.catch((err) => {
    const userId = err.ctx?.from?.id ?? 'unknown';
    const update = err.ctx?.update?.update_id ?? 'unknown';
    const message = err.error instanceof Error ? err.error.message : String(err.error);
    const detail = `User: ${userId}\nUpdate: ${update}\n${message}`;
    console.error('Bot error:', detail);
    notifyAdmin(detail);
  });

  await bot.start({
    onStart: (info) => {
      // Initialize admin notifier now that bot.api is available
      initAdminNotifier({
        sendMessage: (chatId, text) =>
          bot.api.sendMessage(chatId, text, { parse_mode: 'Markdown' }),
      });
      console.log(`✅ OwlSniper bot is running as @${info.username}`);
    },
  });
}

process.on('SIGINT', async () => {
  console.log('\nShutting down...');
  await bot.stop();
  closeDb();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await bot.stop();
  closeDb();
  process.exit(0);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
  notifyAdmin(`Uncaught exception: ${err.message}\n${err.stack ?? ''}`);
});

process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  console.error('Unhandled rejection:', msg);
  notifyAdmin(`Unhandled rejection: ${msg}`);
});

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
