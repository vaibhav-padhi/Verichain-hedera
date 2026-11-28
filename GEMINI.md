# VeriChain — Tamper-Proof Credential Verifier (Hedera HCS)

## Project Goal
Full-stack credential issuance and verification app backed by Hedera Consensus Service (HCS) on Testnet.

## Architecture & Hard Rules
- **Zero-PII On-Chain:** NEVER submit names, emails, or raw PDFs to Hedera. Only submit compact JSON (< 1 KB) containing: `{ version, docHash, issuerId, issuedAt, batchId }`.
- **Private HCS Topic:** Create the topic with a `SubmitKey` set to the operator public key so only this backend can write messages.
- **Verification Source of Truth:** Verify credentials against the Hedera Testnet Mirror Node REST API (`https://testnet.mirrornode.hedera.com/api/v1/topics/{topicId}/messages/{sequenceNumber}`) by decoding the base64 `message` field and comparing SHA-256 hashes.
- **Stack:**
  - `/server`: Node.js, Express, ESM JS or TypeScript, `@hashgraph/sdk`, `multer` (memory storage), `crypto` (SHA-256), `jsonwebtoken` + `bcryptjs` (issuer auth), `csv-parse`, SQLite (`better-sqlite3` or Prisma) for fast local dev with easy Postgres swap.
  - `/client`: Vite + React + TypeScript + Tailwind CSS + `qrcode.react`.
- **Git Hygiene:** After completing each feature milestone, summarize what changed and suggest a Conventional Commit message (`feat:`, `fix:`, `docs:`). Never commit `.env`.
