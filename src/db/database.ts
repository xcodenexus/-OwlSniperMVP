import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { env } from '../config/env';

let db: Database.Database | null = null;

/**
 * Returns the singleton database connection.
 * Creates the database file and runs migrations on first call.
 */
export function getDb(): Database.Database {
  if (db) return db;

  const dbPath = path.resolve(env.DATABASE_PATH);
  const dbDir = path.dirname(dbPath);

  // Ensure the directory exists
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  db = new Database(dbPath);

  // Enable WAL mode for better performance
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Run migrations
  runMigrations(db);

  console.log(`✅ Database connected: ${dbPath}`);
  return db;
}

/**
 * Closes the database connection (for graceful shutdown).
 */
export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
    console.log('Database connection closed.');
  }
}

function runMigrations(database: Database.Database): void {
  // Migration 1: Core tables
  database.exec(`
    CREATE TABLE IF NOT EXISTS wallets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      telegram_id TEXT NOT NULL UNIQUE,
      public_key TEXT NOT NULL,
      encrypted_private_key TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      wallet_id INTEGER NOT NULL REFERENCES wallets(id),
      type TEXT NOT NULL CHECK(type IN ('buy', 'sell')),
      token_address TEXT NOT NULL,
      token_symbol TEXT,
      token_amount REAL,
      sol_amount REAL NOT NULL,
      usd_value REAL,
      ngn_value REAL,
      ngn_rate REAL,
      fee_sol REAL,
      tx_signature TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'confirmed', 'failed')),
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS token_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_address TEXT NOT NULL UNIQUE,
      name TEXT,
      symbol TEXT,
      decimals INTEGER,
      supply REAL,
      mint_authority TEXT,
      freeze_authority TEXT,
      top_holders_json TEXT,
      liquidity_usd REAL,
      safety_score INTEGER,
      safety_rating TEXT CHECK(safety_rating IN ('SAFE', 'CAUTION', 'DANGER')),
      fetched_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS rate_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      buy_rate REAL,
      sell_rate REAL,
      fetched_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS settings (
      wallet_id INTEGER NOT NULL PRIMARY KEY REFERENCES wallets(id),
      default_slippage INTEGER NOT NULL DEFAULT 100,
      default_buy_amount REAL NOT NULL DEFAULT 0.1,
      language TEXT NOT NULL DEFAULT 'en',
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS referrals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      referrer_wallet_id INTEGER NOT NULL REFERENCES wallets(id),
      referred_wallet_id INTEGER NOT NULL REFERENCES wallets(id),
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      UNIQUE(referred_wallet_id)
    );
  `);

  console.log('✅ Database migrations applied.');
}

// ─── Wallet Helpers ───────────────────────────────────────────────────────────

export interface WalletRow {
  id: number;
  telegram_id: string;
  public_key: string;
  encrypted_private_key: string;
  created_at: number;
  updated_at: number;
}

export function getWalletByTelegramId(telegramId: string): WalletRow | null {
  const db = getDb();
  const stmt = db.prepare('SELECT * FROM wallets WHERE telegram_id = ?');
  return (stmt.get(telegramId) as WalletRow) || null;
}

export function createWallet(
  telegramId: string,
  publicKey: string,
  encryptedPrivateKey: string
): WalletRow {
  const db = getDb();
  const insert = db.prepare(`
    INSERT INTO wallets (telegram_id, public_key, encrypted_private_key)
    VALUES (?, ?, ?)
    RETURNING *
  `);

  const wallet = insert.get(telegramId, publicKey, encryptedPrivateKey) as WalletRow;

  // Create default settings for new wallet
  const settings = db.prepare(`
    INSERT OR IGNORE INTO settings (wallet_id) VALUES (?)
  `);
  settings.run(wallet.id);

  return wallet;
}

// ─── Rate History Helpers ─────────────────────────────────────────────────────

export function insertRateHistory(
  source: string,
  buyRate: number,
  sellRate: number
): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO rate_history (source, buy_rate, sell_rate) VALUES (?, ?, ?)
  `).run(source, buyRate, sellRate);
}

// ─── Transaction Helpers ──────────────────────────────────────────────────────

export interface TransactionRow {
  id: number;
  wallet_id: number;
  type: 'buy' | 'sell';
  token_address: string;
  token_symbol?: string;
  token_amount?: number;
  sol_amount: number;
  usd_value?: number;
  ngn_value?: number;
  ngn_rate?: number;
  fee_sol?: number;
  tx_signature?: string;
  status: 'pending' | 'confirmed' | 'failed';
  created_at: number;
}

export function createTransaction(
  data: Omit<TransactionRow, 'id' | 'created_at' | 'status'>
): TransactionRow {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO transactions
      (wallet_id, type, token_address, token_symbol, token_amount,
       sol_amount, usd_value, ngn_value, ngn_rate, fee_sol, tx_signature, status)
    VALUES
      (@wallet_id, @type, @token_address, @token_symbol, @token_amount,
       @sol_amount, @usd_value, @ngn_value, @ngn_rate, @fee_sol, @tx_signature, 'pending')
    RETURNING *
  `);
  // Ensure all optional fields are explicitly null so better-sqlite3 never
  // throws "Missing named parameter" when callers omit optional properties.
  const row = {
    wallet_id:     data.wallet_id,
    type:          data.type,
    token_address: data.token_address,
    token_symbol:  data.token_symbol  ?? null,
    token_amount:  data.token_amount  ?? null,
    sol_amount:    data.sol_amount,
    usd_value:     data.usd_value     ?? null,
    ngn_value:     data.ngn_value     ?? null,
    ngn_rate:      data.ngn_rate      ?? null,
    fee_sol:       data.fee_sol       ?? null,
    tx_signature:  data.tx_signature  ?? null,
  };
  return stmt.get(row) as TransactionRow;
}

