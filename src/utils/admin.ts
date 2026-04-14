import { env } from '../config/env';

let botApi: { sendMessage: (chatId: string, text: string) => Promise<unknown> } | null = null;

/**
 * Call this once after the bot is initialized to enable admin error notifications.
 */
export function initAdminNotifier(api: typeof botApi): void {
  botApi = api;
}

/**
 * Sends an error alert to the admin chat (if ADMIN_CHAT_ID is configured).
 * Never throws — used inside error handlers so it must be safe.
 */
export async function notifyAdmin(message: string): Promise<void> {
  if (!env.ADMIN_CHAT_ID || !botApi) return;
  try {
    const truncated = message.length > 3500 ? message.slice(0, 3500) + '…' : message;
    await botApi.sendMessage(
      env.ADMIN_CHAT_ID,
      `🚨 *OwlSniper Error*\n\`\`\`\n${truncated}\n\`\`\`\n_${new Date().toISOString()}_`
    );
  } catch {
    // Swallow — we're already in an error path
  }
}
