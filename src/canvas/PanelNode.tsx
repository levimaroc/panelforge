import React, { useEffect, useMemo, useRef } from 'react';
import { Circle, Group, Image as KonvaImage, Line, Rect, Shape, Text } from 'react-konva';
import Konva from 'konva';
import type { Context as KonvaContext } from 'konva/lib/Context';
import type { KonvaEventObject } from 'konva/lib/Node';
import type { Asset, EditorTool, Page, Panel, Point } from '../types/comic';
import {
  findClosestEdge,
  findFacingNeighborEdges,
  getPointsBBox,
  pointsToFlatArray,
} from '../geometry/polygon';
import { snapPanelDelta, snapPoint } from '../geometry/snap';
import { useEditorStore } from '../store/useEditorStore';
import { useThumbnailImage } from './useThumbnailImage';

interface PanelNodeProps {
  panel: Panel;
  panelNumber: number;
  page: Page;
  asset?: Asset;
  isSelected: boolean;
  isEditingImage: boolean;
  tool: EditorTool;
  zoom: number;
}

function tracePointsOnContext(ctx: KonvaContext, points: Point[]): void {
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

export const PanelNode: React.FC<PanelNodeProps> = ({
  panel,
  panelNumber,
  page,
  asset,
  isSelected,
  isEditingImage,
  tool,
  zoom,
}) => {
  const selectPanel = useEditorStore((s) => s.selectPanel);
  const selectedPanelIds = useEditorStore((s) => s.selectedPanelIds);
  const selectedVertexIndex = useEditorStore((s) => s.selectedVertexIndex);
  const selectVertex = useEditorStore((s) => s.selectVertex);
  const snapEnabled = useEditorStore((s) => s.snapEnabled);
  const setActiveGuides = useEditorStore((s) => s.setActiveGuides);
  const checkpoint = useEditorStore((s) => s.checkpoint);
  const translatePanelsLive = useEditorStore((s) => s.translatePanelsLive);
  const updatePanelPointsLive = useEditorStore((s) => s.updatePanelPointsLive);
  const insertPanelVertex = useEditorStore((s) => s.insertPanelVertex);
  const toggleVertexCurve = useEditorStore((s) => s.toggleVertexCurve);
  const setEditingImagePanel = useEditorStore((s) => s.setEditingImagePanel);
  const updatePanelImageLive = useEditorStore((s) => s.updatePanelImageLive);

  const thumbImg = useThumbnailImage(asset?.id, asset?.thumbnailDataUrl);
  const imageNodeRef = useRef<Konva.Image>(null);

  const box = useMemo(() => getPointsBBox(panel.points), [panel.points]);
  const flatPts = useMemo(() => pointsToFlatArray(panel.points, 14), [panel.points]);

  // Apply Konva filters for grayscale/contrast/halftone preview
  useEffect(() => {
    const node = imageNodeRef.current;
    if (!node || !thumbImg) return;
    const filter = panel.image?.filter ?? 'none';
    if (filter === 'none') {
      node.clearCache();
      node.filters([]);
      return;
    }
    if (filter === 'grayscale') {
      node.filters([Konva.Filters.Grayscale]);
    } else if (filter === 'contrast') {
      node.filters([Konva.Filters.Contrast]);
      node.contrast(35);
    } else if (filter === 'halftone') {
      node.filters([Konva.Filters.Grayscale, Konva.Filters.Contrast]);
      node.contrast(50);
    }
    node.cache();
  }, [thumbImg, panel.image?.filter, panel.image?.scale, panel.image?.rotation]);

  // Drag refs for panel translation / image panning / shared edge dragging
  const dragStateRef = useRef<{
    startMouseX: number;
    startMouseY: number;
    lastAppliedDx: number;
    lastAppliedDy: number;
    origImageOffsetX: number;
    origImageOffsetY: number;
    origPoints: Point[];
    neighborOrigPoints: Map<string, Point[]>;
  } | null>(null);

  if (panel.hidden || panel.points.length < 3) return null;

  // Image placement transform inside panel bbox
  let imgDrawProps: {
    x: number;
    y: number;
    scaleX: number;
    scaleY: number;
    rotation: number;
    width: number;
    height: number;
  } | null = null;

  if (panel.image && thumbImg) {
    const iw = thumbImg.naturalWidth || thumbImg.width || 1;
    const ih = thumbImg.naturalHeight || thumbImg.height || 1;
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

    imgDrawProps = {
      x: box.cx + panel.image.offsetX,
      y: box.cy + panel.image.offsetY,
      scaleX: (panel.image.flipX ? -1 : 1) * panel.image.scale * baseScale * stretchX,
      scaleY: panel.image.scale * baseScale * stretchY,
      rotation: panel.image.rotation,
      width: iw,
      height: ih,
    };
  }

  const handleGroupMouseDown = (e: KonvaEventObject<MouseEvent>) => {
    if (tool === 'slice' || tool === 'pen' || tool === 'text') return;
    if (e.evt.button !== 0) return;

    e.cancelBubble = true;
    const additive = e.evt.shiftKey || tool === 'merge';
    if (!isSelected || additive) {
      selectPanel(panel.id, additive);
    }
    selectVertex(null);

    if (panel.locked || tool === 'merge') return;

    const stage = e.target.getStage();
    if (!stage) return;
    const pos = stage.getRelativePointerPosition();
    if (!pos) return;

    checkpoint();
    dragStateRef.current = {
      startMouseX: pos.x,
      startMouseY: pos.y,
      lastAppliedDx: 0,
      lastAppliedDy: 0,
      origImageOffsetX: panel.image?.offsetX ?? 0,
      origImageOffsetY: panel.image?.offsetY ?? 0,
      origPoints: structuredClone(panel.points),
      neighborOrigPoints: new Map(),
    };

    const onWindowMove = (ev: MouseEvent) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      const stageRect = stage.container().getBoundingClientRect();
      const stageX = (ev.clientX - stageRect.left - stage.x()) / stage.scaleX();
      const stageY = (ev.clientY - stageRect.top - stage.y()) / stage.scaleY();
      const rawDx = stageX - ds.startMouseX;
      const rawDy = stageY - ds.startMouseY;

      if (isEditingImage && panel.image) {
        updatePanelImageLive(panel.id, {
          offsetX: Math.round(ds.origImageOffsetX + rawDx),
          offsetY: Math.round(ds.origImageOffsetY + rawDy),
        });
        return;
      }

      const activeIds = selectedPanelIds.includes(panel.id)
        ? selectedPanelIds
        : [panel.id];
      const snapped = snapPanelDelta(panel, rawDx - ds.lastAppliedDx, rawDy - ds.lastAppliedDy, page, snapEnabled);
      if (Math.abs(snapped.dx) > 0.01 || Math.abs(snapped.dy) > 0.01) {
        translatePanelsLive(activeIds, snapped.dx, snapped.dy);
        ds.lastAppliedDx += snapped.dx;
        ds.lastAppliedDy += snapped.dy;
      }
      setActiveGuides(snapped.guides);
    };

    const onWindowUp = () => {
      dragStateRef.current = null;
      setActiveGuides([]);
      window.removeEventListener('mousemove', onWindowMove);
      window.removeEventListener('mouseup', onWindowUp);
    };

    window.addEventListener('mousemove', onWindowMove);
    window.addEventListener('mouseup', onWindowUp);
  };

  const handleDblClick = (e: KonvaEventObject<MouseEvent>) => {
    if (tool !== 'select') return;
    e.cancelBubble = true;
    const stage = e.target.getStage();
    const pos = stage?.getRelativePointerPosition();
    if (!pos) return;

    // Check if double-clicking near an edge -> insert vertex!
    if (isSelected && !isEditingImage && !panel.locked) {
      const edgeHit = findClosestEdge(pos.x, pos.y, panel.points, 12 / zoom);
      if (edgeHit) {
        insertPanelVertex(panel.id, edgeHit.edgeIndex, edgeHit.point);
        return;
      }
    }

    // Otherwise toggle image pan/zoom mode if panel has an image
    if (panel.image) {
      setEditingImagePanel(isEditingImage ? null : panel.id);
    }
  };

  const invZoom = 1 / Math.max(0.2, zoom);
  const handleRadius = Math.max(4, 5.5 * invZoom);

  return (
    <Group id={`panel-group-${panel.id}`}>
      {/* Clipped interior content */}
      <Group
        clipFunc={(ctx) => {
          tracePointsOnContext(ctx, panel.points);
        }}
        onMouseDown={handleGroupMouseDown}
        onDblClick={handleDblClick}
      >
        {/* Base neutral placeholder or backdrop */}
        <Rect
          x={box.minX - 2}
          y={box.minY - 2}
          width={box.width + 4}
          height={box.height + 4}
          fill={panel.image ? '#111827' : '#D1D5DB'}
        />

        {panel.image && thumbImg && imgDrawProps ? (
          <KonvaImage
            ref={imageNodeRef}
            image={thumbImg}
            x={imgDrawProps.x}
            y={imgDrawProps.y}
            width={imgDrawProps.width}
            height={imgDrawProps.height}
            offsetX={imgDrawProps.width / 2}
            offsetY={imgDrawProps.height / 2}
            scaleX={imgDrawProps.scaleX}
            scaleY={imgDrawProps.scaleY}
            rotation={imgDrawProps.rotation}
          />
        ) : (
          <Group listening={false}>
            <Text
              x={box.minX}
              y={box.cy - 22}
              width={box.width}
              align="center"
              text={`${panelNumber}`}
              fontSize={Math.min(36, Math.max(18, Math.min(box.width, box.height) * 0.2))}
              fontStyle="bold"
              fontFamily="'Plus Jakarta Sans', sans-serif"
              fill="#6B7280"
            />
            {box.width > 90 && box.height > 70 && (
              <Text
                x={box.minX}
                y={box.cy + 14}
                width={box.width}
                align="center"
                text="Drop image"
                fontSize={12}
                fontFamily="'DM Sans', sans-serif"
                fill="#6B7280"
              />
            )}
          </Group>
        )}
      </Group>

      {/* Panel border stroke */}
      {panel.border.style !== 'none' && panel.border.width > 0 && (
        <Shape
          listening={false}
          sceneFunc={(ctx, shape) => {
            tracePointsOnContext(ctx, panel.points);
            ctx.fillStrokeShape(shape);
          }}
          stroke={panel.border.color}
          strokeWidth={panel.border.width}
          lineJoin="miter"
          dash={
            panel.border.style === 'dashed'
              ? [panel.border.width * 3, panel.border.width * 2]
              : undefined
          }
        />
      )}

      {panel.border.style === 'double' && panel.border.width > 0 && (
        <Shape
          listening={false}
          sceneFunc={(ctx, shape) => {
            tracePointsOnContext(ctx, panel.points);
            ctx.fillStrokeShape(shape);
          }}
          stroke="#FFFFFF"
          strokeWidth={Math.max(1, panel.border.width * 0.38)}
          lineJoin="miter"
        />
      )}

      {/* Selection outline */}
      {isSelected && (
        <Shape
          listening={false}
          sceneFunc={(ctx, shape) => {
            tracePointsOnContext(ctx, panel.points);
            ctx.fillStrokeShape(shape);
          }}
          stroke={isEditingImage ? '#F59E0B' : '#3B82F6'}
          strokeWidth={2 * invZoom}
          dash={isEditingImage ? [8 * invZoom, 5 * invZoom] : undefined}
        />
      )}

      {/* Vertex, curve, and shared-edge handles (single selection in Select mode) */}
      {isSelected &&
        selectedPanelIds.length === 1 &&
        tool === 'select' &&
        !isEditingImage &&
        !panel.locked && (
          <Group>
            {/* Edge midpoint handles (drag edge + facing neighbor edges together!) */}
            {panel.points.map((pt, idx) => {
              const next = panel.points[(idx + 1) % panel.points.length];
              const mx = (pt.x + next.x) / 2;
              const my = (pt.y + next.y) / 2;
              const edgeLen = Math.hypot(next.x - pt.x, next.y - pt.y);
              if (edgeLen < 36) return null;
              return (
                <Rect
                  key={`edge-${idx}`}
                  x={mx - 4.5 * invZoom}
                  y={my - 4.5 * invZoom}
                  width={9 * invZoom}
                  height={9 * invZoom}
                  rotation={45}
                  offsetX={0}
                  offsetY={0}
                  fill="#0F172A"
                  stroke="#38BDF8"
                  strokeWidth={1.5 * invZoom}
                  draggable
                  onDragStart={(e) => {
                    e.cancelBubble = true;
                    checkpoint();
                    const neighbors = findFacingNeighborEdges(
                      panel,
                      idx,
                      page.panels,
                      Math.max(page.gutter * 2.5, 40)
                    );
                    const nMap = new Map<string, Point[]>();
                    for (const nb of neighbors) {
                      const p = page.panels.find((x) => x.id === nb.panelId);
                      if (p) nMap.set(p.id, structuredClone(p.points));
                    }
                    dragStateRef.current = {
                      startMouseX: e.target.x(),
                      startMouseY: e.target.y(),
                      lastAppliedDx: 0,
                      lastAppliedDy: 0,
                      origImageOffsetX: 0,
                      origImageOffsetY: 0,
                      origPoints: structuredClone(panel.points),
                      neighborOrigPoints: nMap,
                    };
                  }}
                  onDragMove={(e) => {
                    e.cancelBubble = true;
                    const ds = dragStateRef.current;
                    if (!ds) return;
                    const dx = e.target.x() - (mx - 4.5 * invZoom);
                    const dy = e.target.y() - (my - 4.5 * invZoom);

                    // Project motion onto edge normal for crisp parallel edge resize
                    const edx = next.x - pt.x;
                    const edy = next.y - pt.y;
                    const elen = Math.hypot(edx, edy) || 1;
                    const nx = -edy / elen;
                    const ny = edx / elen;
                    const proj = dx * nx + dy * ny;
                    const pdx = nx * proj;
                    const pdy = ny * proj;

                    const n = ds.origPoints.length;
                    const iA = idx;
                    const iB = (idx + 1) % n;
                    const updated = ds.origPoints.map((op, k) =>
                      k === iA || k === iB
                        ? {
                            ...op,
                            x: Math.round((op.x + pdx) * 10) / 10,
                            y: Math.round((op.y + pdy) * 10) / 10,
                          }
                        : op
                    );
                    updatePanelPointsLive(panel.id, updated);

                    // Also resize facing neighbor panels to maintain consistent gutter
                    const neighbors = findFacingNeighborEdges(
                      { ...panel, points: ds.origPoints },
                      idx,
                      page.panels,
                      Math.max(page.gutter * 2.5, 40)
                    );
                    for (const nb of neighbors) {
                      const nbOrig = ds.neighborOrigPoints.get(nb.panelId);
                      if (!nbOrig) continue;
                      const nbUpdated = nbOrig.map((op, k) =>
                        k === nb.vertexIndexA || k === nb.vertexIndexB
                          ? {
                              ...op,
                              x: Math.round((op.x + pdx) * 10) / 10,
                              y: Math.round((op.y + pdy) * 10) / 10,
                            }
                          : op
                      );
                      updatePanelPointsLive(nb.panelId, nbUpdated);
                    }
                  }}
                  onDragEnd={(e) => {
                    e.cancelBubble = true;
                    dragStateRef.current = null;
                    e.target.position({
                      x: mx - 4.5 * invZoom,
                      y: my - 4.5 * invZoom,
                    });
                  }}
                />
              );
            })}

            {/* Bezier control handles for curve points */}
            {panel.points.map((pt, idx) => (
              <React.Fragment key={`cp-${idx}`}>
                {pt.cp1 && (
                  <>
                    <Line
                      points={[pt.x, pt.y, pt.cp1.x, pt.cp1.y]}
                      stroke="#F59E0B"
                      strokeWidth={1.2 * invZoom}
                      listening={false}
                    />
                    <Circle
                      x={pt.cp1.x}
                      y={pt.cp1.y}
                      radius={4 * invZoom}
                      fill="#F59E0B"
                      stroke="#0F172A"
                      strokeWidth={1 * invZoom}
                      draggable
                      onDragStart={(e) => {
                        e.cancelBubble = true;
                        checkpoint();
                      }}
                      onDragMove={(e) => {
                        e.cancelBubble = true;
                        const nextPts = panel.points.map((p, k) =>
                          k === idx
                            ? {
                                ...p,
                                cp1: {
                                  x: Math.round(e.target.x() * 10) / 10,
                                  y: Math.round(e.target.y() * 10) / 10,
                                },
                              }
                            : p
                        );
                        updatePanelPointsLive(panel.id, nextPts);
                      }}
                    />
                  </>
                )}
                {pt.cp2 && (
                  <>
                    <Line
                      points={[pt.x, pt.y, pt.cp2.x, pt.cp2.y]}
                      stroke="#F59E0B"
                      strokeWidth={1.2 * invZoom}
                      listening={false}
                    />
                    <Circle
                      x={pt.cp2.x}
                      y={pt.cp2.y}
                      radius={4 * invZoom}
                      fill="#F59E0B"
                      stroke="#0F172A"
                      strokeWidth={1 * invZoom}
                      draggable
                      onDragStart={(e) => {
                        e.cancelBubble = true;
                        checkpoint();
                      }}
                      onDragMove={(e) => {
                        e.cancelBubble = true;
                        const nextPts = panel.points.map((p, k) =>
                          k === idx
                            ? {
                                ...p,
                                cp2: {
                                  x: Math.round(e.target.x() * 10) / 10,
                                  y: Math.round(e.target.y() * 10) / 10,
                                },
                              }
                            : p
                        );
                        updatePanelPointsLive(panel.id, nextPts);
                      }}
                    />
                  </>
                )}
              </React.Fragment>
            ))}

            {/* Polygon vertex handles */}
            {panel.points.map((pt, idx) => {
              const vSelected = selectedVertexIndex === idx;
              return (
                <Circle
                  key={`v-${idx}`}
                  x={pt.x}
                  y={pt.y}
                  radius={vSelected ? handleRadius * 1.25 : handleRadius}
                  fill={vSelected ? '#F59E0B' : '#FFFFFF'}
                  stroke="#2563EB"
                  strokeWidth={2 * invZoom}
                  draggable
                  onMouseDown={(e) => {
                    e.cancelBubble = true;
                    selectVertex(idx);
                  }}
                  onDblClick={(e) => {
                    e.cancelBubble = true;
                    toggleVertexCurve(panel.id, idx);
                  }}
                  onDragStart={(e) => {
                    e.cancelBubble = true;
                    checkpoint();
                    selectVertex(idx);
                    dragStateRef.current = {
                      startMouseX: pt.x,
                      startMouseY: pt.y,
                      lastAppliedDx: 0,
                      lastAppliedDy: 0,
                      origImageOffsetX: 0,
                      origImageOffsetY: 0,
                      origPoints: structuredClone(panel.points),
                      neighborOrigPoints: new Map(),
                    };
                  }}
                  onDragMove={(e) => {
                    e.cancelBubble = true;
                    const snapped = snapPoint(
                      e.target.x(),
                      e.target.y(),
                      page,
                      {
                        enabled: snapEnabled,
                        excludePanelId: panel.id,
                      }
                    );
                    e.target.position({ x: snapped.x, y: snapped.y });
                    setActiveGuides(snapped.guides);

                    const orig = dragStateRef.current?.origPoints[idx] ?? pt;
                    const dx = snapped.x - orig.x;
                    const dy = snapped.y - orig.y;
                    const nextPts = (dragStateRef.current?.origPoints ?? panel.points).map(
                      (p, k) =>
                        k === idx
                          ? {
                              x: snapped.x,
                              y: snapped.y,
                              cp1: p.cp1
                                ? { x: p.cp1.x + dx, y: p.cp1.y + dy }
                                : undefined,
                              cp2: p.cp2
                                ? { x: p.cp2.x + dx, y: p.cp2.y + dy }
                                : undefined,
                            }
                          : p
                    );
                    updatePanelPointsLive(panel.id, nextPts);
                  }}
                  onDragEnd={(e) => {
                    e.cancelBubble = true;
                    dragStateRef.current = null;
                    setActiveGuides([]);
                  }}
                />
              );
            })}
          </Group>
        )}

      {/* Keep flatPts referenced cleanly */}
      {flatPts.length === 0 && null}
    </Group>
  );
};
