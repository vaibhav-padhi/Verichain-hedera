import crypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { anchorHashToHCS, verifyOnMirrorNode } from '../hedera.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB limit
});

function sha256Hex(bufferOrString) {
  return crypto.createHash('sha256').update(bufferOrString).digest('hex');
}

function buildVerifyUrl(docHash) {
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');
  return `${clientUrl}/verify/${docHash}`;
}

// List all credentials issued by the authenticated issuer
router.get('/', requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, doc_hash, title, recipient_label, batch_id, topic_id, sequence_number,
              tx_id, consensus_timestamp, status, created_at
       FROM credentials
       WHERE issuer_id = ?
       ORDER BY id DESC`
    )
    .all(req.issuer.id);

  const credentials = rows.map((row) => ({
    ...row,
    verifyUrl: buildVerifyUrl(row.doc_hash),
    hashscanUrl: `https://hashscan.io/testnet/topic/${row.topic_id}`,
  }));

  return res.json({ credentials });
});

// Issue a single PDF credential and anchor its SHA-256 hash to Hedera HCS
router.post('/issue', requireAuth, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'A PDF file upload (field name "file") is required.' });
    }
    const isPdf =
      req.file.mimetype === 'application/pdf' ||
      req.file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      return res.status(400).json({ error: 'Only PDF files are supported for credential issuance.' });
    }

    const title = req.body?.title?.trim() || req.file.originalname;
    const recipientLabel = req.body?.recipientLabel?.trim() || null;
    const docHash = sha256Hex(req.file.buffer);

    const existing = db.prepare('SELECT id, topic_id, sequence_number FROM credentials WHERE doc_hash = ?').get(docHash);
    if (existing) {
      return res.status(409).json({
        error: 'This exact document has already been anchored on Hedera.',
        docHash,
        verifyUrl: buildVerifyUrl(docHash),
      });
    }

    const hcs = await anchorHashToHCS({
      docHash,
      issuerId: req.issuer.id,
      batchId: null,
    });

    const result = db
      .prepare(
        `INSERT INTO credentials (issuer_id, doc_hash, title, recipient_label, batch_id, topic_id, sequence_number, tx_id, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`
      )
      .run(
        req.issuer.id,
        docHash,
        title,
        recipientLabel,
        null,
        hcs.topicId,
        hcs.sequenceNumber,
        hcs.txId
      );

    return res.status(201).json({
      credential: {
        id: Number(result.lastInsertRowid),
        docHash,
        title,
        recipientLabel,
        topicId: hcs.topicId,
        sequenceNumber: hcs.sequenceNumber,
        txId: hcs.txId,
        status: 'ACTIVE',
        verifyUrl: buildVerifyUrl(docHash),
        hashscanUrl: `https://hashscan.io/testnet/topic/${hcs.topicId}`,
      },
    });
  } catch (err) {
    console.error('Issue error:', err);
    return res.status(500).json({ error: err.message || 'Failed to anchor credential on Hedera.' });
  }
});

// Batch issue credentials from a CSV file (zero-PII hashed per row)
router.post('/batch', requireAuth, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'A CSV file upload (field name "file") is required.' });
    }

    const records = parse(req.file.buffer.toString('utf8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    if (!records.length) {
      return res.status(400).json({ error: 'CSV file contains no rows.' });
    }
    if (records.length > 100) {
      return res.status(400).json({ error: 'Batch size limited to 100 records per upload.' });
    }

    const batchId = `batch_${Date.now()}`;
    const results = [];

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const canonical = JSON.stringify(
        Object.keys(row)
          .sort()
          .reduce((acc, key) => {
            acc[key] = row[key];
            return acc;
          }, {})
      );
      const docHash = sha256Hex(canonical);
      const title = row.title || row.course || row.event || `Batch Credential #${i + 1}`;
      const recipientLabel = row.recipient || row.name || row.email || null;

      try {
        const existing = db.prepare('SELECT id FROM credentials WHERE doc_hash = ?').get(docHash);
        if (existing) {
          results.push({ row: i + 1, docHash, status: 'SKIPPED_DUPLICATE', verifyUrl: buildVerifyUrl(docHash) });
          continue;
        }

        const hcs = await anchorHashToHCS({
          docHash,
          issuerId: req.issuer.id,
          batchId,
        });

        db.prepare(
          `INSERT INTO credentials (issuer_id, doc_hash, title, recipient_label, batch_id, topic_id, sequence_number, tx_id, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`
        ).run(
          req.issuer.id,
          docHash,
          title,
          recipientLabel,
          batchId,
          hcs.topicId,
          hcs.sequenceNumber,
          hcs.txId
        );

        results.push({
          row: i + 1,
          docHash,
          title,
          recipientLabel,
          sequenceNumber: hcs.sequenceNumber,
          txId: hcs.txId,
          status: 'ANCHORED',
          verifyUrl: buildVerifyUrl(docHash),
        });
      } catch (rowErr) {
        results.push({ row: i + 1, docHash, status: 'FAILED', error: rowErr.message });
      }
    }

    return res.status(201).json({
      batchId,
      total: records.length,
      anchored: results.filter((r) => r.status === 'ANCHORED').length,
      results,
    });
  } catch (err) {
    console.error('Batch error:', err);
    return res.status(500).json({ error: err.message || 'Failed to process CSV batch.' });
  }
});