export function updateTransactionStatus(
  id: number,
  status: 'confirmed' | 'failed',
  txSignature?: string
): void {
  const db = getDb();
  db.prepare(`
    UPDATE transactions SET status = ?, tx_signature = COALESCE(?, tx_signature) WHERE id = ?
  `).run(status, txSignature ?? null, id);
}

export function updateTransactionDetails(
  id: number,
  status: 'confirmed' | 'failed',
  details: {
    txSignature?: string;
    tokenAmount?: number;
    solAmount?: number;
    usdValue?: number;
    ngnValue?: number;
    ngnRate?: number;
  }
): void {
  const db = getDb();
  db.prepare(`
    UPDATE transactions SET
      status       = @status,
      tx_signature = COALESCE(@txSignature, tx_signature),
      token_amount = COALESCE(@tokenAmount, token_amount),
      sol_amount   = COALESCE(@solAmount,   sol_amount),
      usd_value    = COALESCE(@usdValue,    usd_value),
      ngn_value    = COALESCE(@ngnValue,    ngn_value),
      ngn_rate     = COALESCE(@ngnRate,     ngn_rate)
    WHERE id = @id
  `).run({
    id,
    status,
    txSignature: details.txSignature ?? null,
    tokenAmount: details.tokenAmount ?? null,
    solAmount:   details.solAmount   ?? null,
    usdValue:    details.usdValue    ?? null,
    ngnValue:    details.ngnValue    ?? null,
    ngnRate:     details.ngnRate     ?? null,
  });
}

// ─── Settings Helpers ─────────────────────────────────────────────────────────

export interface SettingsRow {
  wallet_id: number;
  default_slippage: number;
  default_buy_amount: number;
  language: string;
  updated_at: number;
}

export function getSettings(walletId: number): SettingsRow {
  const db = getDb();
  // Upsert default row if missing
  db.prepare('INSERT OR IGNORE INTO settings (wallet_id) VALUES (?)').run(walletId);
  return db.prepare('SELECT * FROM settings WHERE wallet_id = ?').get(walletId) as SettingsRow;
}

export function updateSettings(
  walletId: number,
  changes: Partial<Pick<SettingsRow, 'default_slippage' | 'default_buy_amount'>>
): void {
  const db = getDb();
  if (changes.default_slippage !== undefined) {
    db.prepare(
      'UPDATE settings SET default_slippage = ?, updated_at = unixepoch() WHERE wallet_id = ?'
    ).run(changes.default_slippage, walletId);
  }
  if (changes.default_buy_amount !== undefined) {
    db.prepare(
      'UPDATE settings SET default_buy_amount = ?, updated_at = unixepoch() WHERE wallet_id = ?'
    ).run(changes.default_buy_amount, walletId);
  }
}

export function getRecentTransactions(walletId: number, limit: number = 10): TransactionRow[] {
  const db = getDb();
  return db
    .prepare('SELECT * FROM transactions WHERE wallet_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(walletId, limit) as TransactionRow[];
}

export function getTokenPnLData(walletId: number, tokenAddress: string) {
  const db = getDb();
  const summary = db.prepare(`
    SELECT
      SUM(CASE WHEN type = 'buy' THEN token_amount ELSE -token_amount END) as net_token_amount,
      SUM(CASE WHEN type = 'buy' THEN usd_value ELSE 0 END) as total_usd_spent,
      SUM(CASE WHEN type = 'buy' THEN sol_amount ELSE 0 END) as total_sol_spent
    FROM transactions
    WHERE wallet_id = ? AND token_address = ? AND status = 'confirmed'
  `).get(walletId, tokenAddress) as {
    net_token_amount: number | null;
    total_usd_spent: number | null;
    total_sol_spent: number | null;
  };

  return {
    netTokenAmount: summary.net_token_amount ?? 0,
    totalUsdSpent: summary.total_usd_spent ?? 0,
    totalSolSpent: summary.total_sol_spent ?? 0,
  };
}
