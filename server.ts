import express from 'express';
import dotenv from 'dotenv';
import * as cheerio from 'cheerio';
import JSZip from 'jszip';
import puppeteer from 'puppeteer';
import { GoogleGenAI } from '@google/genai';
import dns from 'node:dns/promises';
import net from 'node:net';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LayoutBlock, PageAnalysis, DeployFile } from './src/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 8080;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_HTML_BYTES = 2_000_000;
const FETCH_TIMEOUT_MS = 35_000;

const DEPLOY_DIR = path.resolve(__dirname, 'docker-project');
const DEPLOY_FILE_SPECS: Array<{ path: string; language: string; description: string }> = [
  {
    path: 'package.json',
    language: 'json',
    description: 'Manifest proyek Node.js Express, Puppeteer 22.0.0, Cheerio, dan @google/genai.',
  },
  {
    path: 'Dockerfile',
    language: 'dockerfile',
    description: 'Konfigurasi container produksi berbasis ghcr.io/puppeteer/puppeteer:22.0.0.',
  },
  {
    path: 'server.js',
    language: 'javascript',
    description: 'Server Express lengkap dengan Puppeteer screenshot capture dan analisis DOM.',
  },
  {
    path: 'public/index.html',
    language: 'html',
    description: 'Antarmuka web mandiri siap deploy lengkap dengan pratinjau screenshot.',
  },
];

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '5mb' }));

function isLicenseValid(providedKey: string | undefined): boolean {
  const configuredKeys = (process.env.LICENSE_KEYS || '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);

  if (configuredKeys.length === 0) return true;
  if (!providedKey) return false;
  return configuredKeys.includes(providedKey.trim());
}

function requireLicense(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = req.header('x-license-key') || (req.body && req.body.licenseKey);
  if (!isLicenseValid(key)) {
    return res.status(401).json({
      ok: false,
      error: 'Kode lisensi tidak valid atau belum dimasukkan. Silakan masukkan kode lisensi pembeli.',
    });
  }
  next();
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (
      normalized === '::' ||
      normalized === '::1' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80') ||
      normalized.startsWith('ff')
    ) {
      return true;
    }
    if (normalized.startsWith('::ffff:')) {
      return isPrivateIp(normalized.slice(7));
    }
    return false;
  }
  return true;
}

async function assertPublicHttpUrl(rawUrl: string): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('Format URL tidak valid. Gunakan awalan http:// atau https://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Hanya protokol http:// dan https:// yang diizinkan.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Akses ke alamat lokal atau internal tidak diizinkan.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error('Akses ke alamat IP privat tidak diizinkan.');
    return parsed.toString();
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records.length) throw new Error('Domain tidak dapat diresolusi.');
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error('Domain mengarah ke alamat IP internal yang diblokir.');
    }
  }
  return parsed.toString();
}

async function captureWithPuppeteer(initialUrl: string): Promise<{
  html: string;
  finalUrl: string;
  statusCode: number;
  contentType: string;
  headers: Record<string, string>;
  desktopScreenshot: string;
  mobileScreenshot: string;
}> {
  const safeUrl = await assertPublicHttpUrl(initialUrl);
  let browser;

  try {
    browser = await puppeteer.launch({
      headless: true,
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ],
    });

    const page = await browser.newPage();
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    );

    await page.setViewport({ width: 1366, height: 768 });
    const response = await page.goto(safeUrl, {
      waitUntil: 'networkidle2',
      timeout: FETCH_TIMEOUT_MS,
    });

    await new Promise((r) => setTimeout(r, 1200));

    const desktopBase64 = await page.screenshot({ encoding: 'base64', type: 'png', fullPage: false });
    const html = await page.content();
    const finalUrl = page.url();
    const statusCode = response ? response.status() : 200;
    const headers = response ? response.headers() : {};
    const contentType = headers['content-type'] || 'text/html; charset=utf-8';

    await page.setViewport({ width: 390, height: 844, isMobile: true });
    await new Promise((r) => setTimeout(r, 600));
    const mobileBase64 = await page.screenshot({ encoding: 'base64', type: 'png', fullPage: false });

    await browser.close();

    return {
      html: html.slice(0, MAX_HTML_BYTES),
      finalUrl,
      statusCode,
      contentType,
      headers,
      desktopScreenshot: `data:image/png;base64,${desktopBase64}`,
      mobileScreenshot: `data:image/png;base64,${mobileBase64}`,
    };
  } catch (err) {
    if (browser) await browser.close();
    throw new Error(
      err instanceof Error ? `Gagal merender halaman: ${err.message}` : 'Gagal membuka halaman target.'
    );
  }
}

