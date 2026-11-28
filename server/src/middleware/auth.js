import jwt from 'jsonwebtoken';

export function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header.' });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(500).json({ error: 'Server authentication is not configured.' });
  }

  const token = header.slice(7).trim();
  try {
    const decoded = jwt.verify(token, secret);
    req.issuer = {
      id: decoded.id,
      email: decoded.email,
      orgName: decoded.orgName,
    };
    return next();
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Token expired.' : 'Invalid token.';
    return res.status(401).json({ error: message });
  }
}