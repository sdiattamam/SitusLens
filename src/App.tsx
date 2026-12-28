import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Download, FileCode2, Globe, Loader2 } from 'lucide-react';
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
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;700&display=swap" />
  <style>
    body { font-family: 'Plus Jakarta Sans', sans-serif; color: #0f172a; background: #f8fafc; margin: 0; }
    header { background: #ffffff; border-bottom: 1px solid #e2e8f0; padding: 16px 32px; display: flex; justify-content: space-between; }
    .hero { padding: 64px 32px; background: #f1f5f9; }
    .cta { background: #1d4ed8; color: #ffffff; padding: 12px 20px; border: none; border-radius: 8px; }
    footer { background: #0f172a; color: #f8fafc; padding: 32px; }
  </style>
</head>
<body>
  <header>
    <a href="/">Nusantara Cloud</a>
    <nav>
      <a href="/fitur">Fitur</a>
      <a href="/harga">Harga</a>
      <a href="/dokumentasi">Dokumentasi</a>
      <a href="/kontak">Kontak</a>
    </nav>
  </header>
  <main>
    <section>
      <h1>Deploy Container Lebih Cepat Tanpa Konfigurasi Rumit</h1>
      <p>Otomatisasi build Docker, penskalaan beban trafik, dan pemantauan log real-time dalam satu panel kerja yang ringan.</p>
      <button class="cta">Mulai Uji Coba</button>
    </section>
    <section>
      <h2>Fitur Utama Platform</h2>
      <p>Dirancang agar tim backend dan DevOps dapat fokus mengembangkan produk tanpa terbebani pemeliharaan server.</p>
      <article><h3>Auto Scaling Regional</h3><p>Menyesuaikan replika container berdasarkan trafik nyata.</p></article>
      <article><h3>Sertifikat TLS Otomatis</h3><p>Enkripsi penuh untuk seluruh domain kustom Anda.</p></article>
      <article><h3>Log &amp; Diagnostik Terpusat</h3><p>Telusuri jejak permintaan dari seluruh node produksi.</p></article>
    </section>
  </main>
  <footer>
    <p>Nusantara Cloud</p>
    <a href="/kebijakan-privasi">Privasi</a>
    <a href="/syarat-ketentuan">Ketentuan</a>
    <a href="/status">Status Layanan</a>
  </footer>
</body>
</html>`;

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('deploy');
  const [inputMode, setInputMode] = useState<InputMode>('url');
  const [urlInput, setUrlInput] = useState('https://example.com');
  const [rawHtmlInput, setRawHtmlInput] = useState(SAMPLE_HTML);

  const [analysis, setAnalysis] = useState<PageAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState('');

  const [blueprint, setBlueprint] = useState<AiBlueprint | null>(null);
  const [generatingBlueprint, setGeneratingBlueprint] = useState(false);
  const [blueprintError, setBlueprintError] = useState('');

  const [deployFiles, setDeployFiles] = useState<DeployFile[]>([]);
  const [loadingDeployFiles, setLoadingDeployFiles] = useState(true);
  const [deployError, setDeployError] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingDeployFiles(true);
    fetch('/api/deploy-files')
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || 'Gagal memuat berkas proyek deploy.');
        }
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
  }, []);

  const runAnalysis = async (payload: { url?: string; rawHtml?: string }) => {
    setAnalyzeError('');
    setAnalyzing(true);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysis, goal }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Gagal menghasilkan Blueprint AI.');
      }
      setBlueprint(json.blueprint as AiBlueprint);
    } catch (err) {
      setBlueprintError(err instanceof Error ? err.message : 'Terjadi kesalahan saat memanggil AI.');
    } finally {
      setGeneratingBlueprint(false);
    }
  };

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'preview', label: 'Pratinjau' },
    { id: 'analysis', label: 'Analisis' },
    { id: 'blueprint', label: 'Blueprint AI' },
    { id: 'deploy', label: 'Proyek Deploy' },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0F172A] flex flex-col">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('deploy')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            SitusLens
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Navigasi utama">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-[#1D4ED8]' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-[#1D4ED8]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <a
              href="/api/deploy-zip"
              download="situslens-puppeteer-project.zip"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh ZIP
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {/* Hero & Analyzer Input Workbench */}
        <section className="mb-8 border-b border-slate-200 pb-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <h1 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-bold leading-[1.15] tracking-tight text-slate-900">
                Web Source Code Analyzer &amp; AI Blueprint Generator
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-[15px]">
                Analisis struktur HTML dan metadata situs web, lihat pratinjau screenshot yang dapat diunduh, susun blueprint arsitektur dengan AI, serta ekspor proyek Node.js Express Puppeteer 4 file siap deploy.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 lg:col-span-5 lg:justify-end">
              <span>Node.js Express</span>
              <span aria-hidden="true">·</span>
              <span>Puppeteer 22.0.0</span>
              <span aria-hidden="true">·</span>
              <span>4 Berkas Docker</span>
            </div>
          </div>

          {/* Input Card */}
          <form
            onSubmit={handleSubmit}
            className="mt-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setInputMode('url')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    inputMode === 'url'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  Analisis URL
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('html')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    inputMode === 'html'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  Tempel HTML
                </button>
              </div>

              <button
                type="button"
                onClick={handleUseSampleHtml}
                className="text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Coba Contoh Halaman
              </button>
            </div>

            {inputMode === 'url' ? (
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="url"
                  required
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com"
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={analyzing}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Menganalisis...
                    </>
                  ) : (
                    <>
                      Analisis Situs
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <textarea
                  rows={5}
                  value={rawHtmlInput}
                  onChange={(e) => setRawHtmlInput(e.target.value)}
                  placeholder="Tempel kode HTML lengkap di sini..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-5 text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={analyzing || !rawHtmlInput.trim()}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Memproses HTML...
                      </>
                    ) : (
                      <>
                        Analisis HTML
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {analyzeError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
                {analyzeError}
              </div>
            )}
          </form>
        </section>

        {/* Mobile Tab Switcher */}
        <div className="mb-6 flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 md:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Active Workspace View */}
        {activeTab === 'deploy' && (
          <DeployProjectView
            files={deployFiles}
            loading={loadingDeployFiles}
            error={deployError}
          />
        )}

        {activeTab === 'preview' &&
          (analysis ? (
            <ScreenshotPreview
              analysis={analysis}
              onOpenDeploy={() => setActiveTab('deploy')}
            />
          ) : (
            <EmptyWorkspaceState
              title="Belum ada halaman yang dianalisis"
              description="Masukkan URL publik atau klik Coba Contoh Halaman pada formulir di atas untuk menampilkan pratinjau screenshot dan tombol unduh PNG/HTML."
              onSample={handleUseSampleHtml}
              onDeploy={() => setActiveTab('deploy')}
              deployFiles={deployFiles}
            />
          ))}

        {activeTab === 'analysis' &&
          (analysis ? (
            <AnalysisView analysis={analysis} />
          ) : (
            <EmptyWorkspaceState
              title="Data analisis DOM belum tersedia"
              description="Jalankan analisis URL atau tempel kode HTML untuk melihat rincian elemen, hierarki heading, aset, palet warna, dan kode sumber."
              onSample={handleUseSampleHtml}
              onDeploy={() => setActiveTab('deploy')}
              deployFiles={deployFiles}
            />
          ))}

        {activeTab === 'blueprint' &&
          (analysis ? (
            <BlueprintView
              analysis={analysis}
              blueprint={blueprint}
              loading={generatingBlueprint}
              error={blueprintError}
              onGenerate={handleGenerateBlueprint}
            />
          ) : (
            <EmptyWorkspaceState
              title="Blueprint AI menunggu hasil analisis"
              description="Analisis situs target terlebih dahulu agar AI dapat menyusun rekomendasi arsitektur, peta komponen, endpoint API, dan dokumen Markdown yang akurat."
              onSample={handleUseSampleHtml}
              onDeploy={() => setActiveTab('deploy')}
              deployFiles={deployFiles}
            />
          ))}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>SitusLens · Web Source Code Analyzer &amp; AI Blueprint Generator</span>
          <span className="font-mono">Base Image: ghcr.io/puppeteer/puppeteer:22.0.0</span>
        </div>
      </footer>
    </div>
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
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 sm:p-10">
      <div className="max-w-xl">
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onSample}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] transition-colors cursor-pointer"
          >
            Jalankan Contoh Analisis
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onDeploy}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Lihat Proyek 4 File
          </button>
        </div>
      </div>

      {deployFiles.length > 0 && (
        <div className="mt-8 grid grid-cols-1 gap-3 border-t border-slate-100 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          {deployFiles.map((file) => (
            <button
              key={file.path}
              type="button"
              onClick={onDeploy}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-left hover:bg-slate-100/70 transition-colors cursor-pointer"
            >
              <div className="font-mono text-xs font-semibold text-slate-900">{file.path}</div>
              <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                {formatBytes(file.sizeBytes)}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
