import express from 'express';
import dotenv from 'dotenv';
import * as cheerio from 'cheerio';
import JSZip from 'jszip';
import puppeteer from 'puppeteer';
import { GoogleGenAI } from '@google/genai';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 8080;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '5mb' }));

function isLicenseValid(key: string | undefined): boolean {
  const list = (process.env.LICENSE_KEYS || '').split(',').map((k) => k.trim()).filter(Boolean);
  if (list.length === 0) return true;
  if (!key) return false;
  return list.includes(key.trim());
}

function requireLicense(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = req.header('x-license-key') || (req.body && req.body.licenseKey);
  if (!isLicenseValid(key)) {
    return res.status(401).json({ ok: false, error: 'Kode lisensi tidak valid.' });
  }
  next();
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    licenseRequired: Boolean((process.env.LICENSE_KEYS || '').trim()),
  });
});

app.post('/api/verify-license', (req, res) => {
  const { licenseKey } = req.body || {};
  if (isLicenseValid(licenseKey)) return res.json({ ok: true });
  return res.status(401).json({ ok: false, error: 'Kode lisensi salah atau tidak aktif.' });
});
app.get('/api/deploy-files', requireLicense, async (_req, res) => {
  try {
    const dir = path.resolve(__dirname, 'docker-project');
    const specs = ['package.json', 'Dockerfile', 'server.js', 'public/index.html'];
    const files = [];
    for (const p of specs) {
      const content = await fs.readFile(path.resolve(dir, p), 'utf8');
      files.push({
        path: p,
        name: path.basename(p),
        language: p.endsWith('.json') ? 'json' : p.endsWith('.js') ? 'javascript' : p.endsWith('.html') ? 'html' : 'dockerfile',
        description: 'File proyek siap deploy',
        content,
        sizeBytes: Buffer.byteLength(content, 'utf8'),
      });
    }
    res.json({ ok: true, files });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/deploy-zip', requireLicense, async (_req, res) => {
  try {
    const dir = path.resolve(__dirname, 'docker-project');
    const specs = ['package.json', 'Dockerfile', 'server.js', 'public/index.html'];
    const zip = new JSZip();
    for (const p of specs) {
      zip.file(p, await fs.readFile(path.resolve(dir, p), 'utf8'));
    }
    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="situslens-project.zip"');
    res.send(buf);
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/analyze', requireLicense, async (req, res) => {
  const { url, rawHtml } = req.body || {};
  let browser;
  try {
    let html = rawHtml || '';
    let finalUrl = url || 'input://manual';
    let statusCode = 200;
    let desktopScreenshot = '';
    let mobileScreenshot = '';

    if (!rawHtml) {
      if (!url || !url.startsWith('http')) {
        return res.status(400).json({ ok: false, error: 'Masukkan URL valid (http:// atau https://).' });
      }
      browser = await puppeteer.launch({
        headless: true,
        executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
      });
      const page = await browser.newPage();
      await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36');
      await page.setViewport({ width: 1366, height: 768 });
      const resp = await page.goto(url, { waitUntil: 'networkidle2', timeout: 40000 });
      await new Promise((r) => setTimeout(r, 1200));
      desktopScreenshot = 'data:image/png;base64,' + (await page.screenshot({ encoding: 'base64', type: 'png' }));
      html = await page.content();
      finalUrl = page.url();
      statusCode = resp ? resp.status() : 200;

      await page.setViewport({ width: 390, height: 844, isMobile: true });
      await new Promise((r) => setTimeout(r, 600));
      mobileScreenshot = 'data:image/png;base64,' + (await page.screenshot({ encoding: 'base64', type: 'png' }));
      await browser.close();
    }

    const $ = cheerio.load(html);
    const headings: Array<{ tag: string; text: string }> = [];
    $('h1, h2, h3').each((_, el) => {
      const t = $(el).text().replace(/\s+/g, ' ').trim();
      if (t && headings.length < 30) headings.push({ tag: el.tagName.toUpperCase(), text: t });
    });

    const stylesheets: string[] = [];
    $('link[rel="stylesheet"]').each((_, el) => {
      const h = $(el).attr('href');
      if (h) stylesheets.push(h);
    });

    const scripts: string[] = [];
    $('script[src]').each((_, el) => {
      const s = $(el).attr('src');
      if (s) scripts.push(s);
    });

    const stack: string[] = [];
    const low = html.toLowerCase();
    if (low.includes('wp-content')) stack.push('WordPress');
    if (low.includes('elementor')) stack.push('Elementor');
    if (low.includes('__next')) stack.push('Next.js');
    if (low.includes('tailwind')) stack.push('Tailwind CSS');
    if (low.includes('bootstrap')) stack.push('Bootstrap');
    if (stack.length === 0) stack.push('HTML5 / CSS3 / JS');

    const analysis = {
      url: finalUrl,
      sourceMode: rawHtml ? 'html' : 'url',
      statusCode,
      contentType: 'text/html',
      title: $('title').first().text().trim() || 'Tanpa Judul',
      description: $('meta[name="description"]').attr('content') || '',
      lang: $('html').attr('lang') || 'id',
      viewportMeta: '',
      canonical: '',
      ogTitle: '',
      ogDescription: '',
      ogImage: '',
      bytes: Buffer.byteLength(html, 'utf8'),
      totalElements: $('*').length,
      headings,
      stylesheets,
      scripts,
      inlineScripts: $('script:not([src])').length,
      imagesCount: $('img').length,
      imagesMissingAlt: 0,
      imagesSample: [],
      links: { internal: $('a').length, external: 0, total: $('a').length },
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
      topTags: [{ tag: 'div', count: $('div').length }, { tag: 'a', count: $('a').length }],
      colors: Array.from(new Set(html.match(/#[0-9a-fA-F]{6}\b/g) || [])).slice(0, 8),
      fonts: ['Sans-Serif'],
      techStack: stack,
      layoutBlocks: [],
      htmlSnippet: html.slice(0, 200000),
      sanitizedPreviewHtml: html.slice(0, 200000),
      desktopScreenshot,
      mobileScreenshot,
      capturedAt: new Date().toISOString(),
    };

    return res.json({ ok: true, analysis });
  } catch (err: any) {
    if (browser) await browser.close();
    return res.status(400).json({ ok: false, error: err.message || 'Gagal menganalisis.' });
  }
});

app.post('/api/blueprint', requireLicense, async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(503).json({ ok: false, error: 'GEMINI_API_KEY belum dipasang.' });
  const { analysis, goal } = req.body || {};
  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt =
      'Susun Blueprint Arsitektur Web lengkap dalam Bahasa Indonesia berdasarkan data analisis ini. ' +
      (goal ? 'Fokus tambahan: ' + String(goal) + '. ' : '') +
      'Data Analisis: ' +
      JSON.stringify({
        url: analysis.url,
        title: analysis.title,
        description: analysis.description,
        techStack: analysis.techStack,
        headings: (analysis.headings || []).slice(0, 20),
        landmarks: analysis.landmarks,
        colors: analysis.colors,
      });

        const models = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview', 'gemini-2.5-flash-lite'];
    let resp: any = null;
    let lastError: any = null;

    for (const modelName of models) {
      try {
        resp = await ai.models.generateContent({
          model: modelName,
          contents: prompt,
          config: {
                        systemInstruction:
              'Anda adalah AI Prompt Engineer & Software Architect. Kembalikan JSON valid sesuai skema. Pertahankan seluruh field arsitektur dan komponen secara lengkap. KHUSUS untuk field "blueprintMarkdown", tuliskan sebuah MASTER PROMPT LENGKAP SIAP COPY-PASTE (diawali kalimat: "Buatkan aplikasi web lengkap, modern, dan responsif dengan spesifikasi berikut:") yang merinci desain visual, palet warna, susunan section dari header hingga footer, rancangan tabel database SQL, serta fitur interaktifnya agar bisa langsung ditempel ke Google AI Studio, Claude AI, atau Antigravity.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                summary: { type: 'STRING' },
                architecture: {
                  type: 'OBJECT',
                  properties: {
                    frontend: { type: 'STRING' },
                    backend: { type: 'STRING' },
                    styling: { type: 'STRING' },
                    dataLayer: { type: 'STRING' },
                    deployment: { type: 'STRING' },
                  },
                  required: ['frontend', 'backend', 'styling', 'dataLayer', 'deployment'],
                },
                folderStructure: { type: 'ARRAY', items: { type: 'STRING' } },
                components: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      name: { type: 'STRING' },
                      purpose: { type: 'STRING' },
                      layer: { type: 'STRING' },
                      priority: { type: 'STRING' },
                    },
                    required: ['name', 'purpose', 'layer', 'priority'],
                  },
                },
                apiEndpoints: { type: 'ARRAY', items: { type: 'STRING' } },
                roadmap: { type: 'ARRAY', items: { type: 'STRING' } },
                recommendations: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      category: { type: 'STRING' },
                      finding: { type: 'STRING' },
                      action: { type: 'STRING' },
                    },
                    required: ['category', 'finding', 'action'],
                  },
                },
                blueprintMarkdown: { type: 'STRING' },
              },
              required: [
                'summary',
                'architecture',
                'folderStructure',
                'components',
                'apiEndpoints',
                'roadmap',
                'recommendations',
                'blueprintMarkdown',
              ],
            },
          },
        });
        if (resp) break;
      } catch (e) {
        lastError = e;
      }
    }

    if (!resp) throw lastError || new Error('Semua model AI sedang sibuk, coba beberapa detik lagi.');

    const raw = JSON.parse(resp.text || '{}');
    const safeBlueprint = {
      summary: raw.summary || 'Blueprint arsitektur untuk ' + analysis.title,
      architecture: {
        frontend: raw.architecture?.frontend || 'React / Next.js + Tailwind CSS',
        backend: raw.architecture?.backend || 'Node.js Express / REST API',
        styling: raw.architecture?.styling || 'Tailwind CSS Responsive',
        dataLayer: raw.architecture?.dataLayer || 'PostgreSQL / MySQL',
        deployment: raw.architecture?.deployment || 'Docker Container / Cloud',
      },
      folderStructure: Array.isArray(raw.folderStructure) ? raw.folderStructure : ['src/components/', 'src/pages/', 'server/'],
      components: Array.isArray(raw.components) ? raw.components : [],
      apiEndpoints: Array.isArray(raw.apiEndpoints) ? raw.apiEndpoints : ['GET /api/content', 'POST /api/contact'],
      roadmap: Array.isArray(raw.roadmap) ? raw.roadmap : ['1. Setup proyek & UI', '2. Integrasi API & Database', '3. Testing & Deploy'],
      recommendations: Array.isArray(raw.recommendations) ? raw.recommendations : [],
      blueprintMarkdown: raw.blueprintMarkdown || '# Blueprint ' + analysis.title + '\n\n' + (raw.summary || ''),
    };

    return res.json({ ok: true, blueprint: safeBlueprint });
  } catch (err: any) {
    return res.status(502).json({ ok: false, error: err.message || 'Gagal memproses AI.' });
  }
});

const distDir = path.resolve(__dirname, 'dist');
app.use(express.static(distDir));
app.get('*', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('Server SitusLens aktif di port ' + PORT);
});
