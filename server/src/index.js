import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import authRoutes from './routes/auth.js';
import credentialRoutes from './routes/credentials.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'verichain-server',
    hederaConfigured: Boolean(
      process.env.HEDERA_ACCOUNT_ID &&
        process.env.HEDERA_PRIVATE_KEY &&
        process.env.HEDERA_TOPIC_ID
    ),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/credentials', credentialRoutes);

// Global error handler (including Multer file size limits)
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }
  console.error('Unhandled error:', err);
  return res.status(500).json({ error: 'Internal server error.' });
});

app.listen(PORT, () => {
  console.log(`VeriChain API running on http://localhost:${PORT}`);
});