<!-- Replace the line below with your own banner image once you have one -->
<!-- ![OwlSniper Banner](assets/banner.png) -->

# 🦉 OwlSniper

[![Status](https://img.shields.io/badge/status-in%20development-yellow?style=for-the-badge)](https://github.com)
[![Node.js](https://img.shields.io/badge/Node.js-22+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Solana](https://img.shields.io/badge/Solana-Mainnet-9945FF?style=for-the-badge&logo=solana&logoColor=white)](https://solana.com)
[![Telegram](https://img.shields.io/badge/Telegram-Bot-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)](https://telegram.org)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue?style=for-the-badge)](LICENSE)

> **⚠️ This project is currently in active development. Features may be incomplete or subject to change.**

A Telegram-based Solana token sniper bot built for Nigerian crypto traders. Buy and sell tokens directly in Telegram, scan for safety before every trade, and see all values in both **USD** and **Nigerian Naira (₦)** — powered by live Binance P2P rates.

---

## Features

- **🔍 Token Safety Scanner** — checks mint authority, freeze authority, holder distribution, and Jupiter liquidity before every buy. Rates tokens SAFE / CAUTION / DANGER.
- **⚡ One-tap Trading** — paste any Solana token address directly in chat to instantly scan and buy. No commands needed.
- **💰 NGN-native P&L** — every trade shows your profit/loss in Naira using live Binance P2P rates.
- **📊 Portfolio View** — live holdings with current prices and P&L % vs your cost basis.
- **📜 Trade History** — last 10 trades with Solscan links.
- **🔐 Self-custody** — wallets are generated on-device, private keys encrypted with AES-256-GCM. Export your key to Phantom or Solflare anytime.
- **⚙️ Configurable** — adjust slippage tolerance per user.

---

## Bot Commands

| Command | Description |
|---|---|
| `/start` | Create your wallet or view your address |
| `/wallet` | Check SOL balance in SOL, USD, and ₦ |
| `/buy <address>` | Scan a token and show buy options |
| `/sell` | View holdings and sell by percentage |
| `/scan <address>` | Safety scan without buying |
| `/portfolio` | Full portfolio with P&L |
| `/history` | Last 10 transactions |
| `/rate` | Current USDT/NGN rate from Binance P2P |
| `/settings` | Change slippage tolerance |
| `/export` | Export private key (for wallet import) |
| `/help` | Full usage guide |

> **Tip:** Just paste a Solana token address directly in the chat — no command needed. The bot auto-detects it.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Bot framework | [grammY](https://grammy.dev) |
| Blockchain | [Solana Web3.js](https://solana-labs.github.io/solana-web3.js/) |
| DEX aggregator | [Jupiter V6](https://station.jup.ag/docs/apis/swap-api) |
| Token data | [Helius DAS API](https://docs.helius.dev) |
| NGN rates | Binance P2P |
| Database | SQLite via [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) |
| Language | TypeScript (strict mode) |

---

## Setup

### Prerequisites

- Node.js 18+
- A Telegram bot token from [@BotFather](https://t.me/BotFather)
- A [Helius](https://helius.dev) API key (free tier works)

### Installation

```bash
git clone https://github.com/YOUR_USERNAME/owlsniper.git
cd owlsniper
npm install
```

### Configuration

```bash
cp .env.example .env
```

Fill in `.env`:

```env
BOT_TOKEN=your_telegram_bot_token
HELIUS_API_KEY=your_helius_api_key
ENCRYPTION_KEY=          # generate one with: npm run generate-key
DATABASE_PATH=./owlsniper.db
FEE_WALLET_ADDRESS=      # your Solana wallet to receive 1% fees
ADMIN_CHAT_ID=           # optional: your Telegram chat ID for error alerts
```

> **Important:** Generate a unique `ENCRYPTION_KEY` before first run and never change it — all stored private keys depend on it.

### Run

```bash
# Development
npm run dev

# Production (build first)
npm run build
npm start
```

---

## How It Works

### Buy Flow
1. User pastes a token address (or `/buy <address>`)
2. Bot fetches token metadata from Helius and runs safety checks in parallel
3. Safety card shown with SAFE / CAUTION / DANGER rating
4. User taps a buy preset (0.1 / 0.5 / 1.0 SOL)
5. Bot gets Jupiter quote → signs & submits swap → confirms on-chain
6. 1% fee deducted from SOL input, trade logged with USD + NGN values

### Safety Checks (scored 0–100)

| Check | Weight |
|---|---|
| Mint authority revoked | 35 pts |
| Freeze authority revoked | 20 pts |
| Top 10 holders < 50% of supply | 25 pts |
| Jupiter liquidity exists | 15 pts |
| Token has metadata | 5 pts |

Score ≥ 75 → **SAFE** · Score 45–74 → **CAUTION** · Score < 45 → **DANGER**

---

## Security

- Private keys are encrypted with **AES-256-GCM** before database storage.
- The `ENCRYPTION_KEY` env var is the only thing that can decrypt them — keep it safe.
- Keys are decrypted in memory only for the duration of a transaction, then discarded.
- Users can `/export` their key at any time to self-custody in Phantom or Solflare.

---

## Revenue Model

OwlSniper charges a **1% fee** on every swap (buy and sell). Fees are collected in SOL and sent to `FEE_WALLET_ADDRESS` before/after each trade.

---

## Roadmap

- [ ] Bybit P2P + Quidax rate sources
- [ ] Copy trading (`/copy <wallet>`)
- [ ] New token launch alerts
- [ ] Referral system
- [ ] Limit orders + stop-loss
- [ ] BSC and Base chain support

---

## Contributing

This project is in early development. Issues and PRs are welcome once the MVP is stable.

---

*Built for the Nigerian crypto community. 🇳🇬*
