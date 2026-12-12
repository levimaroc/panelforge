import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import type {
  Asset,
  Page,
  Panel,
  Point,
  Project,
  TextElement,
} from '../types/comic';
import { getPointsBBox } from '../geometry/polygon';
import { createAssetFromFile } from './indexedDb';

function tracePolygonPath(ctx: CanvasRenderingContext2D, points: Point[]): void {
  if (points.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % n];
    if (p0.cp2 || p1.cp1) {
      const c1 = p0.cp2 ?? p0;
      const c2 = p1.cp1 ?? p1;
      ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, p1.x, p1.y);
    } else {
      ctx.lineTo(p1.x, p1.y);
    }
  }
  ctx.closePath();
}

async function loadFullResImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load full-resolution asset'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawSpeechBalloon2D(
  ctx: CanvasRenderingContext2D,
  el: TextElement
): void {
  const { x, y, w, h, kind, style, tail } = el;
  const cx = x + w / 2;
  const cy = y + h / 2;

  ctx.save();
  ctx.fillStyle = style.fillColor;
  ctx.strokeStyle = style.strokeColor;
  ctx.lineWidth = style.strokeWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (kind === 'sfx') {
    // No enclosure box for SFX, just stylized text
    ctx.restore();
    drawTextContent2D(ctx, el);
    return;
  }

  if (kind === 'caption') {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.fill();
    if (style.strokeWidth > 0) ctx.stroke();
    ctx.restore();
    drawTextContent2D(ctx, el);
    return;
  }

  // Draw tail first behind main balloon fill
  if (tail && kind !== 'thought') {
    const dx = tail.x - cx;
    const dy = tail.y - cy;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const baseHalf = Math.min(18, Math.max(8, Math.min(w, h) * 0.14));

    ctx.beginPath();
    ctx.moveTo(cx + nx * baseHalf, cy + ny * baseHalf);
    ctx.lineTo(tail.x, tail.y);
    ctx.lineTo(cx - nx * baseHalf, cy - ny * baseHalf);
    ctx.closePath();
    ctx.fill();
    if (style.strokeWidth > 0) ctx.stroke();
  }

  if (kind === 'thought' && tail) {
    // Trailing thought bubbles
    for (const t of [0.68, 0.85]) {
      const bx = cx + (tail.x - cx) * t;
      const by = cy + (tail.y - cy) * t;
      const r = t < 0.75 ? 7 : 4.5;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
      if (style.strokeWidth > 0) ctx.stroke();
    }
  }

  if (kind === 'whisper') {
    ctx.setLineDash([6, 5]);
  }

  if (kind === 'shout') {
    // Spiky starburst polygon
    const spikes = 16;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const angle = (Math.PI * i) / spikes;
      const isOuter = i % 2 === 0;
      const rx = (w / 2) * (isOuter ? 1.06 : 0.84);
      const ry = (h / 2) * (isOuter ? 1.08 : 0.82);
      const px = cx + Math.cos(angle) * rx;
      const py = cy + Math.sin(angle) * ry;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    if (style.strokeWidth > 0) ctx.stroke();
  } else if (kind === 'thought') {
    // Scalloped cloud contour
    const bumps = 12;
    ctx.beginPath();
    for (let i = 0; i < bumps; i++) {
      const a0 = (Math.PI * 2 * i) / bumps;
      const a1 = (Math.PI * 2 * (i + 1)) / bumps;
      const am = (a0 + a1) / 2;
      const x1 = cx + Math.cos(a1) * (w / 2) * 0.94;
      const y1 = cy + Math.sin(a1) * (h / 2) * 0.94;
      const cpx = cx + Math.cos(am) * (w / 2) * 1.16;
      const cpy = cy + Math.sin(am) * (h / 2) * 1.16;
      if (i === 0) {
        ctx.moveTo(
          cx + Math.cos(a0) * (w / 2) * 0.94,
          cy + Math.sin(a0) * (h / 2) * 0.94
        );
      }
      ctx.quadraticCurveTo(cpx, cpy, x1, y1);
    }
    ctx.closePath();
    ctx.fill();
    if (style.strokeWidth > 0) ctx.stroke();
  } else {
    // Standard oval speech / whisper balloon
    ctx.beginPath();
    ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    if (style.strokeWidth > 0) ctx.stroke();

    // Re-fill inner tail junction cleanly without stroke seam
    if (tail) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1, w / 2 - style.strokeWidth * 0.5), Math.max(1, h / 2 - style.strokeWidth * 0.5), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
  drawTextContent2D(ctx, el);
}

