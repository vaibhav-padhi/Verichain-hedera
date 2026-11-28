import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { Client, PrivateKey, TopicCreateTransaction } from '@hashgraph/sdk';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

function parsePrivateKey(rawKey) {
  const key = rawKey.trim();
  if (key.startsWith('302e') || key.startsWith('3030')) {
    return PrivateKey.fromStringDer(key);
  }
  if (key.startsWith('0x') || key.length === 64) {
    return PrivateKey.fromStringECDSA(key);
  }
  return PrivateKey.fromStringDer(key);
}

async function main() {
  const accountId = process.env.HEDERA_ACCOUNT_ID?.trim();
  const rawPrivateKey = process.env.HEDERA_PRIVATE_KEY?.trim();

  if (!accountId || !rawPrivateKey) {
    console.error('Error: Set HEDERA_ACCOUNT_ID and HEDERA_PRIVATE_KEY in server/.env first.');
    process.exit(1);
  }

  const privateKey = parsePrivateKey(rawPrivateKey);
  const client = Client.forTestnet().setOperator(accountId, privateKey);

  try {
    console.log('Creating private Hedera Consensus Service (HCS) topic on Testnet...');
    const txResponse = await new TopicCreateTransaction()
      .setTopicMemo('VeriChain Tamper-Proof Credential Registry')
      .setSubmitKey(privateKey.publicKey)
      .execute(client);

    const receipt = await txResponse.getReceipt(client);
    const topicId = receipt.topicId.toString();

    console.log('\nPrivate HCS Topic created successfully!');
    console.log(`HEDERA_TOPIC_ID=${topicId}`);
    console.log(`HashScan: https://hashscan.io/testnet/topic/${topicId}`);
    console.log('\nPaste HEDERA_TOPIC_ID into your server/.env file.');
  } finally {
    client.close();
  }
}

main().catch((err) => {
  console.error('Failed to create HCS topic:', err.message);
  process.exit(1);
});