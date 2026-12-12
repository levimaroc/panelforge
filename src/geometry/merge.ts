import polygonClipping, { type Polygon } from 'polygon-clipping';
import type { Point } from '../types/comic';
import { pointsToRing, ringToPoints, signedArea } from './polygon';
import { offsetPolygon } from './offset';

/**
 * Merges two or more polygons into a single polygon.
 * If the panels are separated by a gutter gap, performs a morphological bridge
 * (or expands by half-gutter + unions + insets back) so adjacent panels fuse cleanly.
 */
export function mergePolygons(
  polygons: Point[][],
  gutter = 14
): Point[] | null {
  if (polygons.length < 2) return null;

  const pcPolys: Polygon[] = [];
  for (const pts of polygons) {
    const ring = pointsToRing(pts, 16);
    if (ring.length >= 4) {
      pcPolys.push([ring]);
    }
  }
  if (pcPolys.length < 2) return null;

  // 1. Direct union if polygons touch or overlap
  const directUnion = polygonClipping.union(pcPolys[0], ...pcPolys.slice(1));
  if (directUnion.length === 1 && directUnion[0].length > 0) {
    const pts = ringToPoints(directUnion[0][0]);
    if (pts.length >= 3) return pts;
  }

  // 2. If panels are separated by a gutter gap, expand outward slightly to bridge
  // the gap, union them, then inset back by the exact same amount.
  const bridgeStep = Math.max(gutter * 0.65, 10);
  const expandedPolys: Polygon[] = [];
  for (const pts of polygons) {
    const expanded = offsetPolygon(pts, bridgeStep);
    const ring = pointsToRing(expanded, 12);
    if (ring.length >= 4) {
      expandedPolys.push([ring]);
    }
  }

  if (expandedPolys.length >= 2) {
    const bridged = polygonClipping.union(
      expandedPolys[0],
      ...expandedPolys.slice(1)
    );
    if (bridged.length === 1 && bridged[0].length > 0) {
      const mergedExpanded = ringToPoints(bridged[0][0]);
      const restored = offsetPolygon(mergedExpanded, -bridgeStep);
      if (restored.length >= 3 && Math.abs(signedArea(restored)) > 100) {
        return restored;
      }
    }
  }

  // Fallback: return largest component if partial union succeeded
  if (directUnion.length > 0) {
    let best: Point[] | null = null;
    let bestArea = 0;
    for (const poly of directUnion) {
      if (poly.length === 0) continue;
      const pts = ringToPoints(poly[0]);
      const a = Math.abs(signedArea(pts));
      if (a > bestArea) {
        bestArea = a;
        best = pts;
      }
    }
    return best;
  }

  return null;
}
