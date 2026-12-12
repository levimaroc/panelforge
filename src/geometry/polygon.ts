import type {
  GridPresetType,
  Panel,
  Point,
  ReadingDirection,
  ShapePresetType,
} from '../types/comic';

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export function pointsHaveCurves(points: Point[]): boolean {
  return points.some((p) => p.cp1 !== undefined || p.cp2 !== undefined);
}

/**
 * Evaluates a cubic bezier curve between p0 and p1 at parameter t in [0, 1].
 */
export function evalCubicBezier(
  p0: { x: number; y: number },
  c1: { x: number; y: number },
  c2: { x: number; y: number },
  p1: { x: number; y: number },
  t: number
): { x: number; y: number } {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  const a = mt2 * mt;
  const b = 3 * mt2 * t;
  const c = 3 * mt * t2;
  const d = t2 * t;
  return {
    x: a * p0.x + b * c1.x + c * c2.x + d * p1.x,
    y: a * p0.y + b * c1.y + c * c2.y + d * p1.y,
  };
}

/**
 * Flattens Point[] (including optional cubic bezier handles) into an array of
 * simple 2D vertices.
 */
export function flattenPoints(points: Point[], curveSegments = 16): { x: number; y: number }[] {
  const n = points.length;
  if (n === 0) return [];
  if (!pointsHaveCurves(points)) {
    return points.map((p) => ({ x: p.x, y: p.y }));
  }

  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % n];
    out.push({ x: p0.x, y: p0.y });
    if (p0.cp2 || p1.cp1) {
      const c1 = p0.cp2 ?? p0;
      const c2 = p1.cp1 ?? p1;
      for (let s = 1; s < curveSegments; s++) {
        out.push(evalCubicBezier(p0, c1, c2, p1, s / curveSegments));
      }
    }
  }
  return out;
}

/**
 * Flattens Point[] into [x0, y0, x1, y1, ...] for Konva Line/clipFunc.
 */
export function pointsToFlatArray(points: Point[], curveSegments = 16): number[] {
  const verts = flattenPoints(points, curveSegments);
  const flat: number[] = new Array(verts.length * 2);
  for (let i = 0; i < verts.length; i++) {
    flat[i * 2] = verts[i].x;
    flat[i * 2 + 1] = verts[i].y;
  }
  return flat;
}

/**
 * Converts Point[] into a closed polygon-clipping ring [[x,y], ...].
 */
export function pointsToRing(points: Point[], curveSegments = 16): [number, number][] {
  const verts = flattenPoints(points, curveSegments);
  if (verts.length < 3) return [];
  const ring: [number, number][] = verts.map((v) => [v.x, v.y]);
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 1e-6) {
    ring.push([first[0], first[1]]);
  }
  return ring;
}

/**
 * Simplifies a polygon ring back into clean Point[], removing duplicate
 * closing vertices and near-collinear points.
 */