// Shared helper to cross-check a hash against SQLite + Hedera Mirror Node
async function verifyDocHash(docHash) {
  const record = db
    .prepare(
      `SELECT c.*, i.org_name
       FROM credentials c
       JOIN issuers i ON i.id = c.issuer_id
       WHERE c.doc_hash = ?`
    )
    .get(docHash);

  if (!record) {
    return {
      verified: false,
      verdict: 'TAMPERED_OR_UNKNOWN',
      docHash,
      message: 'No matching credential hash exists in the registry. Document may be altered or unissued.',
    };
  }

  const mirror = await verifyOnMirrorNode(record.topic_id, record.sequence_number);

  if (!mirror.found || mirror.payload?.docHash !== docHash) {
    return {
      verified: false,
      verdict: 'ON_CHAIN_MISMATCH',
      docHash,
      topicId: record.topic_id,
      sequenceNumber: record.sequence_number,
      mirrorNodeUrl: mirror.mirrorNodeUrl,
      message: 'On-chain Hedera Mirror Node record did not match this document hash.',
    };
  }

  if (!record.consensus_timestamp && mirror.consensusTimestamp) {
    db.prepare('UPDATE credentials SET consensus_timestamp = ? WHERE id = ?').run(
      mirror.consensusTimestamp,
      record.id
    );
  }

  const isRevoked = record.status === 'REVOKED';
  return {
    verified: !isRevoked,
    verdict: isRevoked ? 'REVOKED' : 'AUTHENTIC',
    docHash,
    title: record.title,
    issuerOrg: record.org_name,
    status: record.status,
    topicId: record.topic_id,
    sequenceNumber: record.sequence_number,
    txId: record.tx_id,
    consensusTimestamp: mirror.consensusTimestamp,
    issuedAt: mirror.payload?.issuedAt || record.created_at,
    mirrorNodeUrl: mirror.mirrorNodeUrl,
    hashscanUrl: mirror.hashscanUrl,
  };
}

// Public: verify an uploaded PDF directly
router.post('/verify', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Upload a file (field name "file") to verify.' });
    }
    const docHash = sha256Hex(req.file.buffer);
    const result = await verifyDocHash(docHash);
    return res.json(result);
  } catch (err) {
    console.error('Verify file error:', err);
    return res.status(502).json({ error: err.message || 'Verification failed against Hedera Mirror Node.' });
  }
});

// Public: verify by SHA-256 hash (used by QR code links /verify/:hash)
router.get('/verify/:hash', async (req, res) => {
  try {
    const docHash = req.params.hash?.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(docHash)) {
      return res.status(400).json({ error: 'Invalid SHA-256 hash format.' });
    }
    const result = await verifyDocHash(docHash);
    return res.json(result);
  } catch (err) {
    console.error('Verify hash error:', err);
    return res.status(502).json({ error: err.message || 'Verification failed against Hedera Mirror Node.' });
  }
});

// Protected: revoke an issued credential
router.patch('/:id/revoke', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT id, status FROM credentials WHERE id = ? AND issuer_id = ?')
    .get(id, req.issuer.id);

  if (!existing) {
    return res.status(404).json({ error: 'Credential not found.' });
  }

  db.prepare("UPDATE credentials SET status = 'REVOKED' WHERE id = ?").run(id);
  return res.json({ id, status: 'REVOKED' });
});

export default router;