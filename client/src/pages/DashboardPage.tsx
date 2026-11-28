import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Ban,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  QrCode,
  X,
} from 'lucide-react';
import {
  issueBatchCsv,
  issuePdfCredential,
  listCredentials,
  revokeCredential,
  type CredentialRecord,
  type Issuer,
} from '../lib/api';

interface DashboardPageProps {
  issuer: Issuer | null;
}

export default function DashboardPage({ issuer }: DashboardPageProps) {
  const [tab, setTab] = useState<'single' | 'batch'>('single');
  const [credentials, setCredentials] = useState<CredentialRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [recipientLabel, setRecipientLabel] = useState('');

  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeQr, setActiveQr] = useState<{ title: string; verifyUrl: string; hash: string } | null>(
    null
  );
  const [copiedUrl, setCopiedUrl] = useState(false);

  async function refreshList() {
    try {
      const data = await listCredentials();
      setCredentials(data.credentials);
    } catch {
      // ignore if token expired
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    if (issuer) refreshList();
  }, [issuer]);

  if (!issuer) {
    return <Navigate to="/login" replace />;
  }

  async function handleIssuePdf(e: React.FormEvent) {
    e.preventDefault();
    if (!pdfFile) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await issuePdfCredential(pdfFile, title, recipientLabel);
      setFeedback({
        type: 'ok',
        text: `Anchored on Hedera HCS (Topic ${res.credential.topicId}, Seq #${res.credential.sequenceNumber}).`,
      });
      setActiveQr({
        title: res.credential.title,
        verifyUrl: res.credential.verifyUrl,
        hash: res.credential.docHash,
      });
      setPdfFile(null);
      setTitle('');
      setRecipientLabel('');
      await refreshList();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to issue credential.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBatchCsv(e: React.FormEvent) {
    e.preventDefault();
    if (!csvFile) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await issueBatchCsv(csvFile);
      setFeedback({
        type: 'ok',
        text: `Batch ${res.batchId} complete: anchored ${res.anchored} of ${res.total} records to Hedera HCS.`,
      });
      setCsvFile(null);
      await refreshList();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Batch upload failed.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  function downloadSampleCsv() {
    const csv = [
      'name,event,title,issued_date',
      'Aarav Sharma,CMR Hackfest 4.0,Finalist Certificate,2027-01-15',
      'Priya Nair,CMR Hackfest 4.0,Winner Certificate,2027-01-15',
      'Rohan Das,GIET CSE Symposium,Best Paper Award,2027-01-20',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'verichain-sample-batch.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleRevoke(id: number) {
    try {
      await revokeCredential(id);
      await refreshList();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to revoke credential.',
      });
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">
            Issuer Dashboard
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-white">{issuer.orgName}</h1>
          <p className="text-xs text-zinc-400">{issuer.email}</p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-4 py-2 text-right">
          <div className="text-xs text-zinc-500">Total Anchored</div>
          <div className="text-lg font-semibold text-white">{credentials.length}</div>
        </div>
      </div>

      {/* Issuance Panel */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <div className="mb-5 flex gap-2 border-b border-zinc-800 pb-4">
          <button
            type="button"
            onClick={() => setTab('single')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
              tab === 'single'
                ? 'bg-emerald-500 text-zinc-950'
                : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Single PDF Credential
          </button>
          <button
            type="button"
            onClick={() => setTab('batch')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
              tab === 'batch'
                ? 'bg-emerald-500 text-zinc-950'
                : 'bg-zinc-950 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Batch CSV Issuance
          </button>
        </div>

        {tab === 'single' ? (
          <form onSubmit={handleIssuePdf} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Credential Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. B.Tech Hackathon Winner 2027"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Recipient Label (Off-Chain Only)
              </label>
              <input
                type="text"
                value={recipientLabel}
                onChange={(e) => setRecipientLabel(e.target.value)}
                placeholder="e.g. Student ID or Name (never sent to Hedera)"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">PDF Document</label>
              <input
                type="file"
                required
                accept=".pdf,application/pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-zinc-200 hover:file:bg-zinc-700"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={submitting || !pdfFile}
                className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {submitting ? 'Anchoring SHA-256 to Hedera HCS...' : 'Hash & Anchor on Hedera'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleBatchCsv} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-zinc-400">
                Upload a CSV (up to 100 rows). Each row is canonicalized, SHA-256 hashed, and anchored to HCS with zero PII on-chain.
              </p>
              <button
                type="button"
                onClick={downloadSampleCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                <Download className="h-3.5 w-3.5" />
                Download Sample CSV
              </button>
            </div>

            <input
              type="file"
              required
              accept=".csv,text/csv"
              onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-zinc-200 hover:file:bg-zinc-700"
            />

            <button
              type="submit"
              disabled={submitting || !csvFile}
              className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {submitting ? 'Anchoring Batch to Hedera...' : 'Anchor CSV Batch'}
            </button>
          </form>
        )}

        {feedback && (
          <div
            className={`mt-4 rounded-xl border p-3.5 text-xs ${
              feedback.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Registry Table */}
      <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50">
        <div className="border-b border-zinc-800 px-6 py-4">
          <h2 className="text-sm font-semibold text-white">Issued Credentials Registry</h2>
        </div>

        {loadingList ? (
          <div className="p-6 text-xs text-zinc-500">Loading credentials...</div>
        ) : credentials.length === 0 ? (
          <div className="p-6 text-xs text-zinc-500">
            No credentials anchored yet. Upload a PDF or sample CSV above to mint your first on-chain proof.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800 bg-zinc-950/60 text-zinc-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Title / Recipient</th>
                  <th className="px-5 py-3 font-medium">SHA-256 Hash</th>
                  <th className="px-5 py-3 font-medium">HCS Topic / Seq</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {credentials.map((cred) => (
                  <tr key={cred.id} className="hover:bg-zinc-900/80">
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-zinc-100">{cred.title}</div>
                      {cred.recipient_label && (
                        <div className="text-[11px] text-zinc-500">{cred.recipient_label}</div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[11px] text-zinc-400">
                      {cred.doc_hash.slice(0, 12)}...{cred.doc_hash.slice(-8)}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[11px] text-zinc-300">
                      {cred.topic_id} #{cred.sequence_number}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          cred.status === 'ACTIVE'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-amber-500/15 text-amber-400'
                        }`}
                      >
                        {cred.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveQr({
                              title: cred.title,
                              verifyUrl: cred.verifyUrl,
                              hash: cred.doc_hash,
                            })
                          }
                          className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-800"
                        >
                          <QrCode className="inline h-3.5 w-3.5" /> QR
                        </button>
                        <a
                          href={cred.hashscanUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-800"
                        >
                          HashScan <ExternalLink className="inline h-3 w-3" />
                        </a>
                        {cred.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleRevoke(cred.id)}
                            className="rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-[11px] text-rose-300 hover:bg-rose-500/10"
                          >
                            <Ban className="inline h-3 w-3" /> Revoke
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* QR Code Modal */}
      {activeQr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Verification QR Code</h3>
              <button
                type="button"
                onClick={() => setActiveQr(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-4 text-xs text-zinc-400">{activeQr.title}</p>
            <div className="mx-auto inline-block rounded-2xl bg-white p-4">
              <QRCodeSVG value={activeQr.verifyUrl} size={180} />
            </div>
            <p className="mt-4 break-all font-mono text-[11px] text-zinc-400">
              {activeQr.verifyUrl}
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(activeQr.verifyUrl);
                  setCopiedUrl(true);
                  setTimeout(() => setCopiedUrl(false), 1800);
                }}
                className="flex-1 rounded-xl border border-zinc-700 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <Copy className="mr-1 inline h-3.5 w-3.5" />
                {copiedUrl ? 'Copied!' : 'Copy Link'}
              </button>
              <Link
                to={`/verify/${activeQr.hash}`}
                onClick={() => setActiveQr(null)}
                className="flex-1 rounded-xl bg-emerald-500 py-2 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
              >
                Open Verifier
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}