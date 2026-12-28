import { useEffect, useState } from 'react';
import { Download, Monitor, Smartphone, Image as ImageIcon, FileCode2 } from 'lucide-react';
import type { PageAnalysis } from '../types';
import { renderBlueprintScreenshot } from '../utils/screenshotCanvas';
import { downloadDataUrl, downloadTextFile, formatBytes, slugifyHostname } from '../utils/downloads';

interface ScreenshotPreviewProps {
  analysis: PageAnalysis & {
    desktopScreenshot?: string;
    mobileScreenshot?: string;
  };
  onOpenDeploy: () => void;
}

export function ScreenshotPreview({ analysis, onOpenDeploy }: ScreenshotPreviewProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [mode, setMode] = useState<'visual' | 'sandbox'>('visual');
  const [pngUrl, setPngUrl] = useState<string>('');

  const realScreenshot =
    viewport === 'desktop' ? analysis.desktopScreenshot : analysis.mobileScreenshot;

  useEffect(() => {
    // Prioritaskan foto screenshot asli dari Puppeteer jika tersedia
    if (realScreenshot) {
      setPngUrl(realScreenshot);
    } else {
      // Fallback ke diagram wireframe jika pengguna hanya menempel kode HTML manual
      const rendered = renderBlueprintScreenshot(analysis, viewport);
      setPngUrl(rendered);
    }
  }, [analysis, viewport, realScreenshot]);

  const slug = slugifyHostname(analysis.url);

  const handleDownloadPng = () => {
    if (!pngUrl) return;
    downloadDataUrl(pngUrl, `screenshot-${slug}-${viewport}.png`);
  };

  const handleDownloadHtml = () => {
    downloadTextFile(analysis.htmlSnippet, `source-${slug}.html`, 'text/html;charset=utf-8');
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Pratinjau Screenshot
          </h2>
          <p className="mt-1 truncate text-sm text-slate-600">
            {analysis.title} · {analysis.url} · HTTP {analysis.statusCode} · {formatBytes(analysis.bytes)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Viewport Switcher */}
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewport === 'desktop'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewport === 'mobile'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Mobile
            </button>
          </div>

          {/* Render Mode Switcher */}
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode('visual')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'visual'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {realScreenshot ? 'Screenshot Asli' : 'Blueprint PNG'}
            </button>
            <button
              type="button"
              onClick={() => setMode('sandbox')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'sandbox'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              HTML Statis
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh HTML
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={!pngUrl}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh PNG
          </button>
        </div>
      </div>

      {/* Preview Stage */}
      <div className="blueprint-grid-bg flex justify-center rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-6">
        <div
          className={`overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm transition-all ${
            viewport === 'mobile' ? 'w-full max-w-[420px]' : 'w-full'
          }`}
        >
          {mode === 'visual' ? (
            pngUrl ? (
              <img
                src={pngUrl}
                alt={`Pratinjau screenshot ${analysis.title} mode ${viewport}`}
                className="block h-auto w-full"
              />
            ) : (
              <div className="flex h-80 items-center justify-center text-sm text-slate-500">
                Menyiapkan pratinjau screenshot...
              </div>
            )
          ) : (
            <div className="flex flex-col">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-2 text-xs text-slate-200">
                <span className="truncate font-mono">{analysis.url}</span>
                <span className="ml-4 shrink-0 text-slate-400">Skrip dinonaktifkan</span>
              </div>
              <iframe
                title={`Pratinjau HTML statis ${analysis.title}`}
                sandbox=""
                srcDoc={analysis.sanitizedPreviewHtml}
                className="h-[620px] w-full bg-white"
              />
            </div>
          )}
        </div>
      </div>

      {/* Status Footer */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
        <p>
          {realScreenshot
            ? 'Pratinjau di atas dirender langsung menggunakan browser Chromium (Puppeteer) sesuai tampilan asli situs target.'
            : 'Mode input HTML manual: menampilkan kerangka visual struktur DOM.'}
        </p>
        <button
          type="button"
          onClick={onOpenDeploy}
          className="text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Lihat Paket Proyek
        </button>
      </div>
    </div>
  );
}
