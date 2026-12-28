import type { PageAnalysis } from '../types';

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  if (!words.length || !words[0]) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) break;
    }
  }
  lines.push(current);

  if (lines.length > maxLines) lines.length = maxLines;
  const last = lines[lines.length - 1];
  if (last && ctx.measureText(last).width > maxWidth) {
    let trimmed = last;
    while (trimmed.length > 4 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    lines[lines.length - 1] = `${trimmed}...`;
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function renderBlueprintScreenshot(
  analysis: PageAnalysis,
  viewport: 'desktop' | 'mobile',
): string {
  const isMobile = viewport === 'mobile';
  const width = isMobile ? 420 : 1200;
  const pad = isMobile ? 24 : 56;
  const chromeHeight = 52;

  const blocks = analysis.layoutBlocks.slice(0, 6);
  const contentHeight = blocks.reduce((acc, block) => {
    if (block.type === 'header' || block.type === 'nav') return acc + (isMobile ? 54 : 62);
    if (block.type === 'hero') return acc + (isMobile ? 210 : 230);
    if (block.type === 'footer') return acc + (isMobile ? 100 : 112);
    return acc + (isMobile ? 150 : 168);
  }, 60);

  const height = Math.max(isMobile ? 640 : 620, Math.min(1800, chromeHeight + contentHeight + 70));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const accentColor = analysis.colors.find((c) => {
    const low = c.toLowerCase();
    return low !== '#ffffff' && low !== '#000000' && low !== '#f8fafc' && low !== '#f1f5f9';
  }) || '#1d4ed8';

  // Background canvas
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.03)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < width; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, chromeHeight);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = chromeHeight; gy < height; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  // Browser chrome top bar
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, chromeHeight);

  // Window control dots
  const dotColors = ['#64748b', '#475569', '#334155'];
  dotColors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(22 + i * 16, chromeHeight / 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Address bar
  const barX = isMobile ? 74 : 88;
  const barW = width - barX - 24;
  drawRoundedRect(ctx, barX, 11, barW, 30, 6);
  ctx.fillStyle = '#1e293b';
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '500 12px "JetBrains Mono", monospace';
  const displayUrl = analysis.url.length > (isMobile ? 34 : 86)
    ? `${analysis.url.slice(0, isMobile ? 31 : 83)}...`
    : analysis.url;
  ctx.fillText(displayUrl, barX + 12, 30);

  let y = chromeHeight + 24;

  // Draw top site identity strip if no header block exists
  const hasHeader = blocks.some((b) => b.type === 'header' || b.type === 'nav');
  if (!hasHeader) {
    ctx.fillStyle = '#f8fafc';
    drawRoundedRect(ctx, pad, y, width - pad * 2, 52, 8);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
    const shortTitle = analysis.title.length > 42 ? `${analysis.title.slice(0, 39)}...` : analysis.title;
    ctx.fillText(shortTitle, pad + 18, y + 31);

    ctx.fillStyle = '#64748b';
    ctx.font = '500 12px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(isMobile ? '390px' : '1440px', width - pad - 18, y + 31);
    ctx.textAlign = 'left';
    y += 72;
  }

  for (const block of blocks) {
    const boxW = width - pad * 2;
    if (block.type === 'header' || block.type === 'nav') {
      const boxH = isMobile ? 48 : 54;
      drawRoundedRect(ctx, pad, y, boxW, boxH, 8);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
      const label = block.heading.slice(0, isMobile ? 26 : 38);
      ctx.fillText(label, pad + 16, y + boxH / 2 + 5);

      if (!isMobile && block.childItems.length) {
        let navX = width - pad - 16;
        ctx.font = '500 12px "DM Sans", system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillStyle = '#475569';
        for (const item of [...block.childItems].reverse().slice(0, 4)) {
          ctx.fillText(item.slice(0, 16), navX, y + boxH / 2 + 4);
          navX -= ctx.measureText(item.slice(0, 16)).width + 24;
        }
        ctx.textAlign = 'left';
      }
      y += boxH + 16;
    } else if (block.type === 'hero') {
      const boxH = isMobile ? 196 : 210;
      drawRoundedRect(ctx, pad, y, boxW, boxH, 10);
      ctx.fillStyle = '#f1f5f9';
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.stroke();

      // Subtle top accent line inside hero
      ctx.fillStyle = accentColor;
      ctx.fillRect(pad + 24, y + 26, 36, 3);

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${isMobile ? 20 : 28}px "Plus Jakarta Sans", system-ui, sans-serif`;
      const titleLines = wrapText(ctx, block.heading, boxW - 48, 2);
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, pad + 24, y + 58 + idx * (isMobile ? 25 : 34));
      });

      const descStart = y + 58 + titleLines.length * (isMobile ? 25 : 34) + 8;
      ctx.fillStyle = '#475569';
      ctx.font = `400 ${isMobile ? 12.5 : 14}px "DM Sans", system-ui, sans-serif`;
      const descText = block.summary || analysis.description || `${analysis.totalElements} elemen DOM terdeteksi pada halaman ini.`;
      const descLines = wrapText(ctx, descText, isMobile ? boxW - 48 : Math.min(boxW - 48, 720), 2);
      descLines.forEach((line, idx) => {
        ctx.fillText(line, pad + 24, descStart + idx * 19);
      });

      // Primary action placeholder mirroring real button presence
      const ctaY = y + boxH - 46;
      drawRoundedRect(ctx, pad + 24, ctaY, isMobile ? 140 : 158, 30, 6);
      ctx.fillStyle = accentColor;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 12px "DM Sans", system-ui, sans-serif';
      const ctaLabel = block.childItems[0]?.slice(0, 18) || (block.buttonCount > 0 ? 'Aksi Utama' : 'Jelajahi Konten');
      ctx.fillText(ctaLabel, pad + 38, ctaY + 19);

      if (!isMobile) {
        ctx.fillStyle = '#64748b';
        ctx.font = '500 11.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(
          `${block.linkCount} tautan · ${block.imageCount} gambar`,
          pad + boxW - 24,
          ctaY + 19,
        );
        ctx.textAlign = 'left';
      }

      y += boxH + 18;
    } else if (block.type === 'footer') {
      const boxH = isMobile ? 84 : 92;
      drawRoundedRect(ctx, pad, y, boxW, boxH, 8);
      ctx.fillStyle = '#0f172a';
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(block.heading.slice(0, 48), pad + 20, y + 32);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '400 12px "DM Sans", system-ui, sans-serif';
      const footItems = block.childItems.length
        ? block.childItems.join('  ·  ')
        : `${block.linkCount} tautan navigasi footer`;
      ctx.fillText(footItems.slice(0, isMobile ? 42 : 96), pad + 20, y + 58);

      y += boxH + 16;
    } else {
      const boxH = isMobile ? 132 : 146;
      drawRoundedRect(ctx, pad, y, boxW, boxH, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillText(
        `${block.type.toUpperCase()}  ·  ${block.linkCount} tautan  ·  ${block.imageCount} gambar`,
        pad + 20,
        y + 24,
      );

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${isMobile ? 15 : 18}px "Plus Jakarta Sans", system-ui, sans-serif`;
      const hLines = wrapText(ctx, block.heading, boxW - 40, 1);
      ctx.fillText(hLines[0] || block.heading, pad + 20, y + 52);

      if (block.summary) {
        ctx.fillStyle = '#475569';
        ctx.font = '400 12.5px "DM Sans", system-ui, sans-serif';
        const sLines = wrapText(ctx, block.summary, boxW - 40, 2);
        sLines.forEach((line, idx) => {
          ctx.fillText(line, pad + 20, y + 76 + idx * 17);
        });
      }

      if (block.childItems.length) {
        const cols = isMobile ? Math.min(2, block.childItems.length) : Math.min(3, block.childItems.length);
        const gap = 10;
        const cardW = (boxW - 40 - gap * (cols - 1)) / cols;
        const cardY = y + boxH - 38;
        for (let c = 0; c < cols; c += 1) {
          const cx = pad + 20 + c * (cardW + gap);
          drawRoundedRect(ctx, cx, cardY, cardW, 24, 4);
          ctx.fillStyle = '#f8fafc';
          ctx.fill();
          ctx.strokeStyle = '#e2e8f0';
          ctx.stroke();

          ctx.fillStyle = '#334155';
          ctx.font = '500 11px "DM Sans", system-ui, sans-serif';
          ctx.fillText(block.childItems[c].slice(0, isMobile ? 18 : 26), cx + 10, cardY + 16);
        }
      }

      y += boxH + 16;
    }
  }

  // Bottom palette strip
  const footerY = height - 42;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, footerY, width, 42);
  ctx.strokeStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(0, footerY);
  ctx.lineTo(width, footerY);
  ctx.stroke();

  const palette = analysis.colors.slice(0, 6);
  palette.forEach((hex, idx) => {
    ctx.fillStyle = hex;
    ctx.fillRect(pad + idx * 24, footerY + 13, 16, 16);
    ctx.strokeStyle = 'rgba(15,23,42,0.12)';
    ctx.strokeRect(pad + idx * 24, footerY + 13, 16, 16);
  });

  ctx.fillStyle = '#64748b';
  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(
    `SitusLens Blueprint Preview · ${viewport === 'mobile' ? '390px' : '1440px'}`,
    width - pad,
    footerY + 25,
  );
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}