export function ringToPoints(
  ring: [number, number][],
  collinearEpsilon = 0.25
): Point[] {
  if (ring.length < 3) return [];
  // Drop closing point if identical to first
  const raw: { x: number; y: number }[] = [];
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = ring[i];
    if (raw.length > 0) {
      const prev = raw[raw.length - 1];
      if (Math.hypot(x - prev.x, y - prev.y) < 0.1) continue;
    }
    raw.push({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
  }
  if (raw.length > 1) {
    const first = raw[0];
    const last = raw[raw.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 0.2) {
      raw.pop();
    }
  }
  if (raw.length < 3) return raw.map((p) => ({ x: p.x, y: p.y }));

  // Remove collinear intermediate vertices
  const cleaned: Point[] = [];
  const n = raw.length;
  for (let i = 0; i < n; i++) {
    const prev = raw[(i - 1 + n) % n];
    const curr = raw[i];
    const next = raw[(i + 1) % n];
    const d = distToSegment(curr.x, curr.y, prev.x, prev.y, next.x, next.y);
    if (d > collinearEpsilon) {
      cleaned.push({ x: curr.x, y: curr.y });
    }
  }
  return cleaned.length >= 3 ? cleaned : raw.map((p) => ({ x: p.x, y: p.y }));
}

export function getBBox(points: { x: number; y: number }[]): BBox {
  if (points.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0, cx: 0, cy: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

export function getPointsBBox(points: Point[]): BBox {
  return getBBox(flattenPoints(points, 12));
}

export function signedArea(points: { x: number; y: number }[]): number {
  let sum = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    sum += p1.x * p2.y - p2.x * p1.y;
  }
  return sum / 2;
}

export function polygonArea(points: Point[]): number {
  return Math.abs(signedArea(flattenPoints(points, 12)));
}

export function isPointInPolygon(px: number, py: number, points: Point[]): boolean {
  const verts = flattenPoints(points, 12);
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const xi = verts[i].x;
    const yi = verts[i].y;
    const xj = verts[j].x;
    const yj = verts[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-10) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  const projX = ax + t * vx;
  const projY = ay + t * vy;
  return Math.hypot(px - projX, py - projY);
}

export function projectPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { x: number; y: number; t: number; dist: number } {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-10) {
    return { x: ax, y: ay, t: 0, dist: Math.hypot(px - ax, py - ay) };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  const x = ax + t * vx;
  const y = ay + t * vy;
  return { x, y, t, dist: Math.hypot(px - x, py - y) };
}

export function findClosestEdge(
  px: number,
  py: number,
  points: Point[],
  maxDist = 14
): { edgeIndex: number; point: { x: number; y: number }; distance: number } | null {
  const n = points.length;
  if (n < 2) return null;
  let bestIdx = -1;
  let bestDist = maxDist;
  let bestPt = { x: px, y: py };

  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const proj = projectPointOnSegment(px, py, a.x, a.y, b.x, b.y);
    if (proj.dist < bestDist) {
      bestDist = proj.dist;
      bestIdx = i;
      bestPt = { x: Math.round(proj.x * 10) / 10, y: Math.round(proj.y * 10) / 10 };
    }
  }
  return bestIdx >= 0 ? { edgeIndex: bestIdx, point: bestPt, distance: bestDist } : null;
}

export function translatePoints(points: Point[], dx: number, dy: number): Point[] {
  return points.map((p) => ({
    x: p.x + dx,
    y: p.y + dy,
    cp1: p.cp1 ? { x: p.cp1.x + dx, y: p.cp1.y + dy } : undefined,
    cp2: p.cp2 ? { x: p.cp2.x + dx, y: p.cp2.y + dy } : undefined,
  }));
}

export function scalePointsAround(
  points: Point[],
  originX: number,
  originY: number,
  sx: number,
  sy: number
): Point[] {
  return points.map((p) => ({
    x: originX + (p.x - originX) * sx,
    y: originY + (p.y - originY) * sy,
    cp1: p.cp1
      ? {
          x: originX + (p.cp1.x - originX) * sx,
          y: originY + (p.cp1.y - originY) * sy,
        }
      : undefined,
    cp2: p.cp2
      ? {
          x: originX + (p.cp2.x - originX) * sx,
          y: originY + (p.cp2.y - originY) * sy,
        }
      : undefined,
  }));
}

export function createShapePreset(
  type: ShapePresetType,
  cx: number,
  cy: number,
  w: number,
  h: number
): Point[] {
  const hw = w / 2;
  const hh = h / 2;
  switch (type) {
    case 'rect':
      return [
        { x: cx - hw, y: cy - hh },
        { x: cx + hw, y: cy - hh },
        { x: cx + hw, y: cy + hh },
        { x: cx - hw, y: cy + hh },
      ];
    case 'parallelogram': {
      const skew = w * 0.16;
      return [
        { x: cx - hw + skew, y: cy - hh },
        { x: cx + hw, y: cy - hh },
        { x: cx + hw - skew, y: cy + hh },
        { x: cx - hw, y: cy + hh },
      ];
    }
    case 'triangle':
      return [
        { x: cx, y: cy - hh },
        { x: cx + hw, y: cy + hh },
        { x: cx - hw, y: cy + hh },
      ];
    case 'trapezoid': {
      const inset = w * 0.18;
      return [
        { x: cx - hw + inset, y: cy - hh },
        { x: cx + hw - inset, y: cy - hh },
        { x: cx + hw, y: cy + hh },
        { x: cx - hw, y: cy + hh },
      ];
    }
    case 'ellipse': {
      const k = 0.5522847498;
      const kx = hw * k;
      const ky = hh * k;
      return [
        {
          x: cx,
          y: cy - hh,
          cp1: { x: cx - kx, y: cy - hh },
          cp2: { x: cx + kx, y: cy - hh },
        },
        {
          x: cx + hw,
          y: cy,
          cp1: { x: cx + hw, y: cy - ky },
          cp2: { x: cx + hw, y: cy + ky },
        },
        {
          x: cx,
          y: cy + hh,
          cp1: { x: cx + kx, y: cy + hh },
          cp2: { x: cx - kx, y: cy + hh },
        },
        {
          x: cx - hw,
          y: cy,
          cp1: { x: cx - hw, y: cy + ky },
          cp2: { x: cx - hw, y: cy - ky },
        },
      ];
    }
    case 'hexagon': {
      const pts: Point[] = [];
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 2;
        pts.push({
          x: Math.round((cx + hw * Math.cos(angle)) * 10) / 10,
          y: Math.round((cy + hh * Math.sin(angle)) * 10) / 10,
        });
      }
      return pts;
    }
  }
}

