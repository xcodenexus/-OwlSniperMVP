# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

OwlSniper is a Telegram trading bot for Solana tokens, targeting Nigerian crypto traders. It lets users scan tokens for safety, buy/sell via Jupiter DEX aggregator, view portfolios, and see real-time SOL/NGN rates via Binance P2P.

## Commands

```bash
# Run in development (ts-node, hot-ish)
npm run dev

# Compile TypeScript to dist/
npm run build

# Run compiled output
npm start

# Generate a new ENCRYPTION_KEY value
npm run generate-key
```

There are no tests in this project.

## Environment Setup

Copy `.env.example` to `.env` and fill in:

| Variable | Required | Notes |
|---|---|---|
| `BOT_TOKEN` | Yes | Telegram bot token from @BotFather |
| `HELIUS_API_KEY` | Yes | Helius RPC + DAS API key |
| `ENCRYPTION_KEY` | Yes | 64-char hex (32 bytes) — run `npm run generate-key` |
| `DATABASE_PATH` | No | Defaults to `./owlsniper.db` |
| `FEE_WALLET_ADDRESS` | No | Solana address to receive 1% trade fees |
| `ADMIN_CHAT_ID` | No | Telegram chat ID for error alerts |

**Critical**: `ENCRYPTION_KEY` must never change after wallets are created — changing it makes all stored private keys unrecoverable.

## Architecture

### Entry Point (`src/index.ts`)
Initializes the DB, registers all bot commands and callbacks, sets up paste-detection (any valid Solana address typed in chat auto-triggers a scan), and wires the global error handler + admin notifier.

### Layer Structure

```
src/
  config/
    env.ts          — Typed env vars, throws on missing required vars
    constants.ts    — Fee %, slippage defaults, RPC/Jupiter URLs, buy presets
  db/
    database.ts     — SQLite singleton (better-sqlite3), migrations, typed DB helpers
  services/
    wallet.service.ts    — Keypair generation, AES-256-GCM encrypt/decrypt, DB persistence
    scanner.service.ts   — Token safety scoring (0–100), SAFE/CAUTION/DANGER rating
    swap.service.ts      — Jupiter quote + swap execution (buy & sell)
    rate.service.ts      — NGN/USDT rate from Binance P2P, fallback to open.er-api.com
    portfolio.service.ts — On-chain SOL balance + token holdings, PnL vs DB cost basis
    fee.service.ts       — Fee-related helpers
  utils/
    crypto.ts       — AES-256-GCM encrypt/decrypt (iv:authTag:ciphertext hex format)
    helius.ts       — Helius DAS API: getAsset, getAssetsByOwner
    solana.ts       — Solana address validation
    format.ts       — USD/NGN number formatting
    admin.ts        — Admin notifier (lazy-init, called after bot.api is ready)
  bot/
    bot.ts          — Grammy Bot instance
    scanFlow.ts     — Shared scan → safety card → buy keyboard flow; pendingBuys Map
    commands/       — One file per slash command
    callbacks/      — buyConfirm.ts, sellConfirm.ts (inline keyboard handlers)
```

### Key Data Flows

**Buy flow**: User pastes token address (or `/scan`) → `runScanFlow` scans + stores `pendingBuys[telegramId]` → user taps buy preset → `buyConfirm` callback reads pending state → `executeBuy` deducts 1% fee, calls Jupiter quote then swap, confirms on-chain → records transaction in DB.

**Sell flow**: `/sell` fetches live portfolio holdings → user selects token → `sellConfirm` callback calls `executeSell` (token→SOL, 1% fee on received SOL) → records transaction.

**Rate**: `getCurrentRate()` is in-memory cached for 60s. Primary: Binance P2P median of 10 ads. Fallback: open.er-api.com. Stale cache used if all fetches fail.

### Database

SQLite with WAL mode. Tables: `wallets`, `transactions`, `token_cache`, `rate_history`, `settings`, `referrals`. Migrations run inline in `runMigrations()` — add new `CREATE TABLE IF NOT EXISTS` or `ALTER TABLE` statements there.

### Security Notes

- Private keys are AES-256-GCM encrypted before DB storage. The key is only decrypted in memory during transaction signing (`decryptKeypair`).
- Encrypted format: `ivHex:authTagHex:ciphertextHex` — all three parts required for decryption.

### External APIs

- **Helius** (RPC + DAS): token metadata, authority info, wallet asset enumeration
- **Jupiter** (`quote-api.jup.ag/v6`): swap quotes and transaction construction
- **Binance P2P** (`p2p.binance.com`): NGN/USDT rates
- **open.er-api.com**: fallback USD→NGN rate
