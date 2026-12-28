import { useState, type FormEvent } from 'react';
import { ArrowRight, KeyRound, Loader2 } from 'lucide-react';

interface LicenseGateProps {
  onVerified: (key: string) => void;
}

export function LicenseGate({ onVerified }: LicenseGateProps) {
  const [licenseInput, setLicenseInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setVerifying(true);
    try {
      const res = await fetch('/api/verify-license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: licenseInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Kode lisensi tidak valid.');
      }
      const cleanKey = licenseInput.trim();
      localStorage.setItem('situslens_license', cleanKey);
      onVerified(cleanKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memverifikasi lisensi.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
          <KeyRound className="h-5 w-5" />
        </div>
        <h1 className="font-display text-xl font-bold text-slate-900">Akses Lisensi SitusLens</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Masukkan kode lisensi pembelian Anda untuk membuka fitur ekstraksi kode dan pratinjau screenshot asli.
        </p>

        <form onSubmit={handleVerify} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
              Kode Lisensi Pembeli
            </label>
            <input
              type="text"
              required
              value={licenseInput}
              onChange={(e) => setLicenseInput(e.target.value)}
              placeholder="Contoh: SL-VIP2026"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-sm text-slate-900 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={verifying || !licenseInput.trim()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {verifying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Memverifikasi...
              </>
            ) : (
              <>
                Aktifkan &amp; Masuk
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