function rectPoints(x: number, y: number, w: number, h: number): Point[] {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
}

export function mirrorPointsHorizontally(points: Point[], pageW: number): Point[] {
  return points.map((p) => ({
    x: Math.round((pageW - p.x) * 10) / 10,
    y: p.y,
    cp1: p.cp1
      ? { x: Math.round((pageW - p.cp1.x) * 10) / 10, y: p.cp1.y }
      : undefined,
    cp2: p.cp2
      ? { x: Math.round((pageW - p.cp2.x) * 10) / 10, y: p.cp2.y }
      : undefined,
  }));
}

/**
 * Helper to split a rectangular region vertically with a slanted cut line
 * from (topX, y) to (botX, y + h), leaving an exact parallel gutter gap `g`.
 */
function slantSplitVertical(
  x: number,
  y: number,
  w: number,
  h: number,
  topSplitX: number,
  botSplitX: number,
  g: number
): [Point[], Point[]] {
  const dx = botSplitX - topSplitX;
  const dy = h || 1;
  const len = Math.hypot(dx, dy) || 1;
  const halfG = (g / 2) * (len / dy);

  const left: Point[] = [
    { x, y },
    { x: topSplitX - halfG, y },
    { x: botSplitX - halfG, y: y + h },
    { x, y: y + h },
  ];
  const right: Point[] = [
    { x: topSplitX + halfG, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x: botSplitX + halfG, y: y + h },
  ];
  return [left, right];
}

/**
 * Helper to split a rectangular region horizontally with a slanted cut line
 * from (x, leftY) to (x + w, rightY), leaving an exact parallel gutter gap `g`.
 */
function slantSplitHorizontal(
  x: number,
  y: number,
  w: number,
  h: number,
  leftSplitY: number,
  rightSplitY: number,
  g: number
): [Point[], Point[]] {
  const dx = w || 1;
  const dy = rightSplitY - leftSplitY;
  const len = Math.hypot(dx, dy) || 1;
  const halfG = (g / 2) * (len / dx);

  const top: Point[] = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: rightSplitY - halfG },
    { x, y: leftSplitY - halfG },
  ];
  const bottom: Point[] = [
    { x, y: leftSplitY + halfG },
    { x: x + w, y: rightSplitY + halfG },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
  return [top, bottom];
}

/**
 * Generates polygon panels for 20 authentic manga & comic paneling layouts
 * inside the page content bounds (plus bleed-to-edge support for Tachikiri).
 */
export function createGridPreset(
  preset: GridPresetType,
  x: number,
  y: number,
  w: number,
  h: number,
  gutter: number,
  pageSize?: { w: number; h: number; bleed: number }
): Point[][] {
  const g = Math.max(0, gutter);

  switch (preset) {
    case '2x2': {
      const pw = (w - g) / 2;
      const ph = (h - g) / 2;
      return [
        rectPoints(x, y, pw, ph),
        rectPoints(x + pw + g, y, pw, ph),
        rectPoints(x, y + ph + g, pw, ph),
        rectPoints(x + pw + g, y + ph + g, pw, ph),
      ];
    }

    case '3-row': {
      const h1 = (h - 2 * g) * 0.3;
      const h2 = (h - 2 * g) * 0.38;
      const h3 = h - 2 * g - h1 - h2;
      return [
        rectPoints(x, y, w, h1),
        rectPoints(x, y + h1 + g, w, h2),
        rectPoints(x, y + h1 + g + h2 + g, w, h3),
      ];
    }

    case '3x2': {
      const pw = (w - g) / 2;
      const ph = (h - 2 * g) / 3;
      const out: Point[][] = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 2; c++) {
          out.push(rectPoints(x + c * (pw + g), y + r * (ph + g), pw, ph));
        }
      }
      return out;
    }

    case 'watchmen-9': {
      const pw = (w - 2 * g) / 3;
      const ph = (h - 2 * g) / 3;
      const out: Point[][] = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          out.push(rectPoints(x + c * (pw + g), y + r * (ph + g), pw, ph));
        }
      }
      return out;
    }

    case 'yonkoma': {
      // Classic centered 4-koma vertical strip (58% width centered)
      const stripW = Math.min(w * 0.62, w);
      const sx = x + (w - stripW) / 2;
      const fh = (h - 3 * g) / 4;
      return [
        rectPoints(sx, y, stripW, fh),
        rectPoints(sx, y + fh + g, stripW, fh),
        rectPoints(sx, y + 2 * (fh + g), stripW, fh),
        rectPoints(sx, y + 3 * (fh + g), stripW, fh),
      ];
    }

    case 'kishotenketsu': {
      // 4-beat narrative: Ki (top establish), Sho (2 mid beats), Ten (tilted twist), Ketsu (deep base)
      const r1 = (h - 3 * g) * 0.24;
      const r2 = (h - 3 * g) * 0.2;
      const r34 = h - 3 * g - r1 - r2;
      const y2 = y + r1 + g;
      const y3 = y2 + r2 + g;
      const pw = (w - g) / 2;
      const [ten, ketsu] = slantSplitHorizontal(
        x,
        y3,
        w,
        r34,
        y3 + r34 * 0.44,
        y3 + r34 * 0.34,
        g
      );
      return [
        rectPoints(x, y, w, r1),
        rectPoints(x, y2, pw, r2),
        rectPoints(x + pw + g, y2, pw, r2),
        ten,
        ketsu,
      ];
    }

    case 'manga-5': {
      const r1 = (h - 2 * g) * 0.28;
      const r2 = (h - 2 * g) * 0.38;
      const r3 = h - 2 * g - r1 - r2;
      const y2 = y + r1 + g;
      const y3 = y2 + r2 + g;
      const [mLeft, mRight] = slantSplitVertical(
        x,
        y2,
        w,
        r2,
        x + w * 0.54,
        x + w * 0.46,
        g
      );
      const botSplit = w * 0.62 - g / 2;
      return [
        rectPoints(x, y, w, r1),
        mLeft,
        mRight,
        rectPoints(x, y3, botSplit, r3),
        rectPoints(x + botSplit + g, y3, w - botSplit - g, r3),
      ];
    }

    case 'manga-6-zflow': {
      // Staggered horizontal ratios across 3 rows so vertical gutters never align
      const r1 = (h - 2 * g) * 0.3;
      const r2 = (h - 2 * g) * 0.36;
      const r3 = h - 2 * g - r1 - r2;
      const y2 = y + r1 + g;
      const y3 = y2 + r2 + g;

      const w1a = (w - g) * 0.64;
      const w1b = w - g - w1a;
      const w2a = (w - g) * 0.34;
      const w2b = w - g - w2a;
      const w3a = (w - g) * 0.52;
      const w3b = w - g - w3a;

      return [
        rectPoints(x, y, w1a, r1),
        rectPoints(x + w1a + g, y, w1b, r1),
        rectPoints(x, y2, w2a, r2),
        rectPoints(x + w2a + g, y2, w2b, r2),
        rectPoints(x, y3, w3a, r3),
        rectPoints(x + w3a + g, y3, w3b, r3),
      ];
    }

    case 'shonen-climax': {
      // Dramatic upper diagonal hero impact + lower 3-cut reaction wedges
      const topH = h * 0.56;
      const [heroTop, sideReaction] = slantSplitVertical(
        x,
        y,
        w,
        topH,
        x + w * 0.72,
        x + w * 0.56,
        g
      );
      const botY = y + topH + g;
      const botH = h - topH - g;
      const [b1, b23] = slantSplitVertical(
        x,
        botY,
        w,
        botH,
        x + w * 0.34,
        x + w * 0.42,
        g
      );
      const b23X = Math.max(b23[0].x, b23[3].x);
      const b23W = x + w - b23X;
      const midSplitY = botY + botH * 0.48;
      const [b2, b3] = slantSplitHorizontal(
        b23[0].x,
        botY,
        w - (b23[0].x - x),
        botH,
        midSplitY - botH * 0.04,
        midSplitY + botH * 0.04,
        g
      );
      void b23W;
      // Keep top-left of b2 aligned to slanted edge of b1
      b2[0] = b23[0];
      b2[3] = {
        x: (b23[0].x + b23[3].x) / 2,
        y: b2[3].y,
      };
      b3[0] = {
        x: (b23[0].x + b23[3].x) / 2,
        y: b3[0].y,
      };
      b3[3] = b23[3];

      return [heroTop, sideReaction, b1, b2, b3];
    }

    case 'shojo-emotional': {
      // Airy asymmetric vertical + wide breathing room + floating close-up inset
      const topH = (h - 2 * g) * 0.44;
      const midH = (h - 2 * g) * 0.28;
      const botH = h - 2 * g - topH - midH;
      const y2 = y + topH + g;
      const y3 = y2 + midH + g;

      const leftTallW = (w - g) * 0.38;
      const rightOpenW = w - g - leftTallW;

      return [
        rectPoints(x, y, leftTallW, topH + g + midH),
        rectPoints(x + leftTallW + g, y, rightOpenW, topH),
        rectPoints(x + leftTallW + g, y2, rightOpenW, midH),
        rectPoints(x, y3, w, botH),
        // Floating overlapping inset panel near center-right
        rectPoints(
          x + leftTallW - w * 0.14,
          y2 - topH * 0.24,
          w * 0.3,
          h * 0.16
        ),
      ];
    }

    case 'tachikiri-bleed': {
      // Full-bleed edge-breaking hero panel + 2 crisp inset reaction frames at bottom
      const fullX = 0;
      const fullY = 0;
      const fullW = pageSize ? pageSize.w : x * 2 + w;
      const fullH = pageSize ? pageSize.h : y * 2 + h;

      const stripH = h * 0.22;
      const stripY = y + h - stripH;
      const leftW = (w - g) * 0.42;
      const rightW = w - g - leftW;

      return [
        rectPoints(fullX, fullY, fullW, fullH),
        rectPoints(x, stripY, leftW, stripH),
        rectPoints(x + leftW + g, stripY, rightW, stripH),
      ];
    }

    case 'modern-6': {
      // Classic modern American 3-tier: 2 top / 3 middle / 1 wide bottom climax
      const r1 = (h - 2 * g) * 0.32;
      const r2 = (h - 2 * g) * 0.36;
      const r3 = h - 2 * g - r1 - r2;
      const y2 = y + r1 + g;
      const y3 = y2 + r2 + g;

      const topW1 = (w - g) * 0.44;
      const topW2 = w - g - topW1;
      const midW = (w - 2 * g) / 3;

      return [
        rectPoints(x, y, topW1, r1),
        rectPoints(x + topW1 + g, y, topW2, r1),
        rectPoints(x, y2, midW, r2),
        rectPoints(x + midW + g, y2, midW, r2),
        rectPoints(x + 2 * (midW + g), y2, midW, r2),
        rectPoints(x, y3, w, r3),
      ];
    }

    case 'widescreen-4': {
      const rowH = (h - 3 * g) / 4;
      return [
        rectPoints(x, y, w, rowH),
        rectPoints(x, y + rowH + g, w, rowH),
        rectPoints(x, y + 2 * (rowH + g), w, rowH),
        rectPoints(x, y + 3 * (rowH + g), w, rowH),
      ];
    }

    case 'half-splash-top': {
      const topH = (h - g) * 0.54;
      const botH = h - g - topH;
      const botY = y + topH + g;
      const colW = (w - 2 * g) / 3;
      return [
        rectPoints(x, y, w, topH),
        rectPoints(x, botY, colW, botH),
        rectPoints(x + colW + g, botY, colW, botH),
        rectPoints(x + 2 * (colW + g), botY, colW, botH),
      ];
    }

    case 'splash-inset': {
      const insetW = w * 0.36;
      const insetH = h * 0.28;
      const insetPad = Math.max(24, g * 1.5);
      return [
        rectPoints(x, y, w, h),
        rectPoints(
          x + w - insetW - insetPad,
          y + h - insetH - insetPad,
          insetW,
          insetH
        ),
      ];
    }

    case 'cliffhanger-turn': {
      // 3 rapid small panels on top + left column beat + massive bottom-right page-turn reveal
      const topH = (h - g) * 0.28;
      const botH = h - g - topH;
      const botY = y + topH + g;
      const topColW = (w - 2 * g) / 3;
      const leftColW = (w - g) * 0.34;
      const revealW = w - g - leftColW;

      return [
        rectPoints(x, y, topColW, topH),
        rectPoints(x + topColW + g, y, topColW, topH),
        rectPoints(x + 2 * (topColW + g), y, topColW, topH),
        rectPoints(x, botY, leftColW, (botH - g) / 2),
        rectPoints(x, botY + (botH - g) / 2 + g, leftColW, (botH - g) / 2),
        rectPoints(x + leftColW + g, botY, revealW, botH),
      ];
    }

    case 'diagonal-slash': {
      // Three dynamic parallel slanted panels across the full page
      const [p1, rest] = slantSplitHorizontal(
        x,
        y,
        w,
        h,
        y + h * 0.38,
        y + h * 0.24,
        g
      );
      const dy2 = h * 0.36;
      const dx = w || 1;
      const dySlant = -h * 0.14;
      const halfG = (g / 2) * (Math.hypot(dx, dySlant) / dx);
      const y2L = y + h * 0.74;
      const y2R = y + h * 0.6;
      void dy2;
      const p2: Point[] = [
        rest[0],
        rest[1],
        { x: x + w, y: y2R - halfG },
        { x, y: y2L - halfG },
      ];
      const p3: Point[] = [
        { x, y: y2L + halfG },
        { x: x + w, y: y2R + halfG },
        rest[2],
        rest[3],
      ];
      return [p1, p2, p3];
    }

    case 'shatter-impact': {
      // Center diamond impact burst + 4 surrounding trapezoidal wedges
      const cx = x + w / 2;
      const cy = y + h / 2;
      const rx = w * 0.26;
      const ry = h * 0.22;
      const gap = Math.max(g * 0.9, 8);

      const centerDiamond: Point[] = [
        { x: cx, y: cy - ry },
        { x: cx + rx, y: cy },
        { x: cx, y: cy + ry },
        { x: cx - rx, y: cy },
      ];

      const topLeft: Point[] = [
        { x, y },
        { x: cx - gap / 2, y },
        { x: cx - gap / 2, y: cy - ry - gap },
        { x: cx - rx - gap, y: cy - gap / 2 },
        { x, y: cy - gap / 2 },
      ];
      const topRight: Point[] = [
        { x: cx + gap / 2, y },
        { x: x + w, y },
        { x: x + w, y: cy - gap / 2 },
        { x: cx + rx + gap, y: cy - gap / 2 },
        { x: cx + gap / 2, y: cy - ry - gap },
      ];
      const botLeft: Point[] = [
        { x, y: cy + gap / 2 },
        { x: cx - rx - gap, y: cy + gap / 2 },
        { x: cx - gap / 2, y: cy + ry + gap },
        { x: cx - gap / 2, y: y + h },
        { x, y: y + h },
      ];
      const botRight: Point[] = [
        { x: cx + rx + gap, y: cy + gap / 2 },
        { x: x + w, y: cy + gap / 2 },
        { x: x + w, y: y + h },
        { x: cx + gap / 2, y: y + h },
        { x: cx + gap / 2, y: cy + ry + gap },
      ];

      return [topLeft, topRight, centerDiamond, botLeft, botRight];
    }

    case 'triptych-vertical': {
      const colW = (w - 2 * g) / 3;
      return [
        rectPoints(x, y, colW, h),
        rectPoints(x + colW + g, y, colW, h),
        rectPoints(x + 2 * (colW + g), y, colW, h),
      ];
    }

    case 'staircase-cascade': {
      // Wide background establisher + 3 stepped descending montage frames
      const stepW = w * 0.36;
      const stepH = h * 0.24;
      const inset = Math.max(18, g * 1.2);
      return [
        rectPoints(x, y, w, h),
        rectPoints(x + inset, y + inset, stepW, stepH),
        rectPoints(
          x + (w - stepW) / 2,
          y + (h - stepH) / 2,
          stepW,
          stepH
        ),
        rectPoints(
          x + w - stepW - inset,
          y + h - stepH - inset,
          stepW,
          stepH
        ),
      ];
    }
  }
}

