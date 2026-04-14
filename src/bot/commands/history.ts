import { Bot } from 'grammy';
import { getWallet } from '../../services/wallet.service';
import { getRecentTransactions } from '../../db/database';
import { formatNumber, formatUSD, formatNGN, shortenAddress } from '../../utils/format';
import { txExplorerUrl } from '../../utils/solana';

export function registerHistoryCommand(bot: Bot): void {
  bot.command('history', async (ctx) => {
    const telegramId = String(ctx.from?.id);
    const wallet = getWallet(telegramId);

    if (!wallet) {
      await ctx.reply('👋 You don\'t have a wallet yet. Use /start to create one.');
      return;
    }

    const txs = getRecentTransactions(wallet.id, 10);

    if (txs.length === 0) {
      await ctx.reply('📭 *No transactions yet.*\n\nBuy your first token to get started!', {
        parse_mode: 'Markdown',
      });
      return;
    }

    let msg = `📜 *Recent Transactions*\n━━━━━━━━━━━━━━\n\n`;

    for (const tx of txs) {
      const date = new Date(tx.created_at * 1000).toLocaleString('en-NG', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });

      const typeEmoji = tx.type === 'buy' ? '🟢 Buy' : '🔴 Sell';
      const symbol = tx.token_symbol ?? shortenAddress(tx.token_address, 4);
      const statusEmoji =
        tx.status === 'confirmed' ? '✅' : tx.status === 'failed' ? '❌' : '⏳';

      msg += `${statusEmoji} *${typeEmoji} ${symbol}*\n`;
      msg += `   ${formatNumber(tx.sol_amount, 4)} SOL`;

      if (tx.usd_value) {
        msg += ` · ${formatUSD(tx.usd_value)}`;
      }
      if (tx.ngn_value) {
        msg += ` / ${formatNGN(tx.ngn_value)}`;
      }
      msg += `\n   _${date}_`;

      if (tx.tx_signature) {
        msg += ` · [View](${txExplorerUrl(tx.tx_signature)})`;
      }
      msg += `\n\n`;
    }

    await ctx.reply(msg, {
      parse_mode: 'Markdown',
      link_preview_options: { is_disabled: true },
    });
  });
}
