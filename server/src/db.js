import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'verichain.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS issuers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS credentials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    issuer_id INTEGER NOT NULL,
    doc_hash TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    recipient_label TEXT,
    batch_id TEXT,
    topic_id TEXT NOT NULL,
    sequence_number INTEGER NOT NULL,
    tx_id TEXT NOT NULL,
    consensus_timestamp TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (issuer_id) REFERENCES issuers(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_credentials_doc_hash ON credentials(doc_hash);
  CREATE INDEX IF NOT EXISTS idx_credentials_issuer_id ON credentials(issuer_id);
`);

export default db;