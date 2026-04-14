import { Bot, InlineKeyboard } from 'grammy';
import { getWallet } from '../../services/wallet.service';
import { getSettings, updateSettings } from '../../db/database';

const SLIPPAGE_OPTIONS = [
  { label: '0.5%', bps: 50 },
  { label: '1%', bps: 100 },
  { label: '2%', bps: 200 },
  { label: '5%', bps: 500 },
];

function buildSettingsMessage(slippageBps: number, defaultBuyAmount: number): string {
  const slippagePct = slippageBps / 100;
  return (
    `⚙️ *Settings*\n\n` +
    `• *Slippage:* ${slippagePct}%\n` +
    `• *Default buy:* ${defaultBuyAmount} SOL\n\n` +
    `_Tap a button to change a setting._`
  );
}

function buildSettingsKeyboard(currentSlippageBps: number): InlineKeyboard {
  const kb = new InlineKeyboard();

  kb.text('📊 Change Slippage', 'settings:slippage:menu').row();

  for (const opt of SLIPPAGE_OPTIONS) {
    const tick = opt.bps === currentSlippageBps ? '✓ ' : '';
    kb.text(`${tick}${opt.label}`, `settings:slippage:${opt.bps}`);
  }

  return kb;
}

export function registerSettingsCommand(bot: Bot): void {
  bot.command('settings', async (ctx) => {
    const telegramId = String(ctx.from?.id);
    const wallet = getWallet(telegramId);

    if (!wallet) {
      await ctx.reply('👋 You don\'t have a wallet yet. Use /start to create one.');
      return;
    }

    const s = getSettings(wallet.id);
    const msg = buildSettingsMessage(s.default_slippage, s.default_buy_amount);
    const keyboard = buildSettingsKeyboard(s.default_slippage);

    await ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: keyboard });
  });

  // Show slippage selection (same keyboard is always shown, just update ticks)
  bot.callbackQuery('settings:slippage:menu', async (ctx) => {
    await ctx.answerCallbackQuery();
    const telegramId = String(ctx.from.id);
    const wallet = getWallet(telegramId);
    if (!wallet) return;

    const s = getSettings(wallet.id);
    const msg = buildSettingsMessage(s.default_slippage, s.default_buy_amount);
    const keyboard = buildSettingsKeyboard(s.default_slippage);

    await ctx.editMessageText(msg, { parse_mode: 'Markdown', reply_markup: keyboard });
  });

  // Update slippage
  bot.callbackQuery(/^settings:slippage:(\d+)$/, async (ctx) => {
    const bps = parseInt(ctx.match[1], 10);
    const telegramId = String(ctx.from.id);
    await ctx.answerCallbackQuery(`Slippage set to ${bps / 100}%`);

    const wallet = getWallet(telegramId);
    if (!wallet) return;

    updateSettings(wallet.id, { default_slippage: bps });

    const s = getSettings(wallet.id);
    const msg = buildSettingsMessage(s.default_slippage, s.default_buy_amount);
    const keyboard = buildSettingsKeyboard(s.default_slippage);

    await ctx.editMessageText(msg, { parse_mode: 'Markdown', reply_markup: keyboard });
  });
}
