import polygonClipping, { type Polygon } from 'polygon-clipping';
import type { Point } from '../types/comic';
import {
  getPointsBBox,
  pointsToRing,
  ringToPoints,
  signedArea,
} from './polygon';

/**
 * Slices a polygon using a line segment [lineStart, lineEnd] and applies an
 * automatic gutter gap centered on the cut line.
 *
 * Handles:
 * - Line misses panel -> returns null
 * - Line touches only a single vertex or edge -> returns null
 * - Diagonal cuts -> exact parallel gutter gap along cut normal
 * - Non-convex shapes -> splits via polygon-clipping and preserves all valid pieces
 */
export function slicePolygon(
  points: Point[],
  lineStart: { x: number; y: number },
  lineEnd: { x: number; y: number },
  gutter: number
): Point[][] | null {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  const segLen = Math.hypot(dx, dy);
  if (segLen < 4) return null;

  const ring = pointsToRing(points, 18);
  if (ring.length < 4) return null;
  const subject: Polygon = [ring];

  const ux = dx / segLen;
  const uy = dy / segLen;
  // Unit normal perpendicular to slice line
  const nx = -uy;
  const ny = ux;

  // 1. Check whether the finite dragged segment actually crosses the polygon interior
  // (Prevents slicing panels far away on the infinite line or grazing a single vertex)
  const hitHalfWidth = 0.75;
  const hitRect: Polygon = [
    [
      [lineStart.x + nx * hitHalfWidth, lineStart.y + ny * hitHalfWidth],
      [lineEnd.x + nx * hitHalfWidth, lineEnd.y + ny * hitHalfWidth],
      [lineEnd.x - nx * hitHalfWidth, lineEnd.y - ny * hitHalfWidth],
      [lineStart.x - nx * hitHalfWidth, lineStart.y - ny * hitHalfWidth],
      [lineStart.x + nx * hitHalfWidth, lineStart.y + ny * hitHalfWidth],
    ],
  ];

  const segOverlap = polygonClipping.intersection(subject, hitRect);
  let overlapArea = 0;
  for (const poly of segOverlap) {
    if (poly.length > 0) {
      overlapArea += Math.abs(
        signedArea(poly[0].map(([x, y]) => ({ x, y })))
      );
    }
  }
  if (overlapArea < 2) {
    return null;
  }

  // 2. Build two large half-planes offset by +/- (gutter / 2) along the normal
  const bbox = getPointsBBox(points);
  const extent = Math.hypot(bbox.width, bbox.height) * 4 + 4000;
  const halfG = Math.max(0, gutter / 2);

  // Center of line near polygon
  const mx = (lineStart.x + lineEnd.x) / 2;
  const my = (lineStart.y + lineEnd.y) / 2;

  const makeHalfPlane = (sign: 1 | -1): Polygon => {
    const ox = mx + nx * sign * halfG;
    const oy = my + ny * sign * halfG;
    const p1x = ox - ux * extent;
    const p1y = oy - uy * extent;
    const p2x = ox + ux * extent;
    const p2y = oy + uy * extent;
    const p3x = p2x + nx * sign * extent;
    const p3y = p2y + ny * sign * extent;
    const p4x = p1x + nx * sign * extent;
    const p4y = p1y + ny * sign * extent;
    return [
      [
        [p1x, p1y],
        [p2x, p2y],
        [p3x, p3y],
        [p4x, p4y],
        [p1x, p1y],
      ],
    ];
  };

  const sideA = polygonClipping.intersection(subject, makeHalfPlane(1));
  const sideB = polygonClipping.intersection(subject, makeHalfPlane(-1));

  const extractValid = (multi: ReturnType<typeof polygonClipping.intersection>): Point[][] => {
    const res: Point[][] = [];
    for (const poly of multi) {
      if (!poly || poly.length === 0) continue;
      const pts = ringToPoints(poly[0]);
      if (pts.length >= 3) {
        const area = Math.abs(signedArea(pts));
        if (area >= 120) {
          res.push(pts);
        }
      }
    }
    return res;
  };

  const piecesA = extractValid(sideA);
  const piecesB = extractValid(sideB);

  // Must produce at least one valid piece on EACH side of the cut
  if (piecesA.length === 0 || piecesB.length === 0) {
    return null;
  }

  return [...piecesA, ...piecesB];
}