function detectTechStack(html: string, $: cheerio.CheerioAPI, headers: Record<string, string>): string[] {
  const stack = new Set<string>();
  const lower = html.toLowerCase();

  if (lower.includes('__next_data__') || lower.includes('/_next/')) stack.add('Next.js');
  if (lower.includes('__nuxt') || lower.includes('/_nuxt/')) stack.add('Nuxt');
  if (lower.includes('data-reactroot') || lower.includes('react-dom') || lower.includes('id="root"')) stack.add('React / SPA');
  if (lower.includes('data-v-') || lower.includes('vue.global')) stack.add('Vue.js');
  if (lower.includes('ng-version') || lower.includes('angular')) stack.add('Angular');
  if (lower.includes('wp-content') || lower.includes('wp-includes')) stack.add('WordPress');
  if (lower.includes('elementor')) stack.add('Elementor');
  if (lower.includes('https://shopify.com') || lower.includes('shopify')) stack.add('Shopify');
  if (lower.includes('webflow')) stack.add('Webflow');
  if (lower.includes('tailwindcss') || /class="[^"]*\b(flex|grid|px-\d|py-\d|bg-slate|text-slate|max-w-)\b/.test(html)) {
    stack.add('Tailwind CSS');
  }
  if (lower.includes('bootstrap')) stack.add('Bootstrap');
  if (lower.includes('https://googleapis.com')) stack.add('Google Fonts');
  if (lower.includes('googletagmanager.com') || lower.includes('gtag(')) stack.add('Google Analytics');
  if (lower.includes('cloudflare')) stack.add('Cloudflare');

  const generator = $('meta[name="generator"]').attr('content')?.trim();
  if (generator) stack.add(generator.slice(0, 40));
  if (headers['server']) stack.add(headers['server'].slice(0, 40));
  if (headers['x-powered-by']) stack.add(headers['x-powered-by'].slice(0, 40));

  return Array.from(stack).slice(0, 12);
}

function sanitizePreviewHtml(html: string, baseUrl: string): string {
  const $ = cheerio.load(html);
  $('script, noscript, iframe, frame, object, embed, applet, base').remove();
  $('meta[http-equiv="refresh"], meta[http-equiv="content-security-policy"]').remove();

  $('*').each((_, el) => {
    const attribs = (el as { attribs?: Record<string, string> }).attribs;
    if (!attribs) return;
    for (const key of Object.keys(attribs)) {
      const lowerKey = key.toLowerCase();
      if (lowerKey.startsWith('on') || lowerKey === 'srcdoc') {
        $(el).removeAttr(key);
        continue;
      }
      if (lowerKey === 'href' || lowerKey === 'src' || lowerKey === 'action') {
        const val = attribs[key].trim();
        if (/^(javascript|vbscript|data):/i.test(val)) {
          $(el).removeAttr(key);
        } else if (baseUrl.startsWith('http') && val && !val.startsWith('#')) {
          try {
            $(el).attr(key, new URL(val, baseUrl).toString());
          } catch {}
        }
      }
    }
  });

  const safeStyle = `<style>body{font-family:system-ui,-apple-system,sans-serif;} a{pointer-events:none;}</style>`;
  if ($('head').length) $('head').append(safeStyle);
  else $.root().prepend(`<head>${safeStyle}</head>`);

  return $.html().slice(0, 350_000);
}

