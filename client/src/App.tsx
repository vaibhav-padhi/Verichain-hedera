import { useEffect, useState } from 'react';
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck } from 'lucide-react';
import { checkHealth, clearAuth, getStoredIssuer, type Issuer } from './lib/api';
import VerifyPage from './pages/VerifyPage';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [issuer, setIssuer] = useState<Issuer | null>(() => getStoredIssuer());
  const [hederaReady, setHederaReady] = useState<boolean | null>(null);

  useEffect(() => {
    checkHealth()
      .then((res) => setHederaReady(res.hederaConfigured))
      .catch(() => setHederaReady(false));
  }, []);

  function handleLogout() {
    clearAuth();
    setIssuer(null);
    navigate('/');
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-white">VeriChain</span>
            <span
              className={`hidden rounded-full px-2 py-0.5 text-[10px] font-medium sm:inline-block ${
                hederaReady
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              {hederaReady ? 'Hedera Testnet Live' : 'Checking Network'}
            </span>
          </Link>

          <nav className="flex items-center gap-2 text-xs font-medium">
            <Link
              to="/"
              className={`rounded-lg px-3 py-1.5 transition ${
                location.pathname === '/' || location.pathname.startsWith('/verify')
                  ? 'bg-zinc-800 text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Verify
            </Link>
            {issuer ? (
              <>
                <Link
                  to="/dashboard"
                  className={`rounded-lg px-3 py-1.5 transition ${
                    location.pathname === '/dashboard'
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Dashboard
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-zinc-950 transition hover:bg-emerald-400"
              >
                Issuer Portal
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <Routes>
          <Route path="/" element={<VerifyPage />} />
          <Route path="/verify/:hash" element={<VerifyPage />} />
          <Route path="/login" element={<LoginPage onAuth={setIssuer} />} />
          <Route path="/dashboard" element={<DashboardPage issuer={issuer} />} />
        </Routes>
      </main>
    </div>
  );
}