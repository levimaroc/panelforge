import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Arrow, Circle, Group, Layer, Line, Rect, Stage, Text } from 'react-konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import type Konva from 'konva';
import type { Point, ShapePresetType } from '../types/comic';
import {
  getPointsBBox,
  isPointInPolygon,
  sortPanelsReadingOrder,
} from '../geometry/polygon';
import { snapAngle15, snapPoint } from '../geometry/snap';
import { importProjectFromZip } from '../storage/export';
import { createAssetFromFile } from '../storage/indexedDb';
import { getActivePage, useEditorStore } from '../store/useEditorStore';
import { PanelNode } from './PanelNode';
import { TextBalloonNode } from './TextBalloonNode';

export const ComicCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const [viewport, setViewport] = useState({ width: 960, height: 720 });
  const [spacePressed, setSpacePressed] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  // Slice tool drag state
  const [sliceDraft, setSliceDraft] = useState<{
    start: { x: number; y: number };
    end: { x: number; y: number };
  } | null>(null);

  // Pen tool draft state
  const [penPoints, setPenPoints] = useState<Point[]>([]);
  const [penCursor, setPenCursor] = useState<{ x: number; y: number } | null>(null);

  const project = useEditorStore((s) => s.project);
  const activePage = useEditorStore(getActivePage);
  const tool = useEditorStore((s) => s.tool);
  const zoom = useEditorStore((s) => s.zoom);
  const pan = useEditorStore((s) => s.pan);
  const setZoom = useEditorStore((s) => s.setZoom);
  const setPan = useEditorStore((s) => s.setPan);
  const fitPageToViewport = useEditorStore((s) => s.fitPageToViewport);
  const snapEnabled = useEditorStore((s) => s.snapEnabled);
  const showGuides = useEditorStore((s) => s.showGuides);
  const showReadingOrder = useEditorStore((s) => s.showReadingOrder);
  const activeGuides = useEditorStore((s) => s.activeGuides);

  const selectedPanelIds = useEditorStore((s) => s.selectedPanelIds);
  const selectedTextId = useEditorStore((s) => s.selectedTextId);
  const editingImagePanelId = useEditorStore((s) => s.editingImagePanelId);
  const editingTextId = useEditorStore((s) => s.editingTextId);
  const setEditingTextId = useEditorStore((s) => s.setEditingTextId);
  const clearSelection = useEditorStore((s) => s.clearSelection);

  const slicePanelsAtLine = useEditorStore((s) => s.slicePanelsAtLine);
  const addFreeformPanel = useEditorStore((s) => s.addFreeformPanel);
  const addTextElement = useEditorStore((s) => s.addTextElement);
  const addShapePreset = useEditorStore((s) => s.addShapePreset);
  const addAssets = useEditorStore((s) => s.addAssets);
  const assignImageToPanel = useEditorStore((s) => s.assignImageToPanel);
  const autoFillPanelsWithAssets = useEditorStore((s) => s.autoFillPanelsWithAssets);
  const updatePanelImageLive = useEditorStore((s) => s.updatePanelImageLive);
  const updateTextElement = useEditorStore((s) => s.updateTextElement);
  const loadImportedProject = useEditorStore((s) => s.loadImportedProject);
  const setTool = useEditorStore((s) => s.setTool);

  // Measure viewport & fit page initially
  const hasFittedRef = useRef(false);
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      setViewport({ width: rect.width, height: rect.height });
      if (!hasFittedRef.current && rect.width > 100 && rect.height > 100) {
        hasFittedRef.current = true;
        fitPageToViewport(rect.width, rect.height);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitPageToViewport]);

  // Clear pen draft when leaving pen tool
  useEffect(() => {
    if (tool !== 'pen') {
      setPenPoints([]);
      setPenCursor(null);
    }
    if (tool !== 'slice') {
      setSliceDraft(null);
    }
  }, [tool]);

  // Spacebar pan + Enter to close pen polygon + Escape to cancel drafts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (inInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      } else if (e.key === 'Enter' && tool === 'pen' && penPoints.length >= 3) {
        e.preventDefault();
        addFreeformPanel(penPoints);
        setPenPoints([]);
        setPenCursor(null);
        setTool('select');
      } else if (e.key === 'Escape') {
        setPenPoints([]);
        setPenCursor(null);
        setSliceDraft(null);
        clearSelection();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [tool, penPoints, addFreeformPanel, setTool, clearSelection]);

  // Clipboard image paste support
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length === 0) return;
      e.preventDefault();
      const assets = await Promise.all(files.map((f) => createAssetFromFile(f)));
      addAssets(assets);
      if (selectedPanelIds.length === 1 && assets.length === 1) {
        assignImageToPanel(selectedPanelIds[0], assets[0].id);
      } else {
        autoFillPanelsWithAssets(assets.map((a) => a.id));
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addAssets, assignImageToPanel, autoFillPanelsWithAssets, selectedPanelIds]);

  const assetMap = useMemo(
    () => new Map(project.assets.map((a) => [a.id, a])),
    [project.assets]
  );

  // Reading order numbering for empty panel placeholders
  const readingOrderIndex = useMemo(() => {
    const ordered = sortPanelsReadingOrder(activePage.panels, project.readingDirection);
    const map = new Map<string, number>();
    ordered.forEach((p, i) => map.set(p.id, i + 1));
    return map;
  }, [activePage.panels, project.readingDirection]);

  const sortedPanels = useMemo(
    () => [...activePage.panels].sort((a, b) => a.z - b.z),
    [activePage.panels]
  );

  const sortedTexts = useMemo(
    () => [...activePage.texts].sort((a, b) => a.z - b.z),
    [activePage.texts]
  );

  const getPageCoordsFromClient = (clientX: number, clientY: number) => {
    const stage = stageRef.current;
    if (!stage) return { x: 0, y: 0 };
    const rect = stage.container().getBoundingClientRect();
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  const handleStageWheel = (e: KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;

    // If editing an image inside a panel, wheel zooms that image!
    if (editingImagePanelId) {
      const targetPanel = activePage.panels.find((p) => p.id === editingImagePanelId);
      if (targetPanel?.image) {
        const factor = e.evt.deltaY < 0 ? 1.08 : 0.92;
        const nextScale = Math.max(
          0.15,
          Math.min(6, Math.round(targetPanel.image.scale * factor * 100) / 100)
        );
        updatePanelImageLive(targetPanel.id, { scale: nextScale });
        return;
      }
    }

    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const scaleBy = 1.09;
    const oldZoom = zoom;
    const newZoom = Math.max(
      0.15,
      Math.min(3, e.evt.deltaY < 0 ? oldZoom * scaleBy : oldZoom / scaleBy)
    );

    const mousePointTo = {
      x: (pointer.x - pan.x) / oldZoom,
      y: (pointer.y - pan.y) / oldZoom,
    };

    setZoom(newZoom);
    setPan({
      x: pointer.x - mousePointTo.x * newZoom,
      y: pointer.y - mousePointTo.y * newZoom,
    });
  };

  const panDragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const handleStageMouseDown = (e: KonvaEventObject<MouseEvent>) => {
    const evt = e.evt;
    const stage = stageRef.current;
    if (!stage) return;

    // Space+drag or middle mouse button -> Pan canvas
    if (spacePressed || evt.button === 1) {
      evt.preventDefault();
      panDragRef.current = {
        startX: evt.clientX,
        startY: evt.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      };
      const onMove = (me: MouseEvent) => {
        if (!panDragRef.current) return;
        setPan({
          x: panDragRef.current.origPanX + (me.clientX - panDragRef.current.startX),
          y: panDragRef.current.origPanY + (me.clientY - panDragRef.current.startY),
        });
      };
      const onUp = () => {
        panDragRef.current = null;
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      return;
    }

    if (evt.button !== 0) return;

    const pt = getPageCoordsFromClient(evt.clientX, evt.clientY);

    // Slice tool drag
    if (tool === 'slice') {
      const snappedStart = snapPoint(pt.x, pt.y, activePage, {
        enabled: snapEnabled,
        threshold: 6,
      });
      const start = { x: snappedStart.x, y: snappedStart.y };
      setSliceDraft({ start, end: start });

      const onMove = (me: MouseEvent) => {
        const cur = getPageCoordsFromClient(me.clientX, me.clientY);
        const endPt = me.shiftKey ? snapAngle15(start, cur) : cur;
        setSliceDraft({ start, end: endPt });
      };
      const onUp = (me: MouseEvent) => {
        const cur = getPageCoordsFromClient(me.clientX, me.clientY);
        const endPt = me.shiftKey ? snapAngle15(start, cur) : cur;
        setSliceDraft(null);
        slicePanelsAtLine(start, endPt);
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      return;
    }

    // Pen tool point placement
    if (tool === 'pen') {
      let nextPt = snapPoint(pt.x, pt.y, activePage, { enabled: snapEnabled });
      if (evt.shiftKey && penPoints.length > 0) {
        const angled = snapAngle15(penPoints[penPoints.length - 1], pt);
        nextPt = { x: angled.x, y: angled.y, guides: [] };
      }

      // Close polygon if clicking near first point
      if (penPoints.length >= 3) {
        const first = penPoints[0];
        if (Math.hypot(nextPt.x - first.x, nextPt.y - first.y) < 14 / zoom) {
          addFreeformPanel(penPoints);
          setPenPoints([]);
          setPenCursor(null);
          setTool('select');
          return;
        }
      }

      setPenPoints((prev) => [...prev, { x: nextPt.x, y: nextPt.y }]);
      return;
    }

    // Text tool click -> drop speech balloon at click point
    if (tool === 'text') {
      addTextElement('speech', pt.x, pt.y);
      return;
    }

    // Clicking empty background clears selection
    const clickedOnEmpty =
      e.target === stage || e.target.name() === 'page-background';
    if (clickedOnEmpty) {
      clearSelection();
    }
  };

  const handleStageMouseMove = (e: KonvaEventObject<MouseEvent>) => {
    if (tool !== 'pen' || penPoints.length === 0) return;
    const pt = getPageCoordsFromClient(e.evt.clientX, e.evt.clientY);
    if (e.evt.shiftKey) {
      const angled = snapAngle15(penPoints[penPoints.length - 1], pt);
      setPenCursor({ x: angled.x, y: angled.y });
    } else {
      const snapped = snapPoint(pt.x, pt.y, activePage, { enabled: snapEnabled });
      setPenCursor({ x: snapped.x, y: snapped.y });
    }
  };

  // Drag and drop files, asset thumbnails, or shape presets onto canvas
  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const pt = getPageCoordsFromClient(e.clientX, e.clientY);

    // 1. Shape preset dropped from left toolbar
    const shapePreset = e.dataTransfer.getData('application/panelforge-shape') as ShapePresetType | '';
    if (shapePreset) {
      addShapePreset(shapePreset, pt.x, pt.y);
      return;
    }

    // 2. Existing asset dragged from Asset Sidebar
    const assetId = e.dataTransfer.getData('application/panelforge-asset');
    if (assetId) {
      const hitPanel = [...sortedPanels]
        .reverse()
        .find((p) => !p.hidden && isPointInPolygon(pt.x, pt.y, p.points));
      if (hitPanel) {
        assignImageToPanel(hitPanel.id, assetId);
      }
      return;
    }

    // 3. PanelForge project file dropped (.panelforge or .zip)
    const droppedProjectFile = Array.from(e.dataTransfer.files).find(
      (f) => f.name.endsWith('.panelforge') || f.name.endsWith('.zip')
    );
    if (droppedProjectFile) {
      try {
        const { project: loaded, activePageId } =
          await importProjectFromZip(droppedProjectFile);
        loadImportedProject(loaded, activePageId);
      } catch (err) {
        console.error('Failed to open dropped project:', err);
      }
      return;
    }

    // 4. Desktop image files dropped
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length === 0) return;

    const newAssets = await Promise.all(files.map((f) => createAssetFromFile(f)));
    addAssets(newAssets);

    if (newAssets.length === 1) {
      const hitPanel = [...sortedPanels]
        .reverse()
        .find((p) => !p.hidden && isPointInPolygon(pt.x, pt.y, p.points));
      if (hitPanel) {
        assignImageToPanel(hitPanel.id, newAssets[0].id);
        return;
      }
    }

    // Multi-drop or dropped outside panel -> auto-fill empty panels in reading order
    autoFillPanelsWithAssets(newAssets.map((a) => a.id));
  };

  // Inline textarea overlay for editing balloon text
  const editingTextEl = useMemo(
    () => activePage.texts.find((t) => t.id === editingTextId) ?? null,
    [activePage.texts, editingTextId]
  );

  const cursorClass = spacePressed
    ? 'cursor-grab active:cursor-grabbing'
    : tool === 'slice'
      ? 'cursor-crosshair'
      : tool === 'pen'
        ? 'cursor-crosshair'
        : tool === 'text'
          ? 'cursor-text'
          : 'cursor-default';

  const { w: pageW, h: pageH } = activePage.size;

  return (
    <div
      ref={containerRef}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`relative flex-1 h-full overflow-hidden bg-[#11141B] ${cursorClass}`}
    >
      {/* Subtle studio drafting dot background */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle, #3B4252 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {isDragOver && (
        <div className="pointer-events-none absolute inset-3 z-30 rounded-xl border-2 border-dashed border-amber-400/70 bg-amber-500/5 flex items-center justify-center">
          <div className="rounded-lg bg-[#161A22]/95 px-4 py-2 text-sm font-medium text-amber-200 border border-amber-400/40">
            Drop image onto a panel (or drop multiple to auto-fill)
          </div>
        </div>
      )}

      <Stage
        ref={stageRef}
        width={viewport.width}
        height={viewport.height}
        x={pan.x}
        y={pan.y}
        scaleX={zoom}
        scaleY={zoom}
        onWheel={handleStageWheel}
        onMouseDown={handleStageMouseDown}
        onMouseMove={handleStageMouseMove}
      >
        <Layer>
          {/* Page drop shadow + paper sheet */}
          <Rect
            name="page-background"
            x={0}
            y={0}
            width={pageW}
            height={pageH}
            fill={activePage.backgroundColor || '#FFFFFF'}
            shadowColor="rgba(0, 0, 0, 0.65)"
            shadowBlur={28}
            shadowOffset={{ x: 0, y: 12 }}
          />

          {/* Panels */}
          {sortedPanels.map((panel) => (
            <PanelNode
              key={panel.id}
              panel={panel}
              panelNumber={readingOrderIndex.get(panel.id) ?? 1}
              page={activePage}
              asset={panel.image ? assetMap.get(panel.image.assetId) : undefined}
              isSelected={selectedPanelIds.includes(panel.id)}
              isEditingImage={editingImagePanelId === panel.id}
              tool={tool}
              zoom={zoom}
            />
          ))}

          {/* Speech Balloons & Text Elements */}
          {sortedTexts.map((el) => (
            <TextBalloonNode
              key={el.id}
              element={el}
              isSelected={selectedTextId === el.id}
              zoom={zoom}
            />
          ))}

          {/* Bleed & Margin Guides */}
          {showGuides && (
            <Group listening={false}>
              {/* Trim / Bleed outer box */}
              {activePage.bleed > 0 && (
                <Rect
                  x={-activePage.bleed}
                  y={-activePage.bleed}
                  width={pageW + activePage.bleed * 2}
                  height={pageH + activePage.bleed * 2}
                  stroke="#EF4444"
                  strokeWidth={1 / zoom}
                  dash={[6 / zoom, 4 / zoom]}
                  opacity={0.7}
                />
              )}
              {/* Safe Margin box */}
              {activePage.margin > 0 && (
                <Rect
                  x={activePage.margin}
                  y={activePage.margin}
                  width={pageW - activePage.margin * 2}
                  height={pageH - activePage.margin * 2}
                  stroke="#06B6D4"
                  strokeWidth={1 / zoom}
                  dash={[6 / zoom, 4 / zoom]}
                  opacity={0.75}
                />
              )}
            </Group>
          )}

          {/* Reading Order Flow Overlay (Komawari / Z-flow check) */}
          {showReadingOrder && (
            <Group listening={false}>
              {(() => {
                const ordered = sortPanelsReadingOrder(
                  activePage.panels.filter((p) => !p.hidden),
                  project.readingDirection
                );
                const centers = ordered.map((p) => getPointsBBox(p.points));
                return (
                  <>
                    {centers.map((c, idx) => {
                      const next = centers[idx + 1];
                      if (!next) return null;
                      return (
                        <Arrow
                          key={`flow-${idx}`}
                          points={[c.cx, c.cy, next.cx, next.cy]}
                          stroke="#10B981"
                          fill="#10B981"
                          strokeWidth={2.5 / zoom}
                          pointerLength={10 / zoom}
                          pointerWidth={9 / zoom}
                          dash={[6 / zoom, 4 / zoom]}
                          opacity={0.85}
                        />
                      );
                    })}
                    {centers.map((c, idx) => (
                      <Group key={`badge-${idx}`} x={c.cx} y={c.cy}>
                        <Circle
                          radius={16 / zoom}
                          fill="#10B981"
                          stroke="#064E3B"
                          strokeWidth={2 / zoom}
                        />
                        <Text
                          x={-16 / zoom}
                          y={-8 / zoom}
                          width={32 / zoom}
                          align="center"
                          text={`${idx + 1}`}
                          fontSize={15 / zoom}
                          fontStyle="bold"
                          fontFamily="'Plus Jakarta Sans', sans-serif"
                          fill="#052E16"
                        />
                      </Group>
                    ))}
                  </>
                );
              })()}
            </Group>
          )}

          {/* Active Snap Alignment Guides */}
          {activeGuides.map((g, i) => (
            <Line
              key={`guide-${i}`}
              listening={false}
              points={
                g.orientation === 'v'
                  ? [g.position, g.start, g.position, g.end]
                  : [g.start, g.position, g.end, g.position]
              }
              stroke="#EC4899"
              strokeWidth={1.25 / zoom}
              dash={[4 / zoom, 3 / zoom]}
            />
          ))}

          {/* Slice Tool Live Preview Line */}
          {sliceDraft && (
            <Group listening={false}>
              <Line
                points={[
                  sliceDraft.start.x,
                  sliceDraft.start.y,
                  sliceDraft.end.x,
                  sliceDraft.end.y,
                ]}
                stroke="#F59E0B"
                strokeWidth={2.5 / zoom}
                dash={[8 / zoom, 5 / zoom]}
              />
              <Circle
                x={sliceDraft.start.x}
                y={sliceDraft.start.y}
                radius={4.5 / zoom}
                fill="#F59E0B"
              />
              <Circle
                x={sliceDraft.end.x}
                y={sliceDraft.end.y}
                radius={4.5 / zoom}
                fill="#F59E0B"
              />
            </Group>
          )}

          {/* Pen Tool Draft Polygon */}
          {tool === 'pen' && penPoints.length > 0 && (
            <Group listening={false}>
              <Line
                points={[
                  ...penPoints.flatMap((p) => [p.x, p.y]),
                  ...(penCursor ? [penCursor.x, penCursor.y] : []),
                ]}
                stroke="#38BDF8"
                strokeWidth={2 / zoom}
                dash={[5 / zoom, 4 / zoom]}
              />
              {penPoints.map((p, idx) => (
                <Circle
                  key={`pen-pt-${idx}`}
                  x={p.x}
                  y={p.y}
                  radius={(idx === 0 ? 6.5 : 4.5) / zoom}
                  fill={idx === 0 ? '#F59E0B' : '#FFFFFF'}
                  stroke="#0284C7"
                  strokeWidth={1.8 / zoom}
                />
              ))}
            </Group>
          )}
        </Layer>
      </Stage>

      {/* Inline Balloon Text Editor Overlay */}
      {editingTextEl && (
        <textarea
          autoFocus
          defaultValue={editingTextEl.text}
          onBlur={(e) => {
            updateTextElement(editingTextEl.id, { text: e.target.value });
            setEditingTextId(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
              updateTextElement(editingTextEl.id, {
                text: e.currentTarget.value,
              });
              setEditingTextId(null);
            }
          }}
          style={{
            position: 'absolute',
            left: pan.x + editingTextEl.x * zoom,
            top: pan.y + editingTextEl.y * zoom,
            width: Math.max(120, editingTextEl.w * zoom),
            height: Math.max(60, editingTextEl.h * zoom),
            fontSize: Math.max(11, editingTextEl.style.fontSize * zoom),
            fontFamily: editingTextEl.style.fontFamily,
            textAlign: editingTextEl.style.align,
          }}
          className="z-40 resize-none rounded-lg border-2 border-amber-400 bg-white/95 p-2 text-slate-900 shadow-xl outline-none"
        />
      )}

      {/* Contextual Helper Bar (bottom-center floating hint for active tool) */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 rounded-lg border border-[#272C36] bg-[#161A22]/90 px-3 py-1.5 text-xs text-slate-300 backdrop-blur-sm">
        {editingImagePanelId ? (
          <span>
            Editing Image: Drag to pan · Scroll to zoom · Esc or click outside to exit
          </span>
        ) : tool === 'slice' ? (
          <span>
            Slice Tool: Drag across any panel to split (hold Shift for 15° snap)
          </span>
        ) : tool === 'pen' ? (
          <span>
            Pen Tool: Click to place vertices · Click first point or press Enter to close ({penPoints.length} pts)
          </span>
        ) : tool === 'merge' ? (
          <span>
            Merge Mode: Shift-click 2+ adjacent panels, then press Merge
          </span>
        ) : tool === 'text' ? (
          <span>
            Text Tool: Click anywhere on the page to place a speech balloon
          </span>
        ) : (
          <span>
            V Select · S Slice · P Pen · T Text · Space+Drag Pan · Double-click edge to add point
          </span>
        )}
      </div>
    </div>
  );
};