function drawTextContent2D(ctx: CanvasRenderingContext2D, el: TextElement): void {
  const { x, y, w, h, text, style, kind } = el;
  ctx.save();
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize}px ${style.fontFamily}`;
  ctx.fillStyle = style.textColor;
  ctx.textBaseline = 'middle';

  const padX = kind === 'caption' ? 12 : 18;
  const maxWidth = Math.max(20, w - padX * 2);
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    lines.push(current);
  }

  const lineHeight = style.fontSize * 1.2;
  const totalH = lines.length * lineHeight;
  let startY = y + h / 2 - totalH / 2 + lineHeight / 2;

  ctx.textAlign = style.align;
  const textX =
    style.align === 'left'
      ? x + padX
      : style.align === 'right'
        ? x + w - padX
        : x + w / 2;

  for (const line of lines) {
    if (kind === 'sfx' && style.strokeWidth > 0) {
      ctx.strokeStyle = style.strokeColor;
      ctx.lineWidth = style.strokeWidth * 2;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, textX, startY);
    }
    ctx.fillText(line, textX, startY);
    startY += lineHeight;
  }

  ctx.restore();
}

async function drawPanel2D(
  ctx: CanvasRenderingContext2D,
  panel: Panel,
  assetMap: Map<string, Asset>
): Promise<void> {
  if (panel.hidden || panel.points.length < 3) return;
  const box = getPointsBBox(panel.points);

  ctx.save();
  tracePolygonPath(ctx, panel.points);
  ctx.clip();

  // Panel background
  ctx.fillStyle = '#E5E7EB';
  ctx.fillRect(box.minX, box.minY, box.width, box.height);

  if (panel.image) {
    const asset = assetMap.get(panel.image.assetId);
    if (asset) {
      const img = await loadFullResImage(asset.blob);
      const iw = img.naturalWidth || asset.width;
      const ih = img.naturalHeight || asset.height;

      let baseScale = 1;
      let stretchX = 1;
      let stretchY = 1;

      if (panel.image.fit === 'fill') {
        baseScale = Math.max(box.width / iw, box.height / ih);
      } else if (panel.image.fit === 'fit') {
        baseScale = Math.min(box.width / iw, box.height / ih);
      } else if (panel.image.fit === 'stretch') {
        stretchX = box.width / iw;
        stretchY = box.height / ih;
      }

      ctx.save();
      ctx.translate(box.cx + panel.image.offsetX, box.cy + panel.image.offsetY);
      ctx.rotate((panel.image.rotation * Math.PI) / 180);
      ctx.scale(
        (panel.image.flipX ? -1 : 1) * panel.image.scale * stretchX * baseScale,
        panel.image.scale * stretchY * baseScale
      );

      if (panel.image.filter === 'grayscale') {
        ctx.filter = 'grayscale(100%)';
      } else if (panel.image.filter === 'contrast') {
        ctx.filter = 'contrast(140%) saturate(110%)';
      } else if (panel.image.filter === 'halftone') {
        ctx.filter = 'grayscale(100%) contrast(150%)';
      }

      ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
      ctx.restore();
    }
  }
  ctx.restore();

  // Panel border
  if (panel.border.style !== 'none' && panel.border.width > 0) {
    ctx.save();
    tracePolygonPath(ctx, panel.points);
    ctx.strokeStyle = panel.border.color;
    ctx.lineWidth = panel.border.width;
    ctx.lineJoin = 'miter';
    if (panel.border.style === 'dashed') {
      ctx.setLineDash([panel.border.width * 3, panel.border.width * 2]);
    }
    ctx.stroke();

    if (panel.border.style === 'double') {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1, panel.border.width * 0.38);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Renders a comic page at full print resolution using original asset blobs.
 */
export async function renderPageToCanvas(
  page: Page,
  assets: Asset[],
  dpi: number
): Promise<HTMLCanvasElement> {
  const targetW = Math.round(page.size.widthInches * dpi);
  const targetH = Math.round(page.size.heightInches * dpi);
  const scaleX = targetW / page.size.w;
  const scaleY = targetH / page.size.h;

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.scale(scaleX, scaleY);
  ctx.fillStyle = page.backgroundColor || '#FFFFFF';
  ctx.fillRect(0, 0, page.size.w, page.size.h);

  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const sortedPanels = [...page.panels].sort((a, b) => a.z - b.z);
  for (const panel of sortedPanels) {
    await drawPanel2D(ctx, panel, assetMap);
  }

  const sortedTexts = [...page.texts]
    .filter((t) => !t.hidden)
    .sort((a, b) => a.z - b.z);
  for (const textEl of sortedTexts) {
    drawSpeechBalloon2D(ctx, textEl);
  }

  return canvas;
}

export async function exportPageAsPng(
  page: Page,
  assets: Asset[],
  dpi: number,
  projectName: string
): Promise<void> {
  const canvas = await renderPageToCanvas(page, assets, dpi);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) throw new Error('Failed to generate PNG');

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugify(projectName)}-${slugify(page.name)}-${dpi}dpi.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportProjectAsPdf(
  project: Project,
  dpi: number
): Promise<void> {
  if (project.pages.length === 0) return;

  const first = project.pages[0];
  const pdf = new jsPDF({
    orientation:
      first.size.widthInches > first.size.heightInches ? 'landscape' : 'portrait',
    unit: 'in',
    format: [first.size.widthInches, first.size.heightInches],
  });

  for (let i = 0; i < project.pages.length; i++) {
    const page = project.pages[i];
    if (i > 0) {
      pdf.addPage(
        [page.size.widthInches, page.size.heightInches],
        page.size.widthInches > page.size.heightInches ? 'landscape' : 'portrait'
      );
    }
    const canvas = await renderPageToCanvas(page, project.assets, dpi);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    pdf.addImage(
      dataUrl,
      'JPEG',
      0,
      0,
      page.size.widthInches,
      page.size.heightInches,
      undefined,
      'FAST'
    );
  }

  pdf.save(`${slugify(project.name)}.pdf`);
}

export async function exportProjectAsZip(
  project: Project,
  activePageId?: string
): Promise<void> {
  const zip = new JSZip();
  const manifest = {
    version: 2,
    id: project.id,
    name: project.name,
    activePageId: activePageId ?? project.pages[0]?.id,
    readingDirection: project.readingDirection,
    updatedAt: project.updatedAt,
    pages: project.pages,
    assets: project.assets.map((a) => ({
      id: a.id,
      name: a.name,
      mimeType: a.mimeType,
      width: a.width,
      height: a.height,
      createdAt: a.createdAt,
      fileName: `assets/${a.id}.${mimeToExt(a.mimeType)}`,
    })),
  };

  zip.file('project.json', JSON.stringify(manifest, null, 2));
  for (const asset of project.assets) {
    zip.file(`assets/${asset.id}.${mimeToExt(asset.mimeType)}`, asset.blob);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugify(project.name)}.panelforge`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importProjectFromZip(
  file: File
): Promise<{ project: Project; activePageId?: string }> {
  const zip = await JSZip.loadAsync(file);
  const jsonFile = zip.file('project.json');
  if (!jsonFile) {
    throw new Error('Invalid PanelForge project file: missing project.json');
  }
  const raw = JSON.parse(await jsonFile.async('string')) as {
    id: string;
    name: string;
    activePageId?: string;
    readingDirection: 'ltr' | 'rtl';
    updatedAt: number;
    pages: Page[];
    assets: {
      id: string;
      name: string;
      mimeType: string;
      fileName: string;
    }[];
  };

  const assets: Asset[] = [];
  for (const meta of raw.assets ?? []) {
    const assetEntry = zip.file(meta.fileName);
    if (!assetEntry) continue;
    const blob = await assetEntry.async('blob');
    const typedBlob = new Blob([blob], { type: meta.mimeType || 'image/png' });
    const created = await createAssetFromFile(typedBlob, meta.name);
    assets.push({
      ...created,
      id: meta.id,
    });
  }

  return {
    project: {
      id: raw.id || `proj-${crypto.randomUUID()}`,
      name: raw.name || 'Imported Comic',
      pages: raw.pages,
      assets,
      readingDirection: raw.readingDirection || 'ltr',
      updatedAt: Date.now(),
    },
    activePageId: raw.activePageId,
  };
}

function mimeToExt(mime: string): string {
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('webp')) return 'webp';
  return 'png';
}

function slugify(str: string): string {
  return (
    str
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'panelforge'
  );
}
