# VeriChain — Tamper-Proof Credential Verifier (Hedera HCS)

Full-stack credential issuance and public verification platform backed by the **Hedera Consensus Service (HCS)**. Organizations anchor SHA-256 document fingerprints to a private Hedera topic with zero PII on-chain, and anyone can verify a PDF or QR code directly against the Hedera Testnet Mirror Node.

- **Live Testnet Topic:** [`0.0.11645287` on HashScan](https://hashscan.io/testnet/topic/0.0.11645287)
- **Stack:** React 19, TypeScript, Tailwind CSS, Node.js (ESM), Express, SQLite (`node:sqlite`), `@hashgraph/sdk`

## Screenshots

### Public Zero-Login Verification Portal
![Public Verification Verdict](docs/screenshots/verify-authentic.png)

### Issuer Dashboard (Single PDF + Batch CSV + QR Registry)
![Issuer Dashboard](docs/screenshots/issuer-dashboard.png)

## Architecture

```mermaid
flowchart LR
  A[Issuer uploads PDF or CSV] --> B[Express API + Multer MemoryStorage]
  B --> C[Compute SHA-256 Hash]
  C --> D[Anchor Zero-PII JSON to Private HCS Topic]
  C --> E[(SQLite Registry: Metadata + Seq # + Status)]
  F[Verifier drops PDF or scans QR] --> G[Recompute SHA-256 / Lookup Hash]
  G --> H[Query Hedera Mirror Node REST API]
  H --> I{On-Chain Hash Match & Active?}
  I -->|Yes| J[AUTHENTIC + Consensus Timestamp + HashScan Link]
  I -->|No / Altered| K[TAMPERED OR UNKNOWN / REVOKED]
```

## Design Decisions & Trade-offs

- **Zero-PII On-Chain Storage:** Public ledgers are immutable, so personal data (names, emails, raw PDFs) never touches Hedera. Only a compact JSON payload (`< 1 KB`, within HCS's 1,024-byte single-chunk limit) containing `{ v, docHash, issuerId, batchId, issuedAt }` is anchored on-chain.
- **Private HCS Topic (`SubmitKey`) over Smart Contracts:** Anchoring via HCS costs ~$0.0001 USD per message with 3-5 second finality, making batch issuance economically viable compared to EVM contract storage. Setting a `SubmitKey` ensures only this backend can submit messages while keeping verification publicly auditable.
- **Mirror Node Propagation Handling:** Because Hedera Mirror Nodes take ~3-5 seconds to index newly submitted consensus messages, the verification client implements a bounded retry loop with linear backoff so freshly issued QR links verify reliably instead of returning transient `404`s.
- **In-Memory Hashing + Built-in `node:sqlite`:** Uploaded PDFs are hashed directly in memory with `node:crypto` (no sensitive files written to disk) and indexed in SQLite (WAL mode, indexed on `doc_hash` and `issuer_id`) with a clean path to PostgreSQL in production.

## API Reference

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check & Hedera configuration status |
| `POST` | `/api/auth/register` | Public | Register an issuing organization (bcrypt + JWT) |
| `POST` | `/api/auth/login` | Public | Authenticate issuer and receive Bearer JWT |
| `GET` | `/api/credentials` | Bearer JWT | List all credentials issued by the authenticated org |
| `POST` | `/api/credentials/issue` | Bearer JWT | Hash an uploaded PDF (SHA-256) and anchor to HCS |
| `POST` | `/api/credentials/batch` | Bearer JWT | Canonicalize & anchor up to 100 CSV rows in a batch |
| `PATCH` | `/api/credentials/:id/revoke` | Bearer JWT | Mark an issued credential as `REVOKED` |
| `POST` | `/api/credentials/verify` | Public | Hash uploaded PDF and verify against Hedera Mirror Node |
| `GET` | `/api/credentials/verify/:hash` | Public | Verify a 64-char SHA-256 hash (QR code target) |

## Local Setup

### Prerequisites
- Node.js v22.5+ (tested on Node v26)
- Free Hedera Testnet account from [portal.hedera.com](https://portal.hedera.com/)

### 1. Configure & Run the Backend
```bash
cd server
npm install
cp .env.example .env
# Add HEDERA_ACCOUNT_ID, HEDERA_PRIVATE_KEY, and JWT_SECRET to server/.env
npm run create-topic
# Paste the printed HEDERA_TOPIC_ID into server/.env
npm run dev
```

### 2. Run the Frontend
```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`.
