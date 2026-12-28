import express from 'express';
import puppeteer from 'puppeteer';
import * as cheerio from 'cheerio';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 8080;
const MAX_HTML_BYTES = 1_500_000;
const SCREENSHOT_TIMEOUT_MS = 25_000;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Inisialisasi Gemini API hanya di sisi server
const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'situslens-deploy' } },
    })
  : null;

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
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

async function assertPublicHttpUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('Format URL tidak valid. Gunakan awalan http:// atau https://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Hanya protokol http:// dan https:// yang diizinkan.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local')) {
    throw new Error('Akses ke alamat lokal atau internal tidak diizinkan.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error('Akses ke rentang IP privat tidak diizinkan.');
    }
    return parsed.toString();
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records.length) {
    throw new Error('Domain tidak dapat diresolusi.');
  }
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error('Domain mengarah ke alamat IP internal yang diblokir.');
    }
  }
  return parsed.toString();
}

function detectTechStack(html, $, headers = {}) {
  const stack = new Set();
  const lower = html.toLowerCase();

  if (lower.includes('__next_data__') || lower.includes('/_next/')) stack.add('Next.js');
  if (lower.includes('__nuxt') || lower.includes('/_nuxt/')) stack.add('Nuxt');
  if (lower.includes('data-reactroot') || lower.includes('react-dom')) stack.add('React');
  if (lower.includes('data-v-') || lower.includes('vue.global')) stack.add('Vue.js');
  if (lower.includes('ng-version') || lower.includes('angular')) stack.add('Angular');
  if (lower.includes('svelte')) stack.add('Svelte');
  if (lower.includes('wp-content') || lower.includes('wp-includes')) stack.add('WordPress');
  if (lower.includes('cdn.shopify.com')) stack.add('Shopify');
  if (lower.includes('tailwindcss') || /class="[^"]*\b(flex|grid|px-\d|py-\d|bg-slate|text-slate)\b/.test(html)) {
    stack.add('Tailwind CSS');
  }
  if (lower.includes('bootstrap')) stack.add('Bootstrap');
  if (lower.includes('fonts.googleapis.com')) stack.add('Google Fonts');
  if (lower.includes('googletagmanager.com') || lower.includes('gtag(')) stack.add('Google Analytics');
  if ($('meta[name="generator"]').attr('content')) {
    stack.add($('meta[name="generator"]').attr('content').trim());
  }
  if (headers['server']) stack.add(String(headers['server']));
  return Array.from(stack).slice(0, 12);
}

function analyzeHtmlStructure(html, targetUrl, computed = {}) {
  const $ = cheerio.load(html);
  const title = $('title').first().text().trim() || 'Tanpa Judul';
  const description = $('meta[name="description"]').attr('content')?.trim() || '';
  const lang = $('html').attr('lang') || '-';
  const viewportMeta = $('meta[name="viewport"]').attr('content') || '';
  const canonical = $('link[rel="canonical"]').attr('href') || '';
  const ogTitle = $('meta[property="og:title"]').attr('content') || '';
  const ogImage = $('meta[property="og:image"]').attr('content') || '';

  const headings = [];
  $('h1, h2, h3').each((_, el) => {
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (text && headings.length < 30) {
      headings.push({ tag: el.tagName.toUpperCase(), text: text.slice(0, 120) });
    }
  });

  const stylesheets = [];
  $('link[rel="stylesheet"]').each((_, el) => {
    const href = $(el).attr('href');
    if (href && stylesheets.length < 25) stylesheets.push(href);
  });

  const scripts = [];
  $('script[src]').each((_, el) => {
    const src = $(el).attr('src');
    if (src && scripts.length < 30) scripts.push(src);
  });

  const images = [];
  let missingAlt = 0;
  $('img').each((_, el) => {
    const src = $(el).attr('src') || '';
    const alt = $(el).attr('alt')?.trim() || '';
    if (!alt) missingAlt += 1;
    if (images.length < 30) images.push({ src, alt });
  });

  const links = { internal: 0, external: 0, total: 0 };
  $('a[href]').each((_, el) => {
    const href = ($(el).attr('href') || '').trim();
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
    links.total += 1;
    try {
      const resolved = new URL(href, targetUrl);
      const base = new URL(targetUrl);
      if (resolved.hostname === base.hostname) links.internal += 1;
      else links.external += 1;
    } catch {
      links.internal += 1;
    }
  });

  const tagCounts = {};
  $('*').each((_, el) => {
    const tag = el.tagName?.toLowerCase();
    if (tag) tagCounts[tag] = (tagCounts[tag] || 0) + 1;
  });

  const topTags = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([tag, count]) => ({ tag, count }));

  const colorMatches = html.match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || [];
  const colorFreq = {};
  for (const hex of colorMatches) {
    const norm = hex.toLowerCase();
    colorFreq[norm] = (colorFreq[norm] || 0) + 1;
  }
  const mergedColors = new Set([
    ...(computed.colors || []),
    ...Object.entries(colorFreq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([c]) => c),
  ]);

  const landmarks = {
    header: $('header').length,
    nav: $('nav').length,
    main: $('main').length,
    section: $('section').length,
    article: $('article').length,
    aside: $('aside').length,
    footer: $('footer').length,
    form: $('form').length,
  };

  return {
    url: targetUrl,
    title,
    description,
    lang,
    viewportMeta,
    canonical,
    ogTitle,
    ogImage,
    bytes: Buffer.byteLength(html, 'utf8'),
    totalElements: $('*').length,
    headings,
    stylesheets,
    scripts,
    imagesCount: $('img').length,
    imagesMissingAlt: missingAlt,
    imagesSample: images.slice(0, 12),
    links,
    landmarks,
    topTags,
    colors: Array.from(mergedColors).slice(0, 12),
    fonts: computed.fonts || [],
    techStack: detectTechStack(html, $, computed.headers || {}),
    htmlSnippet: html.slice(0, MAX_HTML_BYTES),
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'situslens-puppeteer', uptime: Math.round(process.uptime()) });
});