function extractLayoutBlocks($: cheerio.CheerioAPI): LayoutBlock[] {
  const blocks: LayoutBlock[] = [];
  const selectors: Array<{ selector: string; type: LayoutBlock['type'] }> = [
    { selector: 'header', type: 'header' },
    { selector: 'nav', type: 'nav' },
    { selector: 'main > section, main > article, body > section', type: 'section' },
{ selector: 'article', type: 'article' },
{ selector: 'aside', type: 'aside' },
{ selector: 'form', type: 'form' },
{ selector: 'footer', type: 'footer' },
];
const seen = new Set();
for (const { selector, type } of selectors) {
$(selector).each((idx, el) => {
if (seen.has(el) || blocks.length >= 10) return;
seen.add(el);
const node = $(el);
const heading =
node.find('h1, h2, h3').first().text().replace(/\s+/g, ' ').trim().slice(0, 90) ||
(type === 'header' ? 'Navigasi & Identitas Utama' : type === 'footer' ? 'Footer & Tautan Sekunder' : type === 'nav' ? 'Menu Navigasi' : 'Blok ' + type + ' ' + (idx + 1));
);
const summary = node.find('p').first().text().replace(/\s+/g, ' ').trim().slice(0, 160);
const childItems: string[] = [];
const itemNodes = type === 'header' || type === 'nav' || type === 'footer' ? node.find('a').slice(0, 5) : node.find('h3, h4, li, button').slice(0, 4);
itemNodes.each((_, child) => {
const text = $(child).text().replace(/\s+/g, ' ').trim();
if (text && text.length <= 42 && !childItems.includes(text)) childItems.push(text);
});
const resolvedType: LayoutBlock['type'] = type === 'section' && node.find('h1').length > 0 ? 'hero' : type;
blocks.push({
type: resolvedType,
heading,
summary,
linkCount: node.find('a').length,
imageCount: node.find('img').length,
buttonCount: node.find('button, input[type="submit"]').length,
childItems,
});
});
}
return blocks.slice(0, 8);
}
function analyzeHtmlStructure(
html: string,
targetUrl: string,
sourceMode: 'url' | 'html',
statusCode: number,
contentType: string,
headers: Record<string, string>,
screenshots?: { desktop?: string; mobile?: string }
): PageAnalysis & { desktopScreenshot?: string; mobileScreenshot?: string } {
const $ = cheerio.load(html);
const title = $('title').first().text().replace(/\s+/g, ' ').trim() || 'Tanpa Judul';
const description = $('meta[name="description"]').attr('content')?.trim() || '';
const lang = $('html').attr('lang')?.trim() || '-';
const viewportMeta = $('meta[name="viewport"]').attr('content')?.trim() || '';
const canonical = $('link[rel="canonical"]').attr('href')?.trim() || '';
const ogTitle = $('meta[property="og:title"]').attr('content')?.trim() || '';
const ogDescription = $('meta[property="og:description"]').attr('content')?.trim() || '';
const ogImage = $('meta[property="og:image"]').attr('content')?.trim() || '';
const headings: PageAnalysis['headings'] = [];
$('h1, h2, h3').each((_, el) => {
const text = $(el).text().replace(/\s+/g, ' ').trim();
if (text && headings.length < 32) headings.push({ tag: el.tagName.toUpperCase(), text: text.slice(0, 140) });
});
const stylesheets: string[] = [];
$('link[rel="stylesheet"]').each((_, el) => {
const href = $(el).attr('href')?.trim();
if (href && stylesheets.length < 30) stylesheets.push(href);
});
const scripts: string[] = [];
let inlineScripts = 0;
$('script').each((_, el) => {
const src = $(el).attr('src')?.trim();
if (src) {
if (scripts.length < 35) scripts.push(src);
} else inlineScripts += 1;
});
const imagesSample: PageAnalysis['imagesSample'] = [];
let imagesMissingAlt = 0;
$('img').each((_, el) => {
const src = $(el).attr('src')?.trim() || '';
const alt = $(el).attr('alt')?.trim() || '';
if (!alt) imagesMissingAlt += 1;
if (imagesSample.length < 16) imagesSample.push({ src, alt });
});
const links = { internal: 0, external: 0, total: 0 };
$('a[href]').each((_, el) => {
const href = ($(el).attr('href') || '').trim();
if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
links.total += 1;
if (sourceMode === 'url') {
try {
const resolved = new URL(href, targetUrl);
const base = new URL(targetUrl);
if (resolved.hostname === base.hostname) links.internal += 1;
else links.external += 1;
} catch {
links.internal += 1;
}
} else {
if (/^https?:///i.test(href)) links.external += 1;
else links.internal += 1;
}
});
const tagCounts: Record<string, number> = {};
$('*').each((_, el) => {
if ('tagName' in el && typeof el.tagName === 'string') {
const tag = el.tagName.toLowerCase();
tagCounts[tag] = (tagCounts[tag] || 0) + 1;
}
});
const topTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([tag, count]) => ({ tag, count }));
const colorMatches = html.match(/#[0-9a-fA-F]{6}\b/g) || [];
const colorFreq: Record<string, number> = {};
for (const hex of colorMatches) {
const norm = hex.toLowerCase();
colorFreq[norm] = (colorFreq[norm] || 0) + 1;
}
const colors = Object.entries(colorFreq).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([c]) => c);
const fontSet = new Set();
const gfMatches = html.match(/family=([A-Za-z0-9+:%\s]+)/g) || [];
for (const match of gfMatches) {
const clean = decodeURIComponent(match.replace('family=', '').split(':')[0]).replace(/+/g, ' ').trim();
if (clean) fontSet.add(clean);
}
return {
url: targetUrl,
sourceMode,
statusCode,
contentType,
title,
description,
lang,
viewportMeta,
canonical,
ogTitle,
ogDescription,
ogImage,
bytes: Buffer.byteLength(html, 'utf8'),
totalElements: $('*').length,
headings,
stylesheets,
scripts,
inlineScripts,
imagesCount: $('img').length,
imagesMissingAlt,
imagesSample,
links,
landmarks: {
header: $('header').length,
nav: $('nav').length,
main: $('main').length,
section: $('section').length,
article: $('article').length,
aside: $('aside').length,
footer: $('footer').length,
form: $('form').length,
},
topTags,
colors,
fonts: Array.from(fontSet).slice(0, 8),
techStack: detectTechStack(html, $, headers),
layoutBlocks: extractLayoutBlocks($),
htmlSnippet: html.slice(0, 200_000),
sanitizedPreviewHtml: sanitizePreviewHtml(html, targetUrl),
desktopScreenshot: screenshots?.desktop,
mobileScreenshot: screenshots?.mobile,
capturedAt: new Date().toISOString(),
};
}
async function readDeployFiles(): Promise<DeployFile[]> {
const results: DeployFile[] = [];
for (const spec of DEPLOY_FILE_SPECS) {
const resolved = path.resolve(DEPLOY_DIR, spec.path);
const content = await fs.readFile(resolved, 'utf8');
results.push({
path: spec.path,
name: path.basename(spec.path),
language: spec.language,
description: spec.description,
content,
sizeBytes: Buffer.byteLength(content, 'utf8'),
});
}
return results;
}
app.get('/api/health', (_req, res) => {
res.json({
ok: true,
service: 'situslens-studio',
geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
licenseRequired: Boolean((process.env.LICENSE_KEYS || '').trim()),
});
});
app.post('/api/verify-license', (req, res) => {
const { licenseKey } = req.body || {};
if (isLicenseValid(licenseKey)) {
return res.json({ ok: true, message: 'Lisensi aktif dan terverifikasi.' });
}
return res.status(401).json({ ok: false, error: 'Kode lisensi tidak valid atau sudah dinonaktifkan.' });
});
app.get('/api/deploy-files', requireLicense, async (_req, res) => {
try {
const files = await readDeployFiles();
res.json({ ok: true, files });
} catch (err) {
res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal membaca berkas.' });
}
});
app.get('/api/deploy-zip', requireLicense, async (_req, res) => {
try {
const files = await readDeployFiles();
const zip = new JSZip();
for (const file of files) zip.file(file.path, file.content);
const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
res.setHeader('Content-Type', 'application/zip');
res.setHeader('Content-Disposition', 'attachment; filename="situslens-puppeteer-project.zip"');
res.send(buffer);
} catch (err) {
res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal membuat ZIP.' });
}
});
app.post('/api/analyze', requireLicense, async (req, res) => {
const { url, rawHtml } = (req.body || {}) as { url?: string; rawHtml?: string };
try {
if (typeof rawHtml === 'string' && rawHtml.trim().length > 0) {
const trimmed = rawHtml.slice(0, MAX_HTML_BYTES);
const analysis = analyzeHtmlStructure(trimmed, url?.trim() || 'input://kode-sumber-manual', 'html', 200, 'text/html; charset=utf-8', {});
return res.json({ ok: true, analysis });
}
if (!url || typeof url !== 'string') {
return res.status(400).json({ ok: false, error: 'Masukkan URL situs web yang valid.' });
}
const captured = await captureWithPuppeteer(url);
const analysis = analyzeHtmlStructure(
captured.html,
captured.finalUrl,
'url',
captured.statusCode,
captured.contentType,
captured.headers,
{ desktop: captured.desktopScreenshot, mobile: captured.mobileScreenshot }
);
return res.json({ ok: true, analysis });
} catch (err) {
return res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal menganalisis situs.' });
}
});
app.post('/api/blueprint', requireLicense, async (req, res) => {
const ai = getGeminiClient();
if (!ai) {
return res.status(503).json({ ok: false, error: 'Kunci API Gemini belum terpasang di server.' });
}
const { analysis, goal } = (req.body || {}) as { analysis?: PageAnalysis; goal?: string };
if (!analysis || !analysis.url) {
return res.status(400).json({ ok: false, error: 'Jalankan analisis situs terlebih dahulu.' });
}
try {
const prompt = [
'Susun Blueprint Arsitektur Web (termasuk rancangan database SQL, tech stack, dan prompt siap pakai untuk AI Studio/Claude) dalam Bahasa Indonesia berdasarkan data analisis berikut:',
goal ? 'Tujuan tambahan pengguna: ' + String(goal).slice(0, 320) : '',
JSON.stringify({
url: analysis.url,
title: analysis.title,
description: analysis.description,
techStack: analysis.techStack,
headings: analysis.headings.slice(0, 20),
landmarks: analysis.landmarks,
colors: analysis.colors,
fonts: analysis.fonts,
}, null, 2),
].filter(Boolean).join('\n\n');
const response = await ai.models.generateContent({
model: 'gemini-2.5-flash',
contents: prompt,
config: {
systemInstruction: 'Anda adalah principal software architect. Susun blueprint teknis yang akurat dalam format JSON sesuai skema yang diminta.',
responseMimeType: 'application/json',
},
});
const jsonStr = response.text?.trim();
if (!jsonStr) return res.status(502).json({ ok: false, error: 'AI tidak mengembalikan output.' });
const blueprint = JSON.parse(jsonStr);
return res.json({ ok: true, blueprint });
} catch (err) {
return res.status(502).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal membuat Blueprint AI.' });
}
});
async function start() {
if (!IS_PROD) {
const { createServer } = await import('vite');
const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
app.use(vite.middlewares);
} else {
const distDir = path.resolve(__dirname, 'dist');
app.use(express.static(distDir));
app.get('*', (_req, res) => {
res.sendFile(path.join(distDir, 'index.html'));
});
}
app.listen(PORT, '0.0.0.0', () => {
console.log('SitusLens server listening on http://0.0.0:' + PORT);
});
}
start().catch((err) => {
console.error('Gagal memulai server:', err);
process.exit(1);
});
