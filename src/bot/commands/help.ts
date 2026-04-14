import { Bot } from 'grammy';

const HELP_TEXT = `
🦉 *OwlSniper — Help Guide*

OwlSniper lets you buy and sell Solana tokens directly in Telegram. All values shown in USD *and* Nigerian Naira (₦).

━━━━━━━━━━━━━━
*💰 Trading*

*Buy a token:*
Paste any Solana token contract address into the chat. The bot will scan it for safety and show buy options.
Or use: \`/buy <token_address>\`

*Sell a token:*
/sell — shows your holdings with sell buttons (25%, 50%, 75%, 100%)

━━━━━━━━━━━━━━
*📊 Portfolio & History*

/portfolio — view all your token holdings with current P&L in USD and ₦
/history — see your last 10 trades

━━━━━━━━━━━━━━
*🔍 Safety Scanner*

Before every buy, the bot automatically checks:
✅ Mint authority revoked
✅ Freeze authority revoked
✅ Top 10 holders < 50% supply
✅ Liquidity exists

Tokens are rated *SAFE*, *CAUTION*, or *DANGER*. You decide whether to proceed.

Use \`/scan <token_address>\` to check any token without buying.

━━━━━━━━━━━━━━
*💼 Wallet*

/wallet — check your SOL balance in SOL, USD, and ₦
/export — export your private key (import into Phantom or Solflare)
/start — show your wallet address

━━━━━━━━━━━━━━
*⚙️ Settings*

/settings — change slippage tolerance (default: 1%)
/rate — check current USDT/NGN rate from Binance P2P

━━━━━━━━━━━━━━
*💸 Fees*

OwlSniper charges a *1% fee* on every trade.
• Buys: 1% of your SOL input goes to the fee wallet, the rest is swapped
• Sells: swap executes in full, then 1% of SOL received is collected

No subscription. No hidden charges.

━━━━━━━━━━━━━━
*🔐 Security*

• Your private key is encrypted with AES-256 before storage
• The bot never stores your raw key in memory longer than one transaction
• You can export and self-custody your key at any time with /export

━━━━━━━━━━━━━━
*❓ Need support?*

Join the OwlSniper community or DM the admin for help.
`.trim();

export function registerHelpCommand(bot: Bot): void {
  bot.command('help', async (ctx) => {
    await ctx.reply(HELP_TEXT, { parse_mode: 'Markdown' });
  });
}
