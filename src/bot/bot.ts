import { Bot, Context } from 'grammy';
import { env } from '../config/env';

// Create the grammY bot instance
export const bot = new Bot(env.BOT_TOKEN);

// Middleware: log all messages
bot.use(async (ctx: Context, next) => {
  const user = ctx.from;
  if (user) {
    console.log(
      `[${new Date().toISOString()}] User ${user.id} (@${user.username ?? 'no_username'}): ${
        ctx.message?.text ?? ctx.callbackQuery?.data ?? '[non-text]'
      }`
    );
  }
  await next();
});
