import { Bot } from 'grammy';
import { Connection, PublicKey } from '@solana/web3.js';
import { getWallet } from '../../services/wallet.service';
import { getCurrentRate } from '../../services/rate.service';
import { formatNumber, formatUSD, formatNGN } from '../../utils/format';
import { addressExplorerUrl } from '../../utils/solana';
import { env } from '../../config/env';
import { CONSTANTS } from '../../config/constants';

async function getSolUsdPrice(): Promise<number> {
  try {
    const res = await fetch(
      `https://api.jup.ag/price/v2?ids=${CONSTANTS.SOL_MINT}`
    );
    if (!res.ok) return 0;
    const data = await res.json() as {
      data?: Record<string, { price?: number }>;
    };
    return data?.data?.[CONSTANTS.SOL_MINT]?.price ?? 0;
  } catch {
    return 0;
  }
}

export function registerWalletCommand(bot: Bot): void {
  bot.command('wallet', async (ctx) => {
    const telegramId = String(ctx.from?.id);
    if (!telegramId || telegramId === 'undefined') {
      await ctx.reply('❌ Could not identify your Telegram account.');
      return;
    }

    const wallet = getWallet(telegramId);
    if (!wallet) {
      await ctx.reply("❌ You don't have a wallet yet. Use /start to create one.");
      return;
    }

    const loading = await ctx.reply('🔄 Fetching your balance...');

    try {
      const connection = new Connection(CONSTANTS.SOLANA_RPC_URL(env.HELIUS_API_KEY));
      const pubkey = new PublicKey(wallet.public_key);

      const [lamports, solPrice, rateData] = await Promise.all([
        connection.getBalance(pubkey),
        getSolUsdPrice(),
        getCurrentRate().catch(() => null),
      ]);

      const solBalance = lamports / 1_000_000_000;
      const usdValue = solPrice > 0 ? solBalance * solPrice : null;
      const ngnValue = usdValue !== null && rateData ? usdValue * rateData.sellRate : null;

      let balanceLine = `${formatNumber(solBalance, 4)} SOL`;
      if (usdValue !== null) {
        balanceLine += ` (${formatUSD(usdValue)}`;
        if (ngnValue !== null) balanceLine += ` / ${formatNGN(ngnValue)}`;
        balanceLine += `)`;
      }

      let msg =
        `💼 *Your Wallet*\n\n` +
        `📬 *Address:*\n\`${wallet.public_key}\`\n\n` +
        `💰 *Balance:* ${balanceLine}`;

      if (rateData) {
        msg += `\n\n📊 *Rate:* 1 USDT = ${formatNGN(rateData.sellRate)} (${rateData.source})`;
      }

      msg += `\n\n🔗 [View on Solscan](${addressExplorerUrl(wallet.public_key)})`;

      await ctx.api.editMessageText(ctx.chat.id, loading.message_id, msg, {
        parse_mode: 'Markdown',
        link_preview_options: { is_disabled: true },
      });
    } catch (error) {
      console.error('Error in /wallet command:', error);
      await ctx.api.editMessageText(
        ctx.chat.id,
        loading.message_id,
        '❌ Failed to fetch balance. Please try again.'
      );
    }
  });
}
