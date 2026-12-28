import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Download, FileCode2, Globe, Loader2, LogOut } from 'lucide-react';
import type { AiBlueprint, DeployFile, PageAnalysis } from './types';
import { ScreenshotPreview } from './components/ScreenshotPreview';
import { AnalysisView } from './components/AnalysisView';
import { BlueprintView } from './components/BlueprintView';
import { DeployProjectView } from './components/DeployProjectView';
import { LicenseGate } from './components/LicenseGate';

type ActiveTab = 'preview' | 'analysis' | 'blueprint' | 'deploy';
type InputMode = 'url' | 'html';

export default function App() {
  const [licenseRequired, setLicenseRequired] = useState<boolean | null>(null);
  const [licenseKey, setLicenseKey] = useState<string>(() => localStorage.getItem('situslens_license') || '');
  const [licenseVerified, setLicenseVerified] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('preview');
  const [inputMode, setInputMode] = useState<InputMode>('url');
  const [urlInput, setUrlInput] = useState('https://praditadirgantara.sch.id');
  const [rawHtmlInput, setRawHtmlInput] = useState('');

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
    fetch('/api/health').then((r) => r.json()).then(async (h) => {
      const req = Boolean(h.licenseRequired);
      setLicenseRequired(req);
      if (!req) return setLicenseVerified(true);
      const saved = localStorage.getItem('situslens_license');
      if (saved) {
        const res = await fetch('/api/verify-license', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ licenseKey: saved }),
        });
        if (res.ok) { setLicenseKey(saved); setLicenseVerified(true); }
        else localStorage.removeItem('situslens_license');
      }
    }).catch(() => { setLicenseRequired(false); setLicenseVerified(true); });
  }, []);

  useEffect(() => {
    if (!licenseVerified) return;
    setLoadingDeployFiles(true);
    fetch('/api/deploy-files', { headers: licenseKey ? { 'x-license-key': licenseKey } : {} })
      .then((r) => r.json())
      .then((j) => { if (j.ok) setDeployFiles(j.files || []); else setDeployError(j.error); })
      .catch((e) => setDeployError(e.message))
      .finally(() => setLoadingDeployFiles(false));
  }, [licenseVerified, licenseKey]);
  const runAnalysis = async (payload: { url?: string; rawHtml?: string }) => {
    setAnalyzeError('');
    setAnalyzing(true);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(licenseKey ? { 'x-license-key': licenseKey } : {}) },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        if (res.status === 401) setLicenseVerified(false);
        throw new Error(json.error || 'Gagal menganalisis.');
      }
      setAnalysis(json.analysis);
      setBlueprint(null);
      setActiveTab('preview');
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Error analisis.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGenerateBlueprint = async (goal: string) => {
    if (!analysis) return;
    setBlueprintError('');
    setGeneratingBlueprint(true);
    try {
      const res = await fetch('/api/blueprint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(licenseKey ? { 'x-license-key': licenseKey } : {}) },
        body: JSON.stringify({ analysis, goal }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Gagal membuat Blueprint.');
      setBlueprint(json.blueprint);
    } catch (err) {
      setBlueprintError(err instanceof Error ? err.message : 'Error AI.');
    } finally {
      setGeneratingBlueprint(false);
    }
  };

  if (licenseRequired === null) return <div className="p-10 text-center">Memuat...</div>;
  if (licenseRequired && !licenseVerified) {
    return <LicenseGate onVerified={(k) => { setLicenseKey(k); setLicenseVerified(true); }} />;
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (inputMode === 'url') runAnalysis({ url: urlInput.trim() });
    else runAnalysis({ rawHtml: rawHtmlInput, url: 'https://lokal.id' });
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900">
      <header className="border-b border-slate-200 bg-white px-6 py-4 flex items-center justify-between">
        <span className="font-bold text-lg">SitusLens</span>
        <div className="flex gap-4 text-sm font-medium">
          <button onClick={() => setActiveTab('preview')} className={activeTab === 'preview' ? 'text-blue-600' : ''}>Pratinjau</button>
          <button onClick={() => setActiveTab('analysis')} className={activeTab === 'analysis' ? 'text-blue-600' : ''}>Analisis</button>
          <button onClick={() => setActiveTab('blueprint')} className={activeTab === 'blueprint' ? 'text-blue-600' : ''}>Blueprint AI</button>
          <button onClick={() => setActiveTab('deploy')} className={activeTab === 'deploy' ? 'text-blue-600' : ''}>Proyek Deploy</button>
        </div>
        <div className="flex gap-2">
          {licenseRequired && (
            <button onClick={() => { localStorage.removeItem('situslens_license'); setLicenseVerified(false); }} className="border px-3 py-1.5 rounded-lg text-xs flex items-center gap-1">
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          )}
          <a href="/api/deploy-zip" className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> ZIP
          </a>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-6">
        <form onSubmit={onSubmit} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
          <div className="flex gap-2">
            <button type="button" onClick={() => setInputMode('url')} className={`px-3 py-1 rounded text-xs font-semibold ${inputMode === 'url' ? 'bg-slate-900 text-white' : 'bg-slate-100'}`}>URL</button>
            <button type="button" onClick={() => setInputMode('html')} className={`px-3 py-1 rounded text-xs font-semibold ${inputMode === 'html' ? 'bg-slate-900 text-white' : 'bg-slate-100'}`}>HTML</button>
          </div>
          {inputMode === 'url' ? (
            <div className="flex gap-2">
              <input type="url" required value={urlInput} onChange={(e) => setUrlInput(e.target.value)} className="flex-1 border rounded-lg px-3 py-2 text-sm font-mono" />
              <button type="submit" disabled={analyzing} className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-semibold flex items-center gap-2">
                {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                {analyzing ? 'Merender...' : 'Analisis'}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <textarea rows={4} value={rawHtmlInput} onChange={(e) => setRawHtmlInput(e.target.value)} className="w-full border rounded-lg p-3 text-xs font-mono" />
              <button type="submit" disabled={analyzing} className="bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-semibold">Analisis HTML</button>
            </div>
          )}
          {analyzeError && <p className="text-red-600 text-xs">{analyzeError}</p>}
        </form>

        {activeTab === 'preview' && (analysis ? <ScreenshotPreview analysis={analysis} onOpenDeploy={() => setActiveTab('deploy')} /> : <div className="bg-white p-10 rounded-xl border text-center text-sm text-slate-500">Masukkan URL lalu klik Analisis untuk melihat pratinjau screenshot asli.</div>)}
        {activeTab === 'analysis' && analysis && <AnalysisView analysis={analysis} />}
        {activeTab === 'blueprint' && analysis && <BlueprintView analysis={analysis} blueprint={blueprint} loading={generatingBlueprint} error={blueprintError} onGenerate={handleGenerateBlueprint} />}
        {activeTab === 'deploy' && <DeployProjectView files={deployFiles} loading={loadingDeployFiles} error={deployError} />}
      </main>
    </div>
  );
}
