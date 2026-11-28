import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  FileUp,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { verifyByHash, verifyPdfFile, type VerifyResult } from '../lib/api';

export default function VerifyPage() {
  const { hash } = useParams<{ hash?: string }>();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [hashInput, setHashInput] = useState(hash || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (hash) {
      setHashInput(hash);
      handleHashVerify(hash);
    }
  }, [hash]);

  async function handleFileVerify(file: File) {
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const data = await verifyPdfFile(file);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleHashVerify(targetHash: string) {
    const clean = targetHash.trim().toLowerCase();
    if (!clean) return;
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const data = await verifyByHash(clean);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hash lookup failed.');
    } finally {
      setLoading(false);
    }
  }

  function onDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileVerify(file);
  }

  function copyHash(val: string) {
    navigator.clipboard.writeText(val);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="space-y-2 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
          <ShieldCheck className="h-3.5 w-3.5" />
          Zero-PII Hedera Consensus Service Verification
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Verify Credential Authenticity
        </h1>
        <p className="text-sm text-zinc-400">
          Drop any PDF certificate or paste a SHA-256 fingerprint to cross-check it directly against the Hedera Testnet Mirror Node.
        </p>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={onDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition ${
          dragActive
            ? 'border-emerald-400 bg-emerald-500/10'
            : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700 hover:bg-zinc-900'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFileVerify(file);
            e.target.value = '';
          }}
        />
        <FileUp className="mx-auto mb-3 h-9 w-9 text-zinc-400" />
        <p className="text-sm font-medium text-zinc-200">
          {loading ? 'Querying Hedera Mirror Node...' : 'Drop a PDF certificate here, or click to browse'}
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          Files are hashed in-memory with SHA-256 and never stored on-chain.
        </p>
      </div>

      {/* Manual hash search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleHashVerify(hashInput);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={hashInput}
            onChange={(e) => setHashInput(e.target.value)}
            placeholder="Or paste a 64-character SHA-256 hash..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 pr-4 pl-10 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !hashInput.trim()}
          className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Verify
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Verdict Card */}
      {result && (
        <div
          className={`rounded-2xl border p-6 ${
            result.verdict === 'AUTHENTIC'
              ? 'border-emerald-500/30 bg-emerald-950/20'
              : result.verdict === 'REVOKED'
              ? 'border-amber-500/30 bg-amber-950/20'
              : 'border-rose-500/30 bg-rose-950/20'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              {result.verdict === 'AUTHENTIC' ? (
                <CheckCircle2 className="h-8 w-8 text-emerald-400" />
              ) : result.verdict === 'REVOKED' ? (
                <ShieldAlert className="h-8 w-8 text-amber-400" />
              ) : (
                <XCircle className="h-8 w-8 text-rose-400" />
              )}
              <div>
                <span
                  className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold tracking-wide ${
                    result.verdict === 'AUTHENTIC'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : result.verdict === 'REVOKED'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {result.verdict.replace(/_/g, ' ')}
                </span>
                <h2 className="mt-1 text-lg font-semibold text-white">
                  {result.title || 'Unrecognized or Modified Document'}
                </h2>
              </div>
            </div>
          </div>

          {result.message && (
            <p className="mt-3 text-sm text-zinc-300">{result.message}</p>
          )}

          <dl className="mt-5 grid gap-3 border-t border-zinc-800/80 pt-5 text-sm sm:grid-cols-2">
            <div className="sm:col-span-2">
              <dt className="text-xs text-zinc-500">SHA-256 Document Fingerprint</dt>
              <dd className="mt-1 flex items-center gap-2 font-mono text-xs break-all text-zinc-200">
                <span>{result.docHash}</span>
                <button
                  type="button"
                  onClick={() => copyHash(result.docHash)}
                  className="shrink-0 rounded-md border border-zinc-700 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
                >
                  {copied ? 'Copied' : <Copy className="h-3 w-3" />}
                </button>
              </dd>
            </div>

            {result.issuerOrg && (
              <div>
                <dt className="text-xs text-zinc-500">Issued By</dt>
                <dd className="mt-0.5 font-medium text-zinc-100">{result.issuerOrg}</dd>
              </div>
            )}

            {result.topicId && (
              <div>
                <dt className="text-xs text-zinc-500">Hedera HCS Topic & Sequence</dt>
                <dd className="mt-0.5 font-mono text-xs text-zinc-200">
                  {result.topicId} #{result.sequenceNumber}
                </dd>
              </div>
            )}

            {result.consensusTimestamp && (
              <div>
                <dt className="text-xs text-zinc-500">Consensus Timestamp</dt>
                <dd className="mt-0.5 font-mono text-xs text-zinc-200">{result.consensusTimestamp}</dd>
              </div>
            )}

            {result.txId && (
              <div>
                <dt className="text-xs text-zinc-500">Transaction ID</dt>
                <dd className="mt-0.5 font-mono text-xs break-all text-zinc-200">{result.txId}</dd>
              </div>
            )}
          </dl>

          {(result.hashscanUrl || result.mirrorNodeUrl) && (
            <div className="mt-5 flex flex-wrap gap-3 border-t border-zinc-800/80 pt-4">
              {result.hashscanUrl && (
                <a
                  href={result.hashscanUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  View Topic on HashScan
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              {result.mirrorNodeUrl && (
                <a
                  href={result.mirrorNodeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  Inspect Raw Mirror Node JSON
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}