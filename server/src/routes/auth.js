import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

function signToken(issuer) {
  return jwt.sign(
    { id: issuer.id, email: issuer.email, orgName: issuer.org_name },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

router.post('/register', async (req, res) => {
  try {
    const orgName = req.body?.orgName?.trim();
    const email = req.body?.email?.trim().toLowerCase();
    const password = req.body?.password;

    if (!orgName || !email || !password) {
      return res.status(400).json({ error: 'orgName, email, and password are required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const existing = db.prepare('SELECT id FROM issuers WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'An issuer account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = db
      .prepare('INSERT INTO issuers (org_name, email, password_hash) VALUES (?, ?, ?)')
      .run(orgName, email, passwordHash);

    const issuer = { id: Number(result.lastInsertRowid), org_name: orgName, email };
    const token = signToken(issuer);

    return res.status(201).json({
      token,
      issuer: { id: issuer.id, orgName: issuer.org_name, email: issuer.email },
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Failed to register issuer.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const email = req.body?.email?.trim().toLowerCase();
    const password = req.body?.password;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const issuer = db.prepare('SELECT * FROM issuers WHERE email = ?').get(email);
    if (!issuer) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await bcrypt.compare(password, issuer.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(issuer);
    return res.json({
      token,
      issuer: { id: issuer.id, orgName: issuer.org_name, email: issuer.email },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Failed to log in.' });
  }
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({ issuer: req.issuer });
});

export default router;