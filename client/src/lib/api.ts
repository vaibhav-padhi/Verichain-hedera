const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export interface Issuer {
  id: number;
  orgName: string;
  email: string;
}

export interface CredentialRecord {
  id: number;
  doc_hash: string;
  title: string;
  recipient_label: string | null;
  batch_id: string | null;
  topic_id: string;
  sequence_number: number;
  tx_id: string;
  consensus_timestamp: string | null;
  status: 'ACTIVE' | 'REVOKED';
  created_at: string;
  verifyUrl: string;
  hashscanUrl: string;
}

export interface VerifyResult {
  verified: boolean;
  verdict: 'AUTHENTIC' | 'REVOKED' | 'TAMPERED_OR_UNKNOWN' | 'ON_CHAIN_MISMATCH';
  docHash: string;
  title?: string;
  issuerOrg?: string;
  status?: string;
  topicId?: string;
  sequenceNumber?: number;
  txId?: string;
  consensusTimestamp?: string;
  issuedAt?: string;
  mirrorNodeUrl?: string;
  hashscanUrl?: string;
  message?: string;
}

export function getToken(): string | null {
  return localStorage.getItem('verichain_token');
}

export function getStoredIssuer(): Issuer | null {
  const raw = localStorage.getItem('verichain_issuer');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Issuer;
  } catch {
    return null;
  }
}

export function saveAuth(token: string, issuer: Issuer) {
  localStorage.setItem('verichain_token', token);
  localStorage.setItem('verichain_issuer', JSON.stringify(issuer));
}

export function clearAuth() {
  localStorage.removeItem('verichain_token');
  localStorage.removeItem('verichain_issuer');
}

async function parseJson(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function checkHealth() {
  const res = await fetch(`${API_BASE}/api/health`);
  return parseJson(res) as Promise<{ status: string; hederaConfigured: boolean }>;
}

export async function registerIssuer(orgName: string, email: string, password: string) {
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orgName, email, password }),
  });
  return parseJson(res) as Promise<{ token: string; issuer: Issuer }>;
}

export async function loginIssuer(email: string, password: string) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return parseJson(res) as Promise<{ token: string; issuer: Issuer }>;
}

export async function listCredentials() {
  const res = await fetch(`${API_BASE}/api/credentials`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  return parseJson(res) as Promise<{ credentials: CredentialRecord[] }>;
}

export async function issuePdfCredential(file: File, title: string, recipientLabel: string) {
  const form = new FormData();
  form.append('file', file);
  if (title.trim()) form.append('title', title.trim());
  if (recipientLabel.trim()) form.append('recipientLabel', recipientLabel.trim());

  const res = await fetch(`${API_BASE}/api/credentials/issue`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${getToken()}` },
    body: form,
  });
  return parseJson(res);
}

export async function issueBatchCsv(file: File) {
  const form = new FormData();
  form.append('file', file);

  const res = await fetch(`${API_BASE}/api/credentials/batch`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${getToken()}` },
    body: form,
  });
  return parseJson(res);
}

export async function revokeCredential(id: number) {
  const res = await fetch(`${API_BASE}/api/credentials/${id}/revoke`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  return parseJson(res);
}

export async function verifyPdfFile(file: File) {
  const form = new FormData();
  form.append('file', file);

  const res = await fetch(`${API_BASE}/api/credentials/verify`, {
    method: 'POST',
    body: form,
  });
  return parseJson(res) as Promise<VerifyResult>;
}

export async function verifyByHash(hash: string) {
  const res = await fetch(`${API_BASE}/api/credentials/verify/${encodeURIComponent(hash)}`);
  return parseJson(res) as Promise<VerifyResult>;
}