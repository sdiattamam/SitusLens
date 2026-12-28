import { useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import type { PageAnalysis } from '../types';
import { copyToClipboard, downloadTextFile, formatBytes, slugifyHostname } from '../utils/downloads';

interface AnalysisViewProps {
  analysis: PageAnalysis;
}

export function AnalysisView({ analysis }: AnalysisViewProps) {
  const [subTab, setSubTab] = useState<'overview' | 'assets' | 'source'>('overview');
  const [copiedHex, setCopiedHex] = useState<string>('');
  const [copiedHtml, setCopiedHtml] = useState(false);

  const slug = slugifyHostname(analysis.url);

  const handleCopyColor = async (hex: string) => {
    const ok = await copyToClipboard(hex);
    if (ok) {
      setCopiedHex(hex);
      setTimeout(() => setCopiedHex(''), 1500);
    }
  };

  const handleCopySource = async () => {
    const ok = await copyToClipboard(analysis.htmlSnippet);
    if (ok) {
      setCopiedHtml(true);
      setTimeout(() => setCopiedHtml(false), 1800);
    }
  };

  const handleDownloadJson = () => {
    const { sanitizedPreviewHtml: _omit, ...exportData } = analysis;
    downloadTextFile(
      JSON.stringify(exportData, null, 2),
      `analisis-${slug}.json`,
      'application/json;charset=utf-8',
    );
  };

  const handleDownloadHtml = () => {
    downloadTextFile(analysis.htmlSnippet, `source-${slug}.html`, 'text/html;charset=utf-8');
  };

  const metricRows = [
    { label: 'Total Elemen DOM', value: analysis.totalElements.toLocaleString('id-ID') },
    { label: 'Ukuran HTML', value: formatBytes(analysis.bytes) },
    { label: 'Stylesheet Eksternal', value: String(analysis.stylesheets.length) },
    { label: 'Skrip Eksternal / Inline', value: `${analysis.scripts.length} / ${analysis.inlineScripts}` },
    { label: 'Gambar (Tanpa Alt)', value: `${analysis.imagesCount} (${analysis.imagesMissingAlt})` },
    { label: 'Tautan (Internal / Luar)', value: `${analysis.links.internal} / ${analysis.links.external}` },
  ];

  const landmarkEntries = Object.entries(analysis.landmarks) as Array<[string, number]>;
  const maxTagCount = Math.max(1, ...analysis.topTags.map((t) => t.count));

  return (
    <div className="space-y-6">
      {/* Sub-navigation + Export */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
          {[
            { id: 'overview', label: 'Struktur & SEO' },
            { id: 'assets', label: 'Aset & Media' },
            { id: 'source', label: 'Kode Sumber' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as 'overview' | 'assets' | 'source')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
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
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh HTML
          </button>
        </div>
      </div>

      {/* Key Numeric Strip (single elevation, hairline grid, tabular-nums) */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-slate-200 pb-6 md:grid-cols-3 lg:grid-cols-6">
        {metricRows.map((row) => (
          <div key={row.label} className="min-w-0">
            <div className="text-xs text-slate-500">{row.label}</div>
            <div className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
              {row.value}
            </div>
          </div>
        ))}
      </div>

      {subTab === 'overview' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Metadata & Tech Stack */}
          <div className="space-y-6 lg:col-span-7">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-bold text-slate-900">Metadata &amp; Identitas Halaman</h3>
              <dl className="mt-4 divide-y divide-slate-100 text-sm">
                <div className="grid grid-cols-3 gap-4 py-2.5">
                  <dt className="text-slate-500">Judul Dokumen</dt>
                  <dd className="col-span-2 font-medium text-slate-900 break-words">{analysis.title}</dd>
                </div>
                <div className="grid grid-cols-3 gap-4 py-2.5">
                  <dt className="text-slate-500">Deskripsi Meta</dt>
                  <dd className="col-span-2 text-slate-700 break-words">
                    {analysis.description || 'Tidak ditemukan tag meta description.'}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-4 py-2.5">
                  <dt className="text-slate-500">Bahasa / Viewport</dt>
                  <dd className="col-span-2 font-mono text-xs text-slate-700">
                    {analysis.lang} · {analysis.viewportMeta || 'Viewport belum diatur'}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-4 py-2.5">
                  <dt className="text-slate-500">Canonical</dt>
                  <dd className="col-span-2 font-mono text-xs text-slate-700 break-all">
                    {analysis.canonical || '-'}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-4 py-2.5">
                  <dt className="text-slate-500">Teknologi Terdeteksi</dt>
                  <dd className="col-span-2 text-slate-800">
                    {analysis.techStack.length
                      ? analysis.techStack.join(' · ')
                      : 'HTML / CSS standar (tanpa jejak framework populer)'}
                  </dd>
                </div>
                <div className="grid grid-cols-3 gap-4 py-2.5">
                  <dt className="text-slate-500">Tipografi</dt>
                  <dd className="col-span-2 text-slate-800">
                    {analysis.fonts.length ? analysis.fonts.join(' · ') : 'Font sistem bawaan'}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-bold text-slate-900">Hierarki Heading</h3>
              {analysis.headings.length ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2 pr-4 w-20">Tag</th>
                        <th className="py-2">Teks Heading</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analysis.headings.slice(0, 14).map((heading, idx) => (
                        <tr key={`${heading.tag}-${idx}`} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-[#1D4ED8]">
                            {heading.tag}
                          </td>
                          <td className="py-2.5 text-slate-800">{heading.text}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">Tidak ada elemen H1–H3 yang ditemukan.</p>
              )}
            </section>
          </div>

          {/* Color Palette, Landmarks & Tag Frequency */}
          <div className="space-y-6 lg:col-span-5">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-bold text-slate-900">Palet Warna Terdeteksi</h3>
              {analysis.colors.length ? (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-2">
                  {analysis.colors.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => handleCopyColor(hex)}
                      className="flex items-center gap-3 rounded-lg border border-slate-200 p-2 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span
                        className="h-8 w-8 shrink-0 rounded-md border border-slate-200"
                        style={{ backgroundColor: hex }}
                      />
                      <span className="min-w-0">
                        <span className="block font-mono text-xs font-medium text-slate-900">
                          {copiedHex === hex ? 'Disalin' : hex.toUpperCase()}
                        </span>
                        <span className="block text-[11px] text-slate-500">Klik untuk salin</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  Tidak ada nilai warna heksadesimal eksplisit di dokumen HTML ini. Warna kemungkinan didefinisikan pada berkas CSS eksternal.
                </p>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-bold text-slate-900">Landmark Semantik</h3>
              <div className="mt-4 grid grid-cols-4 gap-3 text-sm">
                {landmarkEntries.map(([name, count]) => (
                  <div key={name} className="border-t border-slate-100 pt-2">
                    <div className="font-mono text-xs text-slate-500">&lt;{name}&gt;</div>
                    <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                      {count}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-bold text-slate-900">Distribusi Tag DOM Teratas</h3>
              <div className="mt-4 space-y-2.5">
                {analysis.topTags.slice(0, 8).map((item) => (
                  <div key={item.tag} className="flex items-center gap-3 text-xs">
                    <span className="w-16 shrink-0 font-mono text-slate-700">&lt;{item.tag}&gt;</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-sm bg-slate-100">
                      <div
                        className="h-full bg-[#1D4ED8]/80"
                        style={{ width: `${Math.max(4, Math.round((item.count / maxTagCount) * 100))}%` }}
                      />
                    </div>
                    <span className="w-10 shrink-0 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {subTab === 'assets' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-base font-bold text-slate-900">
              Stylesheet ({analysis.stylesheets.length})
            </h3>
            {analysis.stylesheets.length ? (
              <ul className="mt-4 divide-y divide-slate-100 text-xs font-mono text-slate-700">
                {analysis.stylesheets.map((href, idx) => (
                  <li key={`${href}-${idx}`} className="py-2 break-all">{href}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-slate-500">Tidak ada tautan stylesheet eksternal.</p>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-base font-bold text-slate-900">
              Skrip Eksternal ({analysis.scripts.length})
            </h3>
            {analysis.scripts.length ? (
              <ul className="mt-4 divide-y divide-slate-100 text-xs font-mono text-slate-700">
                {analysis.scripts.map((src, idx) => (
                  <li key={`${src}-${idx}`} className="py-2 break-all">{src}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                Tidak ada skrip eksternal ({analysis.inlineScripts} skrip inline terdeteksi).
              </p>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2">
            <h3 className="text-base font-bold text-slate-900">
              Sampel Gambar ({analysis.imagesCount} total · {analysis.imagesMissingAlt} tanpa atribut alt)
            </h3>
            {analysis.imagesSample.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-4">Sumber (src)</th>
                      <th className="py-2">Teks Alternatif (alt)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analysis.imagesSample.map((img, idx) => (
                      <tr key={`${img.src}-${idx}`}>
                        <td className="py-2 pr-4 font-mono text-slate-700 break-all max-w-md">
                          {img.src || '-'}
                        </td>
                        <td className="py-2 text-slate-800">
                          {img.alt || <span className="text-amber-700 font-medium">Kosong</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">Tidak ada elemen gambar yang ditemukan.</p>
            )}
          </section>
        </div>
      )}

      {subTab === 'source' && (
        <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#0F172A]">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
            <div className="truncate font-mono text-xs text-slate-300">
              {analysis.url} · {formatBytes(analysis.bytes)}
            </div>
            <button
              type="button"
              onClick={handleCopySource}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedHtml ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedHtml ? 'Disalin' : 'Salin HTML'}
            </button>
          </div>
          <pre className="code-scroll max-h-[560px] overflow-auto p-5 text-xs leading-6 text-slate-200">
            <code>{analysis.htmlSnippet}</code>
          </pre>
        </section>
      )}
    </div>
  );
}
