import { useState } from 'react';
import { Copy, Check, Download, Loader2, ArrowRight } from 'lucide-react';
import type { AiBlueprint, PageAnalysis } from '../types';
import { copyToClipboard, downloadTextFile, slugifyHostname } from '../utils/downloads';

interface BlueprintViewProps {
  analysis: PageAnalysis;
  blueprint: AiBlueprint | null;
  loading: boolean;
  error: string;
  onGenerate: (goal: string) => void;
}

export function BlueprintView({
  analysis,
  blueprint,
  loading,
  error,
  onGenerate,
}: BlueprintViewProps) {
  const [goal, setGoal] = useState('');
  const [viewMode, setViewMode] = useState<'structured' | 'markdown'>('structured');
  const [copied, setCopied] = useState(false);

  const slug = slugifyHostname(analysis.url);

  const handleCopyMd = async () => {
    if (!blueprint?.blueprintMarkdown) return;
    const ok = await copyToClipboard(blueprint.blueprintMarkdown);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownloadMd = () => {
    if (!blueprint?.blueprintMarkdown) return;
    downloadTextFile(blueprint.blueprintMarkdown, `blueprint-${slug}.md`, 'text/markdown;charset=utf-8');
  };

  const handleDownloadJson = () => {
    if (!blueprint) return;
    downloadTextFile(JSON.stringify(blueprint, null, 2), `blueprint-${slug}.json`, 'application/json;charset=utf-8');
  };

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              AI Blueprint Generator
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Hasilkan spesifikasi arsitektur, struktur folder, peta komponen, dan roadmap implementasi dari hasil analisis <span className="font-medium text-slate-900">{analysis.title}</span>.
            </p>
            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="Fokus opsional, mis. bangun ulang dengan React + Express + PostgreSQL"
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onGenerate(goal)}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Menyusun Blueprint...
                  </>
                ) : (
                  <>
                    {blueprint ? 'Buat Ulang Blueprint' : 'Buat Blueprint AI'}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}
      </div>

      {/* Empty State */}
      {!blueprint && !loading && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <h3 className="text-base font-semibold text-slate-900">Belum ada blueprint untuk halaman ini</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Klik tombol Buat Blueprint AI di atas untuk menghasilkan cetak biru arsitektur teknis lengkap dalam Bahasa Indonesia yang siap disalin atau diunduh sebagai Markdown dan JSON.
          </p>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
            <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
          </div>
        </div>
      )}

      {/* Generated Blueprint */}
      {blueprint && !loading && (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
              <button
                type="button"
                onClick={() => setViewMode('structured')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'structured'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tampilan Terstruktur
              </button>
              <button
                type="button"
                onClick={() => setViewMode('markdown')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'markdown'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Dokumen Markdown
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyMd}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Disalin' : 'Salin Markdown'}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh JSON
              </button>
              <button
                type="button"
                onClick={handleDownloadMd}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh Blueprint .md
              </button>
            </div>
          </div>

          {viewMode === 'structured' ? (
            <div className="space-y-6">
                            {/* Master Prompt Siap Copy-Paste */}
              <section className="rounded-xl border-2 border-[#1D4ED8]/30 bg-blue-50/40 p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="inline-block rounded-md bg-[#1D4ED8] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
                      Siap Paste ke AI
                    </span>
                    <h3 className="mt-1.5 text-base font-bold text-slate-900">
                      Master Prompt Pembuatan Website (Google AI Studio / Claude / Antigravity)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Salin seluruh perintah di bawah ini dan tempelkan ke AI pembuat website untuk membangun ulang situs serupa secara otomatis.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyMd}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copied ? 'Prompt Berhasil Disalin!' : 'Copy Master Prompt'}
                  </button>
                </div>
                <pre className="code-scroll mt-4 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-[#0F172A] p-4 font-mono text-xs leading-6 text-slate-100">
                  <code>{blueprint.blueprintMarkdown}</code>
                </pre>
              </section>
              {/* Summary */}
              <section className="rounded-xl border border-slate-200 bg-white p-6">
                <h3 className="text-base font-bold text-slate-900">01. Ringkasan Arsitektur</h3>
                <p className="mt-2.5 text-sm leading-6 text-slate-700">{blueprint.summary}</p>
              </section>

              {/* System Layers + Folder Structure */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                  <h3 className="text-base font-bold text-slate-900">02. Lapisan Sistem yang Direkomendasikan</h3>
                  <dl className="mt-4 divide-y divide-slate-100 text-sm">
                    <div className="grid grid-cols-3 gap-4 py-2.5">
                      <dt className="font-medium text-slate-500">Frontend</dt>
                      <dd className="col-span-2 text-slate-800">{blueprint.architecture.frontend}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-4 py-2.5">
                      <dt className="font-medium text-slate-500">Backend</dt>
                      <dd className="col-span-2 text-slate-800">{blueprint.architecture.backend}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-4 py-2.5">
                      <dt className="font-medium text-slate-500">Styling &amp; UI</dt>
                      <dd className="col-span-2 text-slate-800">{blueprint.architecture.styling}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-4 py-2.5">
                      <dt className="font-medium text-slate-500">Lapisan Data</dt>
                      <dd className="col-span-2 text-slate-800">{blueprint.architecture.dataLayer}</dd>
                    </div>
                    <div className="grid grid-cols-3 gap-4 py-2.5">
                      <dt className="font-medium text-slate-500">Deployment</dt>
                      <dd className="col-span-2 text-slate-800">{blueprint.architecture.deployment}</dd>
                    </div>
                  </dl>
                </section>

                <section className="rounded-xl border border-slate-800 bg-[#0F172A] p-6 lg:col-span-5">
                  <h3 className="text-base font-bold text-white">03. Struktur Folder</h3>
                  <pre className="code-scroll mt-4 max-h-64 overflow-auto text-xs leading-6 text-slate-200">
                    <code>{blueprint.folderStructure.join('\n')}</code>
                  </pre>
                </section>
              </div>

              {/* Components Table */}
              <section className="rounded-xl border border-slate-200 bg-white p-6">
                <h3 className="text-base font-bold text-slate-900">04. Peta Komponen Utama</h3>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2 pr-4">Komponen</th>
                        <th className="py-2 pr-4">Lapisan</th>
                        <th className="py-2 pr-4">Fungsi</th>
                        <th className="py-2">Prioritas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {blueprint.components.map((comp, idx) => (
                        <tr key={`${comp.name}-${idx}`} className="hover:bg-slate-50/70">
                          <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                            {comp.name}
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-600 whitespace-nowrap">
                            {comp.layer}
                          </td>
                          <td className="py-3 pr-4 text-slate-700">{comp.purpose}</td>
                          <td className="py-3 text-xs font-medium text-slate-800 whitespace-nowrap">
                            {comp.priority}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Endpoints & Roadmap */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-6">
                  <h3 className="text-base font-bold text-slate-900">05. Endpoint API</h3>
                  <ul className="mt-4 divide-y divide-slate-100 text-xs font-mono text-slate-800">
                    {blueprint.apiEndpoints.map((ep, idx) => (
                      <li key={`${ep}-${idx}`} className="py-2.5">{ep}</li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-6">
                  <h3 className="text-base font-bold text-slate-900">06. Tahapan Implementasi</h3>
                  <ol className="mt-4 space-y-2.5 text-sm text-slate-700">
                    {blueprint.roadmap.map((step, idx) => (
                      <li key={`${idx}-${step.slice(0, 12)}`} className="flex gap-3">
                        <span className="font-mono text-xs font-semibold text-[#1D4ED8] pt-0.5 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              </div>

              {/* Audit & Recommendations */}
              <section className="rounded-xl border border-slate-200 bg-white p-6">
                <h3 className="text-base font-bold text-slate-900">07. Catatan Audit &amp; Rekomendasi</h3>
                <div className="mt-4 divide-y divide-slate-100">
                  {blueprint.recommendations.map((rec, idx) => (
                    <div key={`${rec.category}-${idx}`} className="grid grid-cols-1 gap-2 py-3.5 md:grid-cols-12 md:gap-6">
                      <div className="text-xs font-semibold text-slate-500 md:col-span-2">{rec.category}</div>
                      <div className="text-sm text-slate-800 md:col-span-5">{rec.finding}</div>
                      <div className="text-sm text-slate-600 md:col-span-5">{rec.action}</div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          ) : (
            <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#0F172A]">
              <div className="border-b border-slate-800 px-4 py-2.5 font-mono text-xs text-slate-400">
                blueprint-{slug}.md
              </div>
              <pre className="code-scroll max-h-[640px] overflow-auto whitespace-pre-wrap p-6 text-xs leading-6 text-slate-200">
                <code>{blueprint.blueprintMarkdown}</code>
              </pre>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
