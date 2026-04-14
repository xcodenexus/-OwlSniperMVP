import { Bot, InlineKeyboard } from 'grammy';
import { getWallet, exportPrivateKey } from '../../services/wallet.service';

export function registerExportCommand(bot: Bot): void {
  // Step 1: /export → show warning + confirmation button
  bot.command('export', async (ctx) => {
    const telegramId = String(ctx.from?.id);
    const wallet = getWallet(telegramId);

    if (!wallet) {
      await ctx.reply('👋 You don\'t have a wallet yet. Use /start to create one.');
      return;
    }

    const keyboard = new InlineKeyboard()
      .text('⚠️ Yes, show my private key', 'export:confirm')
      .row()
      .text('❌ Cancel', 'export:cancel');

    await ctx.reply(
      `🔐 *Export Private Key*\n\n` +
      `⚠️ *Read this before continuing:*\n\n` +
      `• Your private key gives *full control* of your wallet\n` +
      `• *Never share it* with anyone — not even OwlSniper support\n` +
      `• Delete the message immediately after saving the key\n` +
      `• Only export to import into a trusted wallet (Phantom, Solflare)\n\n` +
      `Are you sure you want to see your private key?`,
      { parse_mode: 'Markdown', reply_markup: keyboard }
    );
  });

  // Step 2: User confirmed → show private key with delete button
  bot.callbackQuery('export:confirm', async (ctx) => {
    const telegramId = String(ctx.from.id);
    await ctx.answerCallbackQuery();

    // Remove the confirmation buttons first
    await ctx.editMessageReplyMarkup({ reply_markup: new InlineKeyboard() });

    const wallet = getWallet(telegramId);
    if (!wallet) return;

    const privateKey = exportPrivateKey(wallet);

    const keyboard = new InlineKeyboard().text('🗑 Delete this message', 'export:delete');

    await ctx.reply(
      `🔑 *Your Private Key*\n\n` +
      `\`${privateKey}\`\n\n` +
      `⚠️ *Save this somewhere safe, then delete this message immediately.*`,
      { parse_mode: 'Markdown', reply_markup: keyboard }
    );
  });

  // Step 3: User taps delete → delete the key message
  bot.callbackQuery('export:delete', async (ctx) => {
    await ctx.answerCallbackQuery('Message deleted.');
    await ctx.deleteMessage();
  });

  bot.callbackQuery('export:cancel', async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.editMessageText('❌ Export cancelled.', { reply_markup: new InlineKeyboard() });
  });
}
