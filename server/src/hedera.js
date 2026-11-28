import { Client, PrivateKey, TopicMessageSubmitTransaction } from '@hashgraph/sdk';

const MIRROR_NODE_BASE = 'https://testnet.mirrornode.hedera.com/api/v1';

let cachedClient = null;
let cachedOperatorKey = null;

export function parsePrivateKey(rawKey) {
  const key = rawKey.trim();
  if (key.startsWith('302e') || key.startsWith('3030')) {
    return PrivateKey.fromStringDer(key);
  }
  if (key.startsWith('0x') || key.length === 64) {
    return PrivateKey.fromStringECDSA(key);
  }
  return PrivateKey.fromStringDer(key);
}

export function getHederaClient() {
  if (cachedClient) return { client: cachedClient, operatorKey: cachedOperatorKey };

  const accountId = process.env.HEDERA_ACCOUNT_ID?.trim();
  const rawPrivateKey = process.env.HEDERA_PRIVATE_KEY?.trim();

  if (!accountId || !rawPrivateKey) {
    throw new Error('Missing HEDERA_ACCOUNT_ID or HEDERA_PRIVATE_KEY in environment.');
  }

  cachedOperatorKey = parsePrivateKey(rawPrivateKey);
  cachedClient = Client.forTestnet().setOperator(accountId, cachedOperatorKey);
  return { client: cachedClient, operatorKey: cachedOperatorKey };
}

export async function anchorHashToHCS({ docHash, issuerId, batchId = null }) {
  const topicId = process.env.HEDERA_TOPIC_ID?.trim();
  if (!topicId) {
    throw new Error('Missing HEDERA_TOPIC_ID in environment. Run "npm run create-topic" first.');
  }

  // Zero-PII payload strictly under HCS 1024-byte single-chunk limit
  const payload = {
    v: 1,
    docHash,
    issuerId: String(issuerId),
    batchId: batchId ? String(batchId) : null,
    issuedAt: new Date().toISOString(),
  };

  const serialized = JSON.stringify(payload);
  if (Buffer.byteLength(serialized, 'utf8') > 1024) {
    throw new Error('HCS payload exceeds 1024-byte single-chunk limit.');
  }

  const { client } = getHederaClient();
  const txResponse = await new TopicMessageSubmitTransaction()
    .setTopicId(topicId)
    .setMessage(serialized)
    .execute(client);

  const receipt = await txResponse.getReceipt(client);

  return {
    txId: txResponse.transactionId.toString(),
    topicId,
    sequenceNumber: Number(receipt.topicSequenceNumber.toString()),
    status: receipt.status.toString(),
    issuedAt: payload.issuedAt,
  };
}

export async function verifyOnMirrorNode(topicId, sequenceNumber, options = {}) {
  const maxAttempts = options.maxAttempts ?? 5;
  const baseDelayMs = options.baseDelayMs ?? 1500;
  const mirrorNodeUrl = `${MIRROR_NODE_BASE}/topics/${encodeURIComponent(topicId)}/messages/${encodeURIComponent(sequenceNumber)}`;

  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(mirrorNodeUrl, {
        headers: { Accept: 'application/json' },
      });

      if (response.ok) {
        const data = await response.json();
        const decoded = Buffer.from(data.message, 'base64').toString('utf8');
        let payload;
        try {
          payload = JSON.parse(decoded);
        } catch {
          payload = { raw: decoded };
        }

        return {
          found: true,
          consensusTimestamp: data.consensus_timestamp,
          runningHash: data.running_hash,
          payload,
          mirrorNodeUrl,
          hashscanUrl: `https://hashscan.io/testnet/topic/${topicId}`,
        };
      }

      // Mirror Node takes 3-5s to index newly anchored HCS messages
      if ((response.status === 404 || response.status === 429 || response.status >= 500) && attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * attempt));
        continue;
      }

      if (response.status === 404) {
        return { found: false, mirrorNodeUrl };
      }

      lastError = new Error(`Mirror Node HTTP ${response.status}`);
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * attempt));
      }
    }
  }

  throw lastError || new Error('Failed to query Hedera Mirror Node.');
}