/**
 * Sorts panels in reading order (top-to-bottom bands, then left-to-right or right-to-left).
 */
export function sortPanelsReadingOrder(
  panels: Panel[],
  direction: ReadingDirection = 'ltr'
): Panel[] {
  const withBox = panels.map((panel) => ({
    panel,
    box: getPointsBBox(panel.points),
  }));

  withBox.sort((a, b) => {
    const rowTolerance = Math.min(a.box.height, b.box.height) * 0.45;
    if (Math.abs(a.box.minY - b.box.minY) > rowTolerance) {
      return a.box.minY - b.box.minY;
    }
    return direction === 'ltr'
      ? a.box.minX - b.box.minX
      : b.box.minX - a.box.minX;
  });

  return withBox.map((item) => item.panel);
}

/**
 * Finds edges between two panels that face each other across a gutter,
 * allowing shared-edge dragging so neighbors resize together.
 */
export interface SharedEdgeNeighbor {
  panelId: string;
  vertexIndexA: number;
  vertexIndexB: number;
  normalX: number;
  normalY: number;
}

export function findFacingNeighborEdges(
  sourcePanel: Panel,
  edgeIndex: number,
  allPanels: Panel[],
  maxGutterDist = 48
): SharedEdgeNeighbor[] {
  const pts = sourcePanel.points;
  const n = pts.length;
  if (n < 2) return [];
  const a = pts[edgeIndex];
  const b = pts[(edgeIndex + 1) % n];
  const edx = b.x - a.x;
  const edy = b.y - a.y;
  const elen = Math.hypot(edx, edy);
  if (elen < 4) return [];
  const ux = edx / elen;
  const uy = edy / elen;

  const midX = (a.x + b.x) / 2;
  const midY = (a.y + b.y) / 2;

  const neighbors: SharedEdgeNeighbor[] = [];
  for (const other of allPanels) {
    if (other.id === sourcePanel.id || other.locked || other.hidden) continue;
    const opts = other.points;
    const on = opts.length;
    for (let j = 0; j < on; j++) {
      const oa = opts[j];
      const ob = opts[(j + 1) % on];
      const odx = ob.x - oa.x;
      const ody = ob.y - oa.y;
      const olen = Math.hypot(odx, ody);
      if (olen < 4) continue;
      const oux = odx / olen;
      const ouy = ody / olen;
      // Parallel check (dot product near +1 or -1)
      const dot = Math.abs(ux * oux + uy * ouy);
      if (dot < 0.97) continue;

      const omidX = (oa.x + ob.x) / 2;
      const omidY = (oa.y + ob.y) / 2;
      // Perpendicular distance between parallel lines
      const perpDist = Math.abs((omidX - a.x) * -uy + (omidY - a.y) * ux);
      if (perpDist > maxGutterDist) continue;

      // Check projection overlap along the edge direction
      const projA1 = 0;
      const projB1 = elen;
      const projA2 = (oa.x - a.x) * ux + (oa.y - a.y) * uy;
      const projB2 = (ob.x - a.x) * ux + (ob.y - a.y) * uy;
      const min2 = Math.min(projA2, projB2);
      const max2 = Math.max(projA2, projB2);
      const overlap = Math.min(projB1, max2) - Math.max(projA1, min2);
      if (overlap > Math.min(elen, olen) * 0.35) {
        // Also ensure edges are close in midpoint distance
        if (Math.hypot(omidX - midX, omidY - midY) < Math.max(elen, olen) + maxGutterDist) {
          neighbors.push({
            panelId: other.id,
            vertexIndexA: j,
            vertexIndexB: (j + 1) % on,
            normalX: -uy,
            normalY: ux,
          });
        }
      }
    }
  }
  return neighbors;
}
