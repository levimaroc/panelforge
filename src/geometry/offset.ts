import type { Panel, Point } from '../types/comic';
import { flattenPoints, polygonArea, signedArea } from './polygon';

/**
 * Computes line-line intersection of two lines defined by (p1 -> p2) and (p3 -> p4).
 */
function intersectLines(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  p4: { x: number; y: number }
): { x: number; y: number } | null {
  const a1 = p2.y - p1.y;
  const b1 = p1.x - p2.x;
  const c1 = a1 * p1.x + b1 * p1.y;

  const a2 = p4.y - p3.y;
  const b2 = p3.x - p4.x;
  const c2 = a2 * p3.x + b2 * p3.y;

  const det = a1 * b2 - a2 * b1;
  if (Math.abs(det) < 1e-6) return null;
  return {
    x: (b2 * c1 - b1 * c2) / det,
    y: (a1 * c2 - a2 * c1) / det,
  };
}

/**
 * Offsets a polygon outward (delta > 0) or inward (delta < 0) by shifting each
 * edge along its outward unit normal and intersecting adjacent shifted edges.
 */
export function offsetPolygon(points: Point[], delta: number): Point[] {
  if (Math.abs(delta) < 1e-4) return points;
  const verts = flattenPoints(points, 12);
  const n = verts.length;
  if (n < 3) return points;

  // Determine winding: in screen coords (Y down), positive signedArea = CW
  const cw = signedArea(verts) >= 0;

  // Build shifted edges
  const shiftedEdges: { a: { x: number; y: number }; b: { x: number; y: number } }[] = [];
  for (let i = 0; i < n; i++) {
    const p1 = verts[i];
    const p2 = verts[(i + 1) % n];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    // Outward normal for CW in Y-down screen space is (dy/len, -dx/len)
    const nx = cw ? dy / len : -dy / len;
    const ny = cw ? -dx / len : dx / len;
    shiftedEdges.push({
      a: { x: p1.x + nx * delta, y: p1.y + ny * delta },
      b: { x: p2.x + nx * delta, y: p2.y + ny * delta },
    });
  }

  const out: Point[] = [];
  const miterLimit = Math.abs(delta) * 4 + 20;
  for (let i = 0; i < n; i++) {
    const prevEdge = shiftedEdges[(i - 1 + n) % n];
    const currEdge = shiftedEdges[i];
    const inter = intersectLines(prevEdge.a, prevEdge.b, currEdge.a, currEdge.b);
    const orig = verts[i];
    if (inter && Math.hypot(inter.x - orig.x, inter.y - orig.y) <= miterLimit) {
      out.push({
        x: Math.round(inter.x * 100) / 100,
        y: Math.round(inter.y * 100) / 100,
      });
    } else {
      out.push({
        x: Math.round(currEdge.a.x * 100) / 100,
        y: Math.round(currEdge.a.y * 100) / 100,
      });
    }
  }

  return out;
}

/**
 * Adjusts interior panel edges when the global page gutter changes from oldGutter
 * to newGutter, keeping edges pinned to the page outer margin untouched.
 */
export function applyGutterToPanels(
  panels: Panel[],
  pageW: number,
  pageH: number,
  margin: number,
  oldGutter: number,
  newGutter: number
): Panel[] {
  const halfDelta = (newGutter - oldGutter) / 2;
  if (Math.abs(halfDelta) < 1e-4) return panels;

  const marginTol = 4;
  const minX = margin;
  const minY = margin;
  const maxX = pageW - margin;
  const maxY = pageH - margin;

  return panels.map((panel) => {
    if (panel.locked) return panel;
    const verts = flattenPoints(panel.points, 12);
    const n = verts.length;
    if (n < 3) return panel;

    const cw = signedArea(verts) >= 0;
    const shiftedEdges: { a: { x: number; y: number }; b: { x: number; y: number } }[] = [];

    for (let i = 0; i < n; i++) {
      const p1 = verts[i];
      const p2 = verts[(i + 1) % n];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = cw ? dy / len : -dy / len;
      const ny = cw ? -dx / len : dx / len;

      // Pin edges lying right on the outer page margin
      const onLeftMargin = Math.abs(p1.x - minX) < marginTol && Math.abs(p2.x - minX) < marginTol;
      const onRightMargin = Math.abs(p1.x - maxX) < marginTol && Math.abs(p2.x - maxX) < marginTol;
      const onTopMargin = Math.abs(p1.y - minY) < marginTol && Math.abs(p2.y - minY) < marginTol;
      const onBottomMargin = Math.abs(p1.y - maxY) < marginTol && Math.abs(p2.y - maxY) < marginTol;

      const edgeDelta =
        onLeftMargin || onRightMargin || onTopMargin || onBottomMargin
          ? 0
          : -halfDelta;

      shiftedEdges.push({
        a: { x: p1.x + nx * edgeDelta, y: p1.y + ny * edgeDelta },
        b: { x: p2.x + nx * edgeDelta, y: p2.y + ny * edgeDelta },
      });
    }

    const nextPts: Point[] = [];
    for (let i = 0; i < n; i++) {
      const prevEdge = shiftedEdges[(i - 1 + n) % n];
      const currEdge = shiftedEdges[i];
      const inter = intersectLines(prevEdge.a, prevEdge.b, currEdge.a, currEdge.b);
      if (inter) {
        nextPts.push({
          x: Math.round(inter.x * 100) / 100,
          y: Math.round(inter.y * 100) / 100,
        });
      } else {
        nextPts.push({
          x: Math.round(currEdge.a.x * 100) / 100,
          y: Math.round(currEdge.a.y * 100) / 100,
        });
      }
    }

    // Prevent panel inversion or collapse
    if (polygonArea(nextPts) < 400) {
      return panel;
    }

    return {
      ...panel,
      points: nextPts,
    };
  });
}
