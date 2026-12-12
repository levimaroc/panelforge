import type { Page, Panel, Point, SnapGuide } from '../types/comic';
import { getPointsBBox } from './polygon';

export interface SnapResult {
  x: number;
  y: number;
  guides: SnapGuide[];
}

/**
 * Snaps a single point (e.g. vertex drag, pen point, slice endpoint) to:
 * - Page margins & center lines
 * - Other panels' vertices and bounding edges
 * - Grid intervals (optional)
 */
export function snapPoint(
  x: number,
  y: number,
  page: Page,
  options: {
    enabled: boolean;
    gridSize?: number;
    excludePanelId?: string;
    threshold?: number;
  }
): SnapResult {
  if (!options.enabled) {
    return { x, y, guides: [] };
  }

  const threshold = options.threshold ?? 8;
  const gridSize = options.gridSize ?? 20;
  const { w, h } = page.size;
  const m = page.margin;

  const vCandidates: number[] = [0, m, w / 2, w - m, w];
  const hCandidates: number[] = [0, m, h / 2, h - m, h];

  for (const panel of page.panels) {
    if (panel.id === options.excludePanelId || panel.hidden) continue;
    const box = getPointsBBox(panel.points);
    vCandidates.push(box.minX, box.cx, box.maxX);
    hCandidates.push(box.minY, box.cy, box.maxY);
    for (const pt of panel.points) {
      vCandidates.push(pt.x);
      hCandidates.push(pt.y);
    }
  }

  let bestX = x;
  let bestDx = threshold;
  let matchedV: number | null = null;

  for (const cx of vCandidates) {
    const d = Math.abs(x - cx);
    if (d < bestDx) {
      bestDx = d;
      bestX = cx;
      matchedV = cx;
    }
  }

  let bestY = y;
  let bestDy = threshold;
  let matchedH: number | null = null;

  for (const cy of hCandidates) {
    const d = Math.abs(y - cy);
    if (d < bestDy) {
      bestDy = d;
      bestY = cy;
      matchedH = cy;
    }
  }

  // Fallback to grid snap if no structural guide matched
  if (matchedV === null) {
    const gx = Math.round(x / gridSize) * gridSize;
    if (Math.abs(x - gx) < threshold * 0.65) {
      bestX = gx;
    }
  }
  if (matchedH === null) {
    const gy = Math.round(y / gridSize) * gridSize;
    if (Math.abs(y - gy) < threshold * 0.65) {
      bestY = gy;
    }
  }

  const guides: SnapGuide[] = [];
  if (matchedV !== null) {
    guides.push({ orientation: 'v', position: matchedV, start: 0, end: h });
  }
  if (matchedH !== null) {
    guides.push({ orientation: 'h', position: matchedH, start: 0, end: w });
  }

  return { x: bestX, y: bestY, guides };
}

/**
 * Snaps a dragged panel's bounding box (minX, cx, maxX / minY, cy, maxY) to
 * margins, centerlines, and other panels, returning the adjusted (dx, dy) delta.
 */
export function snapPanelDelta(
  panel: Panel,
  rawDx: number,
  rawDy: number,
  page: Page,
  enabled: boolean,
  threshold = 8
): { dx: number; dy: number; guides: SnapGuide[] } {
  if (!enabled) {
    return { dx: rawDx, dy: rawDy, guides: [] };
  }

  const box = getPointsBBox(panel.points);
  const { w, h } = page.size;
  const m = page.margin;

  const vTargets = [m, w / 2, w - m];
  const hTargets = [m, h / 2, h - m];

  for (const other of page.panels) {
    if (other.id === panel.id || other.hidden) continue;
    const ob = getPointsBBox(other.points);
    vTargets.push(ob.minX, ob.cx, ob.maxX);
    hTargets.push(ob.minY, ob.cy, ob.maxY);
  }

  const xPoints = [box.minX + rawDx, box.cx + rawDx, box.maxX + rawDx];
  const yPoints = [box.minY + rawDy, box.cy + rawDy, box.maxY + rawDy];

  let bestAdjustX = 0;
  let bestDistX = threshold;
  let matchedV: number | null = null;

  for (const xp of xPoints) {
    for (const target of vTargets) {
      const d = Math.abs(xp - target);
      if (d < bestDistX) {
        bestDistX = d;
        bestAdjustX = target - xp;
        matchedV = target;
      }
    }
  }

  let bestAdjustY = 0;
  let bestDistY = threshold;
  let matchedH: number | null = null;

  for (const yp of yPoints) {
    for (const target of hTargets) {
      const d = Math.abs(yp - target);
      if (d < bestDistY) {
        bestDistY = d;
        bestAdjustY = target - yp;
        matchedH = target;
      }
    }
  }

  const guides: SnapGuide[] = [];
  if (matchedV !== null) {
    guides.push({ orientation: 'v', position: matchedV, start: 0, end: h });
  }
  if (matchedH !== null) {
    guides.push({ orientation: 'h', position: matchedH, start: 0, end: w });
  }

  return {
    dx: rawDx + bestAdjustX,
    dy: rawDy + bestAdjustY,
    guides,
  };
}

/**
 * Snaps a vector endpoint (from anchor to target) to the nearest 15-degree angle increment.
 */
export function snapAngle15(
  anchor: { x: number; y: number },
  target: { x: number; y: number }
): Point {
  const dx = target.x - anchor.x;
  const dy = target.y - anchor.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return { x: target.x, y: target.y };
  const angle = Math.atan2(dy, dx);
  const step = Math.PI / 12; // 15 degrees
  const snappedAngle = Math.round(angle / step) * step;
  return {
    x: Math.round((anchor.x + Math.cos(snappedAngle) * dist) * 10) / 10,
    y: Math.round((anchor.y + Math.sin(snappedAngle) * dist) * 10) / 10,
  };
}
