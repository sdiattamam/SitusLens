import { useState } from 'react';
import { Copy, Check, Download, FileCode2, FolderArchive, Terminal } from 'lucide-react';
import type { DeployFile } from '../types';
import { copyToClipboard, downloadTextFile, formatBytes } from '../utils/downloads';

interface DeployProjectViewProps {
  files: DeployFile[];
  loading: boolean;
  error: string;
}

const DOCKER_COMMANDS = `# 1. Ekstrak file ZIP lalu bangun image Docker
docker build -t situslens-app .

# 2. Jalankan container (isi GEMINI_API_KEY untuk fitur AI Blueprint)
docker run --rm -p 8080:8080 -e GEMINI_API_KEY="YOUR_KEY" situslens-app`;

export function DeployProjectView({ files, loading, error }: DeployProjectViewProps) {
  const [selectedPath, setSelectedPath] = useState<string>('Dockerfile');
  const [copiedFile, setCopiedFile] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const activeFile = files.find((f) => f.path === selectedPath) || files[0];

  const handleCopyFile = async () => {
    if (!activeFile) return;
    const ok = await copyToClipboard(activeFile.content);
    if (ok) {
      setCopiedFile(true);
      setTimeout(() => setCopiedFile(false), 1800);
    }
  };

  const handleDownloadSingle = () => {
    if (!activeFile) return;
    const mime = activeFile.language === 'json'
      ? 'application/json;charset=utf-8'
      : activeFile.language === 'html'
        ? 'text/html;charset=utf-8'
        : 'text/plain;charset=utf-8';
    downloadTextFile(activeFile.content, activeFile.name, mime);
  };

  const handleCopyCmd = async () => {
    const ok = await copyToClipboard(DOCKER_COMMANDS);
    if (ok) {
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Proyek Siap Deploy (4 File)
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Paket Node.js Express + Puppeteer lengkap menggunakan image <span className="font-mono text-xs text-slate-900">ghcr.io/puppeteer/puppeteer:22.0.0</span>. Unduh satuan atau sekaligus sebagai arsip ZIP.
          </p>
        </div>

        <a
          href="/api/deploy-zip"
          download="situslens-puppeteer-project.zip"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
        >
          <FolderArchive className="h-4 w-4" />
          Unduh Semua (ZIP)
        </a>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : activeFile ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* File Explorer Sidebar */}
          <div className="space-y-3 lg:col-span-4">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3 text-xs font-semibold text-slate-500">
                Struktur Proyek ({files.length} Berkas)
              </div>
              <div className="divide-y divide-slate-100">
                {files.map((file) => {
                  const isActive = file.path === activeFile.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`w-full px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-2 font-mono text-xs font-semibold ${
                          isActive ? 'text-[#1D4ED8]' : 'text-slate-900'
                        }`}>
                          <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                          {file.path}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                          {formatBytes(file.sizeBytes)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-slate-600">
                        {file.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Deploy Card */}
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0F172A]">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200">
                  <Terminal className="h-3.5 w-3.5 text-slate-400" />
                  Perintah Build &amp; Run
                </span>
                <button
                  type="button"
                  onClick={handleCopyCmd}
                  className="text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                >
                  {copiedCmd ? 'Disalin' : 'Salin'}
                </button>
              </div>
              <pre className="code-scroll overflow-x-auto p-4 text-xs leading-6 text-slate-200">
                <code>{DOCKER_COMMANDS}</code>
              </pre>
            </div>
          </div>

          {/* Code Viewer */}
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0F172A] lg:col-span-8 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
              <div className="min-w-0">
                <div className="font-mono text-xs font-semibold text-slate-100">{activeFile.path}</div>
                <div className="text-[11px] text-slate-400">
                  {activeFile.language.toUpperCase()} · {activeFile.content.split('\n').length} baris · {formatBytes(activeFile.sizeBytes)}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyFile}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedFile ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedFile ? 'Disalin' : 'Salin'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSingle}
                  className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh {activeFile.name}
                </button>
              </div>
            </div>

            <pre className="code-scroll max-h-[620px] flex-1 overflow-auto p-5 text-xs leading-6 text-slate-200">
              <code>
                {activeFile.content.split('\n').map((line, i) => (
                  <div key={i} className="flex">
                    <span className="mr-5 w-8 select-none text-right text-slate-600 tabular-nums shrink-0">
                      {i + 1}
                    </span>
                    <span className="whitespace-pre">{line || ' '}</span>
                  </div>
                ))}
              </code>
            </pre>
          </div>
        </div>
      ) : null}
    </div>
  );
}
