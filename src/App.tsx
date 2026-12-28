import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Download, FileCode2, Globe, KeyRound, Loader2, LogOut } from 'lucide-react';
import type { AiBlueprint, DeployFile, PageAnalysis } from './types';
import { ScreenshotPreview } from './components/ScreenshotPreview';
import { AnalysisView } from './components/AnalysisView';
import { BlueprintView } from './components/BlueprintView';
import { DeployProjectView } from './components/DeployProjectView';
import { formatBytes } from './utils/downloads';

type ActiveTab = 'preview' | 'analysis' | 'blueprint' | 'deploy';
type InputMode = 'url' | 'html';

const SAMPLE_HTML = `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Nusantara Cloud — Infrastruktur Web Terkelola</title>
  <meta name="description" content="Platform hosting container dan observability untuk tim rekayasa modern di Asia Tenggara." />
</head>
<body>
  <header><a href="/">Nusantara Cloud</a></header>
  <main><section><h1>Deploy Container Lebih Cepat</h1></section></main>
</body>
</html>`;

export default function App() {
  const [licenseRequired, setLicenseRequired] = useState<boolean | null>(null);
  const [licenseKey, setLicenseKey] = useState<string>(() => localStorage.getItem('situslens_license') || '');
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseVerified, setLicenseVerified] = useState(false);
  const [verifyingLicense, setVerifyingLicense] = useState(false);
  const [licenseError, setLicenseError] = useState('');

  const [activeTab, setActiveTab] = useState<ActiveTab>('preview');
  const [inputMode, setInputMode] = useState<InputMode>('url');
  const [urlInput, setUrlInput] = useState('https://praditadirgantara.sch.id');
  const [rawHtmlInput, setRawHtmlInput] = useState(SAMPLE_HTML);

  const [analysis, setAnalysis] = useState<PageAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState('');

  const [blueprint, setBlueprint] = useState<AiBlueprint | null>(null);
  const [generatingBlueprint, setGeneratingBlueprint] = useState(false);
  const [blueprintError, setBlueprintError] = useState('');

  const [deployFiles, setDeployFiles] = useState<DeployFile[]>([]);
  const [loadingDeployFiles, setLoadingDeployFiles] = useState(false);
  const [deployError, setDeployError] = useState('');

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then(async (health) => {
        const required = Boolean(health.licenseRequired);
        setLicenseRequired(required);
        if (!required) {
          setLicenseVerified(true);
          return;
        }
        const saved = localStorage.getItem('situslens_license');
        if (saved) {
          const check = await fetch('/api/verify-license', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ licenseKey: saved }),
          });
          if (check.ok) {
            setLicenseKey(saved);
            setLicenseVerified(true);
          } else {
            localStorage.removeItem('situslens_license');
            setLicenseKey('');
          }
        }
      })
      .catch(() => {
        setLicenseRequired(false);
        setLicenseVerified(true);
      });
  }, []);

  useEffect(() => {
    if (!licenseVerified) return;
    let active = true;
    setLoadingDeployFiles(true);
    fetch('/api/deploy-files', {
      headers: licenseKey ? { 'x-license-key': licenseKey } : {},
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || 'Gagal memuat berkas proyek.');
        if (active) setDeployFiles(json.files || []);
      })
      .catch((err) => {
        if (active) setDeployError(err instanceof Error ? err.message : 'Gagal memuat berkas proyek.');
      })
      .finally(() => {
        if (active) setLoadingDeployFiles(false);
      });
    return () => {
      active = false;
    };
  }, [licenseVerified, licenseKey]);

  const handleVerifyLicense = async (e: FormEvent) => {
    e.preventDefault();
    setLicenseError('');
    setVerifyingLicense(true);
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
      setLicenseKey(cleanKey);
      setLicenseVerified(true);
    } catch (err) {
      setLicenseError(err instanceof Error ? err.message : 'Gagal memverifikasi lisensi.');
    } finally {
      setVerifyingLicense(false);
    }
  };

  const handleLogoutLicense = () => {
    localStorage.removeItem('situslens_license');
    setLicenseKey('');
    setLicenseInput('');
    setLicenseVerified(false);
  };

  const runAnalysis = async (payload: { url?: string; rawHtml?: string }) => {
    setAnalyzeError('');
    setAnalyzing(true);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(licenseKey ? { 'x-license-key': licenseKey } : {}),
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        if (res.status === 401) setLicenseVerified(false);
        throw new Error(json.error || 'Gagal menganalisis halaman web.');
      }
      setAnalysis(json.analysis as PageAnalysis);
      setBlueprint(null);
      setBlueprintError('');
      setActiveTab('preview');
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Terjadi kesalahan saat analisis.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (inputMode === 'url') {
      runAnalysis({ url: urlInput.trim() });
    } else {
      runAnalysis({ rawHtml: rawHtmlInput, url: 'https://contoh-lokal.id' });
    }
  };

  const handleUseSampleHtml = () => {
    setInputMode('html');
    setRawHtmlInput(SAMPLE_HTML);
    runAnalysis({ rawHtml: SAMPLE_HTML, url: 'https://nusantaracloud.example' });
  };

  const handleGenerateBlueprint = async (goal: string) => {
    if (!analysis) return;
    setBlueprintError('');
    setGeneratingBlueprint(true);
    try {
      const res = await fetch('/api/blueprint', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(licenseKey ? { 'x-license-key': licenseKey } : {}),
        },
        body: JSON.stringify({ analysis, goal }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        if (res.status === 401) setLicenseVerified(false);
        throw new Error(json.error || 'Gagal menghasilkan Blueprint AI.');
      }
      setBlueprint(json.blueprint as AiBlueprint);
    } catch (err) {
      setBlueprintError(err instanceof Error ? err.message : 'Terjadi kesalahan saat memanggil AI.');
    } finally {
      setGeneratingBlueprint(false);
    }
  };

  if (licenseRequired === null) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#1D4ED8]" />
      </div>
    );
  }

  if (licenseRequired && !licenseVerified) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900">Akses Lisensi SitusLens</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Masukkan kode lisensi pembelian Anda untuk membuka seluruh fitur ekstraksi kode, pratinjau screenshot asli, dan generator Blueprint AI.
          </p>

          <form onSubmit={handleVerifyLicense} className="mt-6 space-y-4">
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

            {licenseError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {licenseError}
              </div>
            )}

            <button
              type="submit"
              disabled={verifyingLicense || !licenseInput.trim()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {verifyingLicense ? (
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




);
}
const navItems: Array<{ id: ActiveTab; label: string }> = [
{ id: 'preview', label: 'Pratinjau' },
{ id: 'analysis', label: 'Analisis' },
{ id: 'blueprint', label: 'Blueprint AI' },
{ id: 'deploy', label: 'Proyek Deploy' },
];
return (
<button
type="button"
onClick={() => setActiveTab('preview')}
className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
>
SitusLens
{navItems.map((item) => {
const active = activeTab === item.id;
return (
<button
key={item.id}
type="button"
onClick={() => setActiveTab(item.id)}
className={relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${ active ? 'text-[#1D4ED8]' : 'text-slate-600 hover:text-slate-900' }}
>
{item.label}
{active && }

);
})}
{licenseRequired && (


Keluar Lisensi

)}


Unduh ZIP



Web Source Code Analyzer & AI Blueprint Generator
Masukkan link website target untuk melihat tangkapan layar asli, menganalisis seluruh struktur kode dan sistemnya, serta menghasilkan Blueprint AI siap pakai.
<button
type="button"
onClick={() => setInputMode('url')}
className={inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${ inputMode === 'url' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900' }}
>

Analisis URL

<button
type="button"
onClick={() => setInputMode('html')}
className={inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${ inputMode === 'html' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900' }}
>

Tempel HTML

Coba Contoh Halaman

{inputMode === 'url' ? (

<input
type="url"
required
value={urlInput}
onChange={(e) => setUrlInput(e.target.value)}
placeholder="praditadirgantara.sch.id"
className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
/>

{analyzing ? (
<>

Merender & Menganalisis...
</>
) : (
<>
Analisis Situs

</>
)}


) : (

<textarea
rows={5}
value={rawHtmlInput}
onChange={(e) => setRawHtmlInput(e.target.value)}
placeholder="Tempel kode HTML lengkap di sini..."
className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-5 text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
/>

<button
type="submit"
disabled={analyzing || !rawHtmlInput.trim()}
className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
>
{analyzing ? (
<>

Memproses HTML...
</>
) : (
<>
Analisis HTML

</>
)}



)}
{analyzeError && (

{analyzeError}

)}
{navItems.map((item) => (
<button
key={item.id}
type="button"
onClick={() => setActiveTab(item.id)}
className={flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${ activeTab === item.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600' }}
>
{item.label}

))}
{activeTab === 'deploy' && (

)}
{activeTab === 'preview' &&
(analysis ? (
<ScreenshotPreview analysis={analysis} onOpenDeploy={() => setActiveTab('deploy')} />
) : (
<EmptyWorkspaceState
title="Belum ada halaman yang dianalisis"
description="Masukkan URL website target di atas lalu klik Analisis Situs untuk melihat pratinjau screenshot asli dan mengunduh hasilnya."
onSample={handleUseSampleHtml}
onDeploy={() => setActiveTab('deploy')}
deployFiles={deployFiles}
/>
))}
{activeTab === 'analysis' &&
(analysis ? (

) : (
<EmptyWorkspaceState
title="Data analisis DOM belum tersedia"
description="Jalankan analisis URL terlebih dahulu untuk melihat rincian struktur kode, aset, palet warna, dan source code HTML."
onSample={handleUseSampleHtml}
onDeploy={() => setActiveTab('deploy')}
deployFiles={deployFiles}
/>
))}
{activeTab === 'blueprint' &&
(analysis ? (

) : (
<EmptyWorkspaceState
title="Blueprint AI menunggu hasil analisis"
description="Analisis situs target terlebih dahulu agar AI dapat menyusun arsitektur sistem dan prompt siap pakai."
onSample={handleUseSampleHtml}
onDeploy={() => setActiveTab('deploy')}
deployFiles={deployFiles}
/>
))}
SitusLens · Web Source Code Analyzer & AI Blueprint Generator
Powered by Puppeteer & Gemini AI



);
}
interface EmptyWorkspaceStateProps {
title: string;
description: string;
onSample: () => void;
onDeploy: () => void;
deployFiles: DeployFile[];
}
function EmptyWorkspaceState({
title,
description,
onSample,
onDeploy,
deployFiles,
}: EmptyWorkspaceStateProps) {
return (


{title}
{description}
Jalankan Contoh Analisis



Lihat Proyek 4 File


{deployFiles.length > 0 && (

{deployFiles.map((file) => (

{file.path}

{formatBytes(file.sizeBytes)}


))}

)}

);
}