app.post('/api/analyze', async (req, res) => {
  const { url, viewport = 'desktop', fullPage = true } = req.body || {};
  let browser = null;

  try {
    const safeUrl = await assertPublicHttpUrl(url);
    const isMobile = viewport === 'mobile';
    const width = isMobile ? 390 : 1440;
    const height = isMobile ? 844 : 900;

    browser = await puppeteer.launch({
      headless: 'new',
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--single-process',
      ],
    });

    const page = await browser.newPage();
    page.setDefaultNavigationTimeout(SCREENSHOT_TIMEOUT_MS);
    await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile });

    // Validasi setiap navigasi utama terhadap alamat internal
    await page.setRequestInterception(true);
    page.on('request', async (request) => {
      try {
        if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
          await assertPublicHttpUrl(request.url());
        }
        const reqUrl = new URL(request.url());
        if (reqUrl.protocol !== 'http:' && reqUrl.protocol !== 'https:' && reqUrl.protocol !== 'data:') {
          return request.abort();
        }
        return request.continue();
      } catch {
        return request.abort();
      }
    });

    const response = await page.goto(safeUrl, {
      waitUntil: 'networkidle2',
      timeout: SCREENSHOT_TIMEOUT_MS,
    });

    const finalUrl = page.url();
    await assertPublicHttpUrl(finalUrl);

    const html = await page.content();
    const computed = await page.evaluate(() => {
      const fonts = new Set();
      const colors = new Set();
      const nodes = Array.from(document.querySelectorAll('body, header, main, h1, h2, p, a, button')).slice(0, 60);
      for (const node of nodes) {
        const st = window.getComputedStyle(node);
        if (st.fontFamily) fonts.add(st.fontFamily.split(',')[0].replace(/["']/g, '').trim());
        if (st.backgroundColor && st.backgroundColor !== 'rgba(0, 0, 0, 0)') colors.add(st.backgroundColor);
        if (st.color) colors.add(st.color);
      }
      return {
        fonts: Array.from(fonts).filter(Boolean).slice(0, 8),
        colors: Array.from(colors).slice(0, 12),
      };
    });

    const screenshotBuffer = await page.screenshot({
      type: 'png',
      fullPage: Boolean(fullPage),
    });

    const headers = response ? response.headers() : {};
    const statusCode = response ? response.status() : 200;
    const analysis = analyzeHtmlStructure(html, finalUrl, { ...computed, headers });

    res.json({
      ok: true,
      statusCode,
      viewport: isMobile ? 'mobile' : 'desktop',
      screenshotDataUrl: `data:image/png;base64,${screenshotBuffer.toString('base64')}`,
      analysis,
      capturedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(400).json({
      ok: false,
      error: err?.message || 'Gagal menganalisis halaman web.',
    });
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
});

app.post('/api/blueprint', async (req, res) => {
  if (!ai) {
    return res.status(503).json({
      ok: false,
      error: 'GEMINI_API_KEY belum dikonfigurasi pada environment server.',
    });
  }

  const { analysis, goal } = req.body || {};
  if (!analysis || !analysis.url) {
    return res.status(400).json({ ok: false, error: 'Data hasil analisis diperlukan.' });
  }

  try {
    const prompt = [
      'Susun Blueprint Arsitektur Web lengkap dalam Bahasa Indonesia berdasarkan data analisis halaman berikut.',
      goal ? `Fokus pengguna: ${String(goal).slice(0, 300)}` : '',
      'Data Analisis:',
      JSON.stringify({
        url: analysis.url,
        title: analysis.title,
        description: analysis.description,
        techStack: analysis.techStack,
        headings: analysis.headings?.slice(0, 16),
        landmarks: analysis.landmarks,
        colors: analysis.colors,
        fonts: analysis.fonts,
        links: analysis.links,
        imagesCount: analysis.imagesCount,
        imagesMissingAlt: analysis.imagesMissingAlt,
      }),
    ]
      .filter(Boolean)
      .join('\n\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Anda adalah arsitek perangkat lunak senior. Berikan blueprint teknis yang praktis, spesifik terhadap data situs yang dianalisis, dalam Bahasa Indonesia yang jelas dan terstruktur.',
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: 'Ringkasan eksekutif fungsi dan struktur situs' },
            architecture: {
              type: 'object',
              properties: {
                frontend: { type: 'string' },
                backend: { type: 'string' },
                styling: { type: 'string' },
                deployment: { type: 'string' },
              },
              required: ['frontend', 'backend', 'styling', 'deployment'],
            },
            components: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  purpose: { type: 'string' },
                  priority: { type: 'string' },
                },
                required: ['name', 'purpose', 'priority'],
              },
            },
            roadmap: {
              type: 'array',
              items: { type: 'string' },
            },
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  category: { type: 'string' },
                  finding: { type: 'string' },
                  action: { type: 'string' },
                },
                required: ['category', 'finding', 'action'],
              },
            },
            blueprintMarkdown: { type: 'string', description: 'Spesifikasi blueprint dalam format Markdown' },
          },
          required: ['summary', 'architecture', 'components', 'roadmap', 'recommendations', 'blueprintMarkdown'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    res.json({ ok: true, blueprint: JSON.parse(raw) });
  } catch (err) {
    res.status(502).json({
      ok: false,
      error: err?.message || 'Gagal menghasilkan AI Blueprint.',
    });
  }
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`SitusLens berjalan di http://0.0.0.0:${PORT}`);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
