import { create } from 'zustand';
import {
  GRID_PRESETS,
  PAGE_PRESETS,
  type Asset,
  type EditorTool,
  type GridPresetType,
  type Page,
  type PagePresetId,
  type Panel,
  type PanelBorder,
  type PanelImage,
  type Point,
  type Project,
  type ReadingDirection,
  type ShapePresetType,
  type SnapGuide,
  type TextElement,
  type TextKind,
  type TextStyle,
} from '../types/comic';
import {
  createGridPreset,
  createShapePreset,
  getPointsBBox,
  mirrorPointsHorizontally,
  polygonArea,
  sortPanelsReadingOrder,
  translatePoints,
} from '../geometry/polygon';
import { slicePolygon } from '../geometry/slice';
import { mergePolygons } from '../geometry/merge';
import { applyGutterToPanels } from '../geometry/offset';
import { loadProjectFromDb, saveProjectToDb } from '../storage/indexedDb';

const MAX_HISTORY = 70;

interface ProjectSnapshot {
  name: string;
  pages: Page[];
  assets: Asset[];
  readingDirection: ReadingDirection;
  activePageId: string;
}

function makeDefaultPanel(points: Point[], z: number, border?: Partial<PanelBorder>): Panel {
  return {
    id: `panel-${crypto.randomUUID()}`,
    points,
    border: {
      width: border?.width ?? 3,
      color: border?.color ?? '#111827',
      style: border?.style ?? 'solid',
    },
    z,
    locked: false,
    hidden: false,
  };
}

function makeStarterPage(name = 'Page 1', presetId: PagePresetId = 'us-comic'): Page {
  const size = { ...PAGE_PRESETS[presetId] };
  const margin = 36;
  const gutter = 14;
  const bleed = 18;
  const gridPolys = createGridPreset(
    'manga-5',
    margin,
    margin,
    size.w - margin * 2,
    size.h - margin * 2,
    gutter
  );
  return {
    id: `page-${crypto.randomUUID()}`,
    name,
    size,
    bleed,
    margin,
    gutter,
    backgroundColor: '#FFFFFF',
    panels: gridPolys.map((pts, idx) => makeDefaultPanel(pts, idx + 1)),
    texts: [],
  };
}

function makeInitialProject(): Project {
  const page1 = makeStarterPage('Page 1', 'us-comic');
  return {
    id: 'active-project',
    name: 'Untitled Comic',
    pages: [page1],
    assets: [],
    readingDirection: 'ltr',
    updatedAt: Date.now(),
  };
}

function clonePages(pages: Page[]): Page[] {
  return structuredClone(pages);
}

function createSnapshot(project: Project, activePageId: string): ProjectSnapshot {
  return {
    name: project.name,
    pages: clonePages(project.pages),
    assets: [...project.assets],
    readingDirection: project.readingDirection,
    activePageId,
  };
}

export function defaultTextStyleForKind(kind: TextKind): TextStyle {
  switch (kind) {
    case 'shout':
      return {
        fontFamily: "'Bangers', cursive",
        fontSize: 26,
        fontWeight: 'bold',
        fontStyle: 'normal',
        align: 'center',
        textColor: '#111827',
        fillColor: '#FEF08A',
        strokeColor: '#111827',
        strokeWidth: 3,
      };
    case 'thought':
      return {
        fontFamily: "'Comic Neue', cursive",
        fontSize: 17,
        fontWeight: 'bold',
        fontStyle: 'italic',
        align: 'center',
        textColor: '#1F2937',
        fillColor: '#FFFFFF',
        strokeColor: '#1F2937',
        strokeWidth: 2,
      };
    case 'whisper':
      return {
        fontFamily: "'Patrick Hand', cursive",
        fontSize: 16,
        fontWeight: 'normal',
        fontStyle: 'italic',
        align: 'center',
        textColor: '#4B5563',
        fillColor: '#F9FAFB',
        strokeColor: '#6B7280',
        strokeWidth: 1.5,
      };
    case 'caption':
      return {
        fontFamily: "'Oswald', sans-serif",
        fontSize: 16,
        fontWeight: 'bold',
        fontStyle: 'normal',
        align: 'left',
        textColor: '#111827',
        fillColor: '#FDE68A',
        strokeColor: '#111827',
        strokeWidth: 2.5,
      };
    case 'sfx':
      return {
        fontFamily: "'Bangers', cursive",
        fontSize: 48,
        fontWeight: 'bold',
        fontStyle: 'italic',
        align: 'center',
        textColor: '#EF4444',
        fillColor: 'transparent',
        strokeColor: '#111827',
        strokeWidth: 3,
      };
    case 'speech':
    default:
      return {
        fontFamily: "'Comic Neue', cursive",
        fontSize: 18,
        fontWeight: 'bold',
        fontStyle: 'normal',
        align: 'center',
        textColor: '#111827',
        fillColor: '#FFFFFF',
        strokeColor: '#111827',
        strokeWidth: 2.5,
      };
  }
}

interface EditorState {
  project: Project;
  activePageId: string;
  isHydrated: boolean;

  // Undo / Redo history
  past: ProjectSnapshot[];
  future: ProjectSnapshot[];

  // Tool & UI state (excluded from undo stack)
  tool: EditorTool;
  zoom: number;
  pan: { x: number; y: number };
  snapEnabled: boolean;
  showGuides: boolean;
  showReadingOrder: boolean;
  activeGuides: SnapGuide[];

  selectedPanelIds: string[];
  selectedTextId: string | null;
  selectedVertexIndex: number | null;
  editingImagePanelId: string | null;
  editingTextId: string | null;

  // Actions
  hydrateFromDb: () => Promise<void>;
  loadImportedProject: (project: Project, preferredPageId?: string) => void;
  createNewProject: () => void;
  checkpoint: () => void;
  undo: () => void;
  redo: () => void;

  setProjectName: (name: string) => void;
  setReadingDirection: (dir: ReadingDirection) => void;

  setTool: (tool: EditorTool) => void;
  setZoom: (zoom: number) => void;
  setPan: (pan: { x: number; y: number }) => void;
  fitPageToViewport: (viewportW: number, viewportH: number) => void;
  toggleSnap: () => void;
  toggleGuides: () => void;
  toggleReadingOrder: () => void;
  setActiveGuides: (guides: SnapGuide[]) => void;

  selectPanel: (id: string, additive?: boolean) => void;
  selectText: (id: string | null) => void;
  selectVertex: (index: number | null) => void;
  clearSelection: () => void;
  setEditingImagePanel: (id: string | null) => void;
  setEditingTextId: (id: string | null) => void;

  // Pages
  setActivePage: (pageId: string) => void;
  addPage: (presetId?: PagePresetId) => void;
  duplicatePage: (pageId: string) => void;
  deletePage: (pageId: string) => void;
  reorderPages: (fromIdx: number, toIdx: number) => void;
  setPageSize: (presetId: PagePresetId) => void;
  setPageMargins: (bleed: number, margin: number) => void;
  setPageGutterLive: (gutter: number) => void;

  // Panels
  addShapePreset: (preset: ShapePresetType, cx?: number, cy?: number) => void;
  applyGridPreset: (preset: GridPresetType) => void;
  flipPageLayoutHorizontally: () => void;
  makePanelTachikiri: (panelId: string) => void;
  addFreeformPanel: (points: Point[]) => void;
  slicePanelsAtLine: (start: { x: number; y: number }, end: { x: number; y: number }) => boolean;
  mergeSelectedPanels: () => boolean;
  translatePanelsLive: (panelIds: string[], dx: number, dy: number) => void;
  updatePanelPointsLive: (panelId: string, points: Point[]) => void;
  insertPanelVertex: (panelId: string, edgeIndex: number, point: { x: number; y: number }) => void;
  deleteSelectedVertex: () => void;
  toggleVertexCurve: (panelId: string, vertexIndex: number) => void;
  updatePanelBorder: (panelId: string, patch: Partial<PanelBorder>) => void;
  togglePanelLock: (panelId: string) => void;
  togglePanelHidden: (panelId: string) => void;
  reorderLayer: (kind: 'panel' | 'text', id: string, dir: 'up' | 'down') => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;

  // Assets & Images
  addAssets: (assets: Asset[]) => void;
  removeAsset: (assetId: string) => void;
  assignImageToPanel: (panelId: string, assetId: string) => void;
  autoFillPanelsWithAssets: (assetIds: string[]) => number;
  updatePanelImageLive: (panelId: string, patch: Partial<PanelImage>) => void;
  updatePanelImage: (panelId: string, patch: Partial<PanelImage>) => void;
  clearPanelImage: (panelId: string) => void;

  // Text elements
  addTextElement: (kind: TextKind, x?: number, y?: number) => void;
  updateTextElementLive: (id: string, patch: Partial<TextElement>) => void;
  updateTextElement: (id: string, patch: Partial<TextElement>) => void;
  toggleTextLock: (id: string) => void;
  toggleTextHidden: (id: string) => void;
}

const initialProject = makeInitialProject();

let saveTimeout: ReturnType<typeof setTimeout> | null = null;
function scheduleSave(project: Project): void {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    saveProjectToDb(project).catch((err) => {
      console.error('Auto-save failed:', err);
    });
  }, 450);
}

function updateActivePage(
  project: Project,
  activePageId: string,
  updater: (page: Page) => Page
): Project {
  const nextPages = project.pages.map((p) => (p.id === activePageId ? updater(p) : p));
  const nextProject: Project = {
    ...project,
    pages: nextPages,
    updatedAt: Date.now(),
  };
  scheduleSave(nextProject);
  return nextProject;
}

function pushPast(
  past: ProjectSnapshot[],
  project: Project,
  activePageId: string
): ProjectSnapshot[] {
  const snap = createSnapshot(project, activePageId);
  const next = [...past, snap];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  project: initialProject,
  activePageId: initialProject.pages[0].id,
  isHydrated: false,

  past: [],
  future: [],

  tool: 'select',
  zoom: 0.58,
  pan: { x: 0, y: 0 },
  snapEnabled: true,
  showGuides: true,
  showReadingOrder: false,
  activeGuides: [],

  selectedPanelIds: [],
  selectedTextId: null,
  selectedVertexIndex: null,
  editingImagePanelId: null,
  editingTextId: null,

  hydrateFromDb: async () => {
    try {
      const saved = await loadProjectFromDb();
      if (saved && saved.pages.length > 0) {
        set({
          project: saved,
          activePageId: saved.pages[0].id,
          isHydrated: true,
          past: [],
          future: [],
        });
        return;
      }
    } catch (err) {
      console.error('Failed to load project from IndexedDB:', err);
    }
    set({ isHydrated: true });
    scheduleSave(get().project);
  },

  loadImportedProject: (imported, preferredPageId) => {
    const firstId =
      preferredPageId && imported.pages.some((p) => p.id === preferredPageId)
        ? preferredPageId
        : (imported.pages[0]?.id ?? '');
    const updated = { ...imported, updatedAt: Date.now() };
    scheduleSave(updated);
    set({
      project: updated,
      activePageId: firstId,
      past: [],
      future: [],
      selectedPanelIds: [],
      selectedTextId: null,
      selectedVertexIndex: null,
      editingImagePanelId: null,
      editingTextId: null,
    });
  },

  createNewProject: () => {
    const fresh = makeInitialProject();
    scheduleSave(fresh);
    set({
      project: fresh,
      activePageId: fresh.pages[0].id,
      past: [],
      future: [],
      selectedPanelIds: [],
      selectedTextId: null,
      selectedVertexIndex: null,
      editingImagePanelId: null,
      editingTextId: null,
    });
  },

  checkpoint: () => {
    const { project, activePageId, past } = get();
    set({
      past: pushPast(past, project, activePageId),
      future: [],
    });
  },

  undo: () => {
    const { past, future, project, activePageId } = get();
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    const currentSnap = createSnapshot(project, activePageId);
    const restoredProject: Project = {
      ...project,
      name: prev.name,
      pages: clonePages(prev.pages),
      assets: [...prev.assets],
      readingDirection: prev.readingDirection,
      updatedAt: Date.now(),
    };
    const nextActiveId = restoredProject.pages.some((p) => p.id === prev.activePageId)
      ? prev.activePageId
      : restoredProject.pages[0].id;
    scheduleSave(restoredProject);
    set({
      project: restoredProject,
      activePageId: nextActiveId,
      past: past.slice(0, -1),
      future: [currentSnap, ...future].slice(0, MAX_HISTORY),
      selectedPanelIds: [],
      selectedTextId: null,
      selectedVertexIndex: null,
      editingImagePanelId: null,
      editingTextId: null,
    });
  },

  redo: () => {
    const { past, future, project, activePageId } = get();
    if (future.length === 0) return;
    const next = future[0];
    const currentSnap = createSnapshot(project, activePageId);
    const restoredProject: Project = {
      ...project,
      name: next.name,
      pages: clonePages(next.pages),
      assets: [...next.assets],
      readingDirection: next.readingDirection,
      updatedAt: Date.now(),
    };
    const nextActiveId = restoredProject.pages.some((p) => p.id === next.activePageId)
      ? next.activePageId
      : restoredProject.pages[0].id;
    scheduleSave(restoredProject);
    set({
      project: restoredProject,
      activePageId: nextActiveId,
      past: [...past, currentSnap].slice(-MAX_HISTORY),
      future: future.slice(1),
      selectedPanelIds: [],
      selectedTextId: null,
      selectedVertexIndex: null,
      editingImagePanelId: null,
      editingTextId: null,
    });
  },

  setProjectName: (name) => {
    const { project, activePageId, past } = get();
    const nextProject = { ...project, name, updatedAt: Date.now() };
    scheduleSave(nextProject);
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  setReadingDirection: (readingDirection) => {
    const { project, activePageId, past } = get();
    const nextProject = { ...project, readingDirection, updatedAt: Date.now() };
    scheduleSave(nextProject);
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  setTool: (tool) =>
    set({
      tool,
      editingImagePanelId: null,
      editingTextId: null,
      selectedVertexIndex: null,
    }),

  setZoom: (zoom) => set({ zoom: Math.max(0.15, Math.min(3, zoom)) }),
  setPan: (pan) => set({ pan }),

  fitPageToViewport: (vw, vh) => {
    const { project, activePageId } = get();
    const page = project.pages.find((p) => p.id === activePageId);
    if (!page || vw <= 0 || vh <= 0) return;
    const pad = 72;
    const zx = (vw - pad) / page.size.w;
    const zy = (vh - pad) / page.size.h;
    const zoom = Math.max(0.18, Math.min(1.5, Math.min(zx, zy)));
    const pan = {
      x: (vw - page.size.w * zoom) / 2,
      y: (vh - page.size.h * zoom) / 2,
    };
    set({ zoom, pan });
  },

  toggleSnap: () => set((s) => ({ snapEnabled: !s.snapEnabled })),
  toggleGuides: () => set((s) => ({ showGuides: !s.showGuides })),
  toggleReadingOrder: () => set((s) => ({ showReadingOrder: !s.showReadingOrder })),
  setActiveGuides: (activeGuides) => set({ activeGuides }),

  selectPanel: (id, additive = false) =>
    set((s) => {
      if (additive) {
        const exists = s.selectedPanelIds.includes(id);
        return {
          selectedPanelIds: exists
            ? s.selectedPanelIds.filter((x) => x !== id)
            : [...s.selectedPanelIds, id],
          selectedTextId: null,
          selectedVertexIndex: null,
          editingImagePanelId: null,
        };
      }
      return {
        selectedPanelIds: [id],
        selectedTextId: null,
        selectedVertexIndex: null,
        editingImagePanelId: s.editingImagePanelId === id ? id : null,
      };
    }),

  selectText: (id) =>
    set({
      selectedTextId: id,
      selectedPanelIds: [],
      selectedVertexIndex: null,
      editingImagePanelId: null,
    }),

  selectVertex: (index) => set({ selectedVertexIndex: index }),

  clearSelection: () =>
    set({
      selectedPanelIds: [],
      selectedTextId: null,
      selectedVertexIndex: null,
      editingImagePanelId: null,
      editingTextId: null,
    }),

  setEditingImagePanel: (id) => set({ editingImagePanelId: id }),
  setEditingTextId: (id) => set({ editingTextId: id }),

  setActivePage: (pageId) =>
    set({
      activePageId: pageId,
      selectedPanelIds: [],
      selectedTextId: null,
      selectedVertexIndex: null,
      editingImagePanelId: null,
      editingTextId: null,
    }),

  addPage: (presetId) => {
    const { project, activePageId, past } = get();
    const current = project.pages.find((p) => p.id === activePageId);
    const chosenPreset = presetId ?? current?.size.preset ?? 'us-comic';
    const newPage = makeStarterPage(`Page ${project.pages.length + 1}`, chosenPreset);
    const nextProject = {
      ...project,
      pages: [...project.pages, newPage],
      updatedAt: Date.now(),
    };
    scheduleSave(nextProject);
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      activePageId: newPage.id,
      selectedPanelIds: [],
      selectedTextId: null,
    });
  },

  duplicatePage: (pageId) => {
    const { project, activePageId, past } = get();
    const idx = project.pages.findIndex((p) => p.id === pageId);
    if (idx < 0) return;
    const src = project.pages[idx];
    const copy: Page = {
      ...structuredClone(src),
      id: `page-${crypto.randomUUID()}`,
      name: `${src.name} Copy`,
      panels: src.panels.map((pnl) => ({
        ...structuredClone(pnl),
        id: `panel-${crypto.randomUUID()}`,
      })),
      texts: src.texts.map((txt) => ({
        ...structuredClone(txt),
        id: `text-${crypto.randomUUID()}`,
      })),
    };
    const nextPages = [...project.pages];
    nextPages.splice(idx + 1, 0, copy);
    const nextProject = { ...project, pages: nextPages, updatedAt: Date.now() };
    scheduleSave(nextProject);
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      activePageId: copy.id,
      selectedPanelIds: [],
      selectedTextId: null,
    });
  },

  deletePage: (pageId) => {
    const { project, activePageId, past } = get();
    if (project.pages.length <= 1) return;
    const idx = project.pages.findIndex((p) => p.id === pageId);
    if (idx < 0) return;
    const nextPages = project.pages.filter((p) => p.id !== pageId);
    const nextActive =
      activePageId === pageId
        ? nextPages[Math.min(idx, nextPages.length - 1)].id
        : activePageId;
    const nextProject = { ...project, pages: nextPages, updatedAt: Date.now() };
    scheduleSave(nextProject);
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      activePageId: nextActive,
      selectedPanelIds: [],
      selectedTextId: null,
    });
  },

  reorderPages: (fromIdx, toIdx) => {
    const { project, activePageId, past } = get();
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= project.pages.length ||
      toIdx >= project.pages.length
    ) {
      return;
    }
    const nextPages = [...project.pages];
    const [moved] = nextPages.splice(fromIdx, 1);
    nextPages.splice(toIdx, 0, moved);
    const nextProject = { ...project, pages: nextPages, updatedAt: Date.now() };
    scheduleSave(nextProject);
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  setPageSize: (presetId) => {
    const { project, activePageId, past } = get();
    const newSize = { ...PAGE_PRESETS[presetId] };
    const nextProject = updateActivePage(project, activePageId, (page) => {
      const sx = newSize.w / page.size.w;
      const sy = newSize.h / page.size.h;
      return {
        ...page,
        size: newSize,
        panels: page.panels.map((panel) => ({
          ...panel,
          points: panel.points.map((pt) => ({
            x: Math.round(pt.x * sx * 10) / 10,
            y: Math.round(pt.y * sy * 10) / 10,
            cp1: pt.cp1
              ? {
                  x: Math.round(pt.cp1.x * sx * 10) / 10,
                  y: Math.round(pt.cp1.y * sy * 10) / 10,
                }
              : undefined,
            cp2: pt.cp2
              ? {
                  x: Math.round(pt.cp2.x * sx * 10) / 10,
                  y: Math.round(pt.cp2.y * sy * 10) / 10,
                }
              : undefined,
          })),
        })),
        texts: page.texts.map((t) => ({
          ...t,
          x: Math.round(t.x * sx),
          y: Math.round(t.y * sy),
          tail: t.tail
            ? { x: Math.round(t.tail.x * sx), y: Math.round(t.tail.y * sy) }
            : undefined,
        })),
      };
    });
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  setPageMargins: (bleed, margin) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (page) => ({
      ...page,
      bleed,
      margin,
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  setPageGutterLive: (gutter) => {
    const { project, activePageId } = get();
    const nextProject = updateActivePage(project, activePageId, (page) => {
      const updatedPanels = applyGutterToPanels(
        page.panels,
        page.size.w,
        page.size.h,
        page.margin,
        page.gutter,
        gutter
      );
      return {
        ...page,
        gutter,
        panels: updatedPanels,
      };
    });
    set({ project: nextProject });
  },

  addShapePreset: (preset, cx, cy) => {
    const { project, activePageId, past } = get();
    const page = project.pages.find((p) => p.id === activePageId);
    if (!page) return;
    const centerX = cx ?? page.size.w / 2;
    const centerY = cy ?? page.size.h / 2;
    const w = Math.min(page.size.w * 0.42, 340);
    const h = Math.min(page.size.h * 0.28, 300);
    const pts = createShapePreset(preset, centerX, centerY, w, h);
    const maxZ = page.panels.reduce((m, p) => Math.max(m, p.z), 0);
    const newPanel = makeDefaultPanel(pts, maxZ + 1);
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: [...pg.panels, newPanel],
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      selectedPanelIds: [newPanel.id],
      selectedTextId: null,
      tool: 'select',
    });
  },

  applyGridPreset: (preset) => {
    const { project, activePageId, past } = get();
    const meta = GRID_PRESETS.find((m) => m.id === preset);
    const nextProject = updateActivePage(project, activePageId, (pg) => {
      const polys = createGridPreset(
        preset,
        pg.margin,
        pg.margin,
        pg.size.w - pg.margin * 2,
        pg.size.h - pg.margin * 2,
        pg.gutter,
        { w: pg.size.w, h: pg.size.h, bleed: pg.bleed }
      );
      return {
        ...pg,
        panels: polys.map((pts, i) =>
          makeDefaultPanel(
            pts,
            i + 1,
            meta?.defaultBorderWidth !== undefined
              ? { width: meta.defaultBorderWidth }
              : undefined
          )
        ),
      };
    });
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      selectedPanelIds: [],
      selectedVertexIndex: null,
    });
  },

  flipPageLayoutHorizontally: () => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => {
      const pw = pg.size.w;
      return {
        ...pg,
        panels: pg.panels.map((p) => ({
          ...p,
          points: mirrorPointsHorizontally(p.points, pw),
        })),
        texts: pg.texts.map((t) => ({
          ...t,
          x: Math.round(pw - t.x - t.w),
          tail: t.tail
            ? { x: Math.round(pw - t.tail.x), y: t.tail.y }
            : undefined,
        })),
      };
    });
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  makePanelTachikiri: (panelId) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => {
      const m = pg.margin;
      const b = pg.bleed;
      const tol = 14;
      return {
        ...pg,
        panels: pg.panels.map((p) => {
          if (p.id !== panelId || p.locked) return p;
          return {
            ...p,
            points: p.points.map((pt) => ({
              ...pt,
              x:
                Math.abs(pt.x - m) < tol || pt.x <= 0
                  ? -b
                  : Math.abs(pt.x - (pg.size.w - m)) < tol || pt.x >= pg.size.w
                    ? pg.size.w + b
                    : pt.x,
              y:
                Math.abs(pt.y - m) < tol || pt.y <= 0
                  ? -b
                  : Math.abs(pt.y - (pg.size.h - m)) < tol || pt.y >= pg.size.h
                    ? pg.size.h + b
                    : pt.y,
            })),
          };
        }),
      };
    });
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  addFreeformPanel: (points) => {
    if (points.length < 3 || polygonArea(points) < 120) return;
    const { project, activePageId, past } = get();
    const page = project.pages.find((p) => p.id === activePageId);
    if (!page) return;
    const maxZ = page.panels.reduce((m, p) => Math.max(m, p.z), 0);
    const newPanel = makeDefaultPanel(points, maxZ + 1);
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: [...pg.panels, newPanel],
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      selectedPanelIds: [newPanel.id],
      selectedTextId: null,
    });
  },

  slicePanelsAtLine: (start, end) => {
    const { project, activePageId, past } = get();
    const page = project.pages.find((p) => p.id === activePageId);
    if (!page) return false;

    let didSlice = false;
    let maxZ = page.panels.reduce((m, p) => Math.max(m, p.z), 0);
    const nextPanels: Panel[] = [];
    const createdIds: string[] = [];

    for (const panel of page.panels) {
      if (panel.locked || panel.hidden) {
        nextPanels.push(panel);
        continue;
      }
      const pieces = slicePolygon(panel.points, start, end, page.gutter);
      if (!pieces || pieces.length < 2) {
        nextPanels.push(panel);
        continue;
      }

      didSlice = true;
      // Preserve image on the largest resulting piece
      let largestIdx = 0;
      let largestArea = -1;
      pieces.forEach((pts, idx) => {
        const a = polygonArea(pts);
        if (a > largestArea) {
          largestArea = a;
          largestIdx = idx;
        }
      });

      pieces.forEach((pts, idx) => {
        const id = idx === 0 ? panel.id : `panel-${crypto.randomUUID()}`;
        createdIds.push(id);
        nextPanels.push({
          id,
          points: pts,
          border: { ...panel.border },
          z: idx === 0 ? panel.z : ++maxZ,
          locked: false,
          hidden: false,
          image: idx === largestIdx && panel.image ? { ...panel.image } : undefined,
        });
      });
    }

    if (!didSlice) return false;

    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: nextPanels,
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      selectedPanelIds: createdIds.slice(0, 2),
      selectedVertexIndex: null,
    });
    return true;
  },

  mergeSelectedPanels: () => {
    const { project, activePageId, selectedPanelIds, past } = get();
    if (selectedPanelIds.length < 2) return false;
    const page = project.pages.find((p) => p.id === activePageId);
    if (!page) return false;

    const targets = page.panels.filter(
      (p) => selectedPanelIds.includes(p.id) && !p.locked && !p.hidden
    );
    if (targets.length < 2) return false;

    const mergedPoints = mergePolygons(
      targets.map((p) => p.points),
      page.gutter
    );
    if (!mergedPoints) return false;

    const primary = targets[0];
    const imageDonor = targets.find((t) => t.image)?.image;
    const mergedPanel: Panel = {
      id: `panel-${crypto.randomUUID()}`,
      points: mergedPoints,
      border: { ...primary.border },
      z: Math.max(...targets.map((t) => t.z)),
      locked: false,
      hidden: false,
      image: imageDonor ? { ...imageDonor } : undefined,
    };

    const targetIdSet = new Set(targets.map((t) => t.id));
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: [...pg.panels.filter((p) => !targetIdSet.has(p.id)), mergedPanel],
    }));

    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      selectedPanelIds: [mergedPanel.id],
      selectedVertexIndex: null,
      tool: 'select',
    });
    return true;
  },

  translatePanelsLive: (panelIds, dx, dy) => {
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return;
    const { project, activePageId } = get();
    const idSet = new Set(panelIds);
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) =>
        idSet.has(p.id) && !p.locked
          ? { ...p, points: translatePoints(p.points, dx, dy) }
          : p
      ),
    }));
    set({ project: nextProject });
  },

  updatePanelPointsLive: (panelId, points) => {
    const { project, activePageId } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) => (p.id === panelId ? { ...p, points } : p)),
    }));
    set({ project: nextProject });
  },

  insertPanelVertex: (panelId, edgeIndex, point) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) => {
        if (p.id !== panelId || p.locked) return p;
        const nextPts = [...p.points];
        nextPts.splice(edgeIndex + 1, 0, { x: point.x, y: point.y });
        return { ...p, points: nextPts };
      }),
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      selectedVertexIndex: edgeIndex + 1,
    });
  },

  deleteSelectedVertex: () => {
    const { project, activePageId, selectedPanelIds, selectedVertexIndex, past } = get();
    if (selectedPanelIds.length !== 1 || selectedVertexIndex === null) return;
    const targetId = selectedPanelIds[0];
    const page = project.pages.find((p) => p.id === activePageId);
    const panel = page?.panels.find((p) => p.id === targetId);
    if (!panel || panel.locked || panel.points.length <= 3) return;

    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) => {
        if (p.id !== targetId) return p;
        const nextPts = p.points.filter((_, i) => i !== selectedVertexIndex);
        return { ...p, points: nextPts };
      }),
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      selectedVertexIndex: null,
    });
  },

  toggleVertexCurve: (panelId, vertexIndex) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) => {
        if (p.id !== panelId || p.locked) return p;
        const n = p.points.length;
        const prev = p.points[(vertexIndex - 1 + n) % n];
        const curr = p.points[vertexIndex];
        const next = p.points[(vertexIndex + 1) % n];
        const hasCurve = Boolean(curr.cp1 || curr.cp2);

        const nextPts = p.points.map((pt, i) => {
          if (i !== vertexIndex) return pt;
          if (hasCurve) {
            return { x: pt.x, y: pt.y };
          }
          // Generate smooth symmetric tangent handles parallel to (next - prev)
          const tx = (next.x - prev.x) * 0.22;
          const ty = (next.y - prev.y) * 0.22;
          return {
            x: pt.x,
            y: pt.y,
            cp1: { x: Math.round(pt.x - tx), y: Math.round(pt.y - ty) },
            cp2: { x: Math.round(pt.x + tx), y: Math.round(pt.y + ty) },
          };
        });
        return { ...p, points: nextPts };
      }),
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  updatePanelBorder: (panelId, patch) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) =>
        p.id === panelId ? { ...p, border: { ...p.border, ...patch } } : p
      ),
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  togglePanelLock: (panelId) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) =>
        p.id === panelId ? { ...p, locked: !p.locked } : p
      ),
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  togglePanelHidden: (panelId) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) =>
        p.id === panelId ? { ...p, hidden: !p.hidden } : p
      ),
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  reorderLayer: (kind, id, dir) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => {
      if (kind === 'panel') {
        const sorted = [...pg.panels].sort((a, b) => a.z - b.z);
        const idx = sorted.findIndex((p) => p.id === id);
        if (idx < 0) return pg;
        const swapIdx = dir === 'up' ? idx + 1 : idx - 1;
        if (swapIdx < 0 || swapIdx >= sorted.length) return pg;
        const [item] = sorted.splice(idx, 1);
        sorted.splice(swapIdx, 0, item);
        return {
          ...pg,
          panels: sorted.map((p, i) => ({ ...p, z: i + 1 })),
        };
      } else {
        const sorted = [...pg.texts].sort((a, b) => a.z - b.z);
        const idx = sorted.findIndex((t) => t.id === id);
        if (idx < 0) return pg;
        const swapIdx = dir === 'up' ? idx + 1 : idx - 1;
        if (swapIdx < 0 || swapIdx >= sorted.length) return pg;
        const [item] = sorted.splice(idx, 1);
        sorted.splice(swapIdx, 0, item);
        return {
          ...pg,
          texts: sorted.map((t, i) => ({ ...t, z: i + 1 })),
        };
      }
    });
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  duplicateSelected: () => {
    const { project, activePageId, selectedPanelIds, selectedTextId, past } = get();
    const page = project.pages.find((p) => p.id === activePageId);
    if (!page) return;

    if (selectedPanelIds.length > 0) {
      let maxZ = page.panels.reduce((m, p) => Math.max(m, p.z), 0);
      const dupes: Panel[] = [];
      for (const pid of selectedPanelIds) {
        const src = page.panels.find((p) => p.id === pid);
        if (!src) continue;
        dupes.push({
          ...structuredClone(src),
          id: `panel-${crypto.randomUUID()}`,
          points: translatePoints(src.points, 28, 28),
          z: ++maxZ,
          locked: false,
        });
      }
      if (dupes.length === 0) return;
      const nextProject = updateActivePage(project, activePageId, (pg) => ({
        ...pg,
        panels: [...pg.panels, ...dupes],
      }));
      set({
        past: pushPast(past, project, activePageId),
        future: [],
        project: nextProject,
        selectedPanelIds: dupes.map((d) => d.id),
      });
    } else if (selectedTextId) {
      const src = page.texts.find((t) => t.id === selectedTextId);
      if (!src) return;
      const maxZ = page.texts.reduce((m, t) => Math.max(m, t.z), 0);
      const copy: TextElement = {
        ...structuredClone(src),
        id: `text-${crypto.randomUUID()}`,
        x: src.x + 28,
        y: src.y + 28,
        z: maxZ + 1,
        tail: src.tail ? { x: src.tail.x + 28, y: src.tail.y + 28 } : undefined,
      };
      const nextProject = updateActivePage(project, activePageId, (pg) => ({
        ...pg,
        texts: [...pg.texts, copy],
      }));
      set({
        past: pushPast(past, project, activePageId),
        future: [],
        project: nextProject,
        selectedTextId: copy.id,
      });
    }
  },

  deleteSelected: () => {
    const {
      project,
      activePageId,
      selectedPanelIds,
      selectedTextId,
      selectedVertexIndex,
      past,
    } = get();

    // If a specific vertex is selected, delete the vertex instead of the whole panel
    if (selectedPanelIds.length === 1 && selectedVertexIndex !== null) {
      get().deleteSelectedVertex();
      return;
    }

    if (selectedPanelIds.length === 0 && !selectedTextId) return;
    const idSet = new Set(selectedPanelIds);

    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.filter((p) => !idSet.has(p.id) || p.locked),
      texts: pg.texts.filter((t) => t.id !== selectedTextId || t.locked),
    }));

    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      selectedPanelIds: [],
      selectedTextId: null,
      selectedVertexIndex: null,
      editingImagePanelId: null,
    });
  },

  addAssets: (newAssets) => {
    if (newAssets.length === 0) return;
    const { project, activePageId, past } = get();
    const nextProject: Project = {
      ...project,
      assets: [...newAssets, ...project.assets],
      updatedAt: Date.now(),
    };
    scheduleSave(nextProject);
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  removeAsset: (assetId) => {
    const { project, activePageId, past } = get();
    const nextProject: Project = {
      ...project,
      assets: project.assets.filter((a) => a.id !== assetId),
      pages: project.pages.map((pg) => ({
        ...pg,
        panels: pg.panels.map((p) =>
          p.image?.assetId === assetId ? { ...p, image: undefined } : p
        ),
      })),
      updatedAt: Date.now(),
    };
    scheduleSave(nextProject);
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  assignImageToPanel: (panelId, assetId) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) =>
        p.id === panelId && !p.locked
          ? {
              ...p,
              image: {
                assetId,
                offsetX: 0,
                offsetY: 0,
                scale: 1,
                rotation: 0,
                flipX: false,
                fit: 'fill',
                filter: 'none',
              },
            }
          : p
      ),
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      selectedPanelIds: [panelId],
    });
  },

  autoFillPanelsWithAssets: (assetIds) => {
    if (assetIds.length === 0) return 0;
    const { project, activePageId, past } = get();
    const page = project.pages.find((p) => p.id === activePageId);
    if (!page) return 0;

    const ordered = sortPanelsReadingOrder(
      page.panels.filter((p) => !p.locked && !p.hidden && !p.image),
      project.readingDirection
    );
    if (ordered.length === 0) return 0;

    const assignments = new Map<string, string>();
    const count = Math.min(ordered.length, assetIds.length);
    for (let i = 0; i < count; i++) {
      assignments.set(ordered[i].id, assetIds[i]);
    }

    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) => {
        const assetId = assignments.get(p.id);
        if (!assetId) return p;
        return {
          ...p,
          image: {
            assetId,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
            rotation: 0,
            flipX: false,
            fit: 'fill',
            filter: 'none',
          },
        };
      }),
    }));

    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
    return count;
  },

  updatePanelImageLive: (panelId, patch) => {
    const { project, activePageId } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) =>
        p.id === panelId && p.image
          ? { ...p, image: { ...p.image, ...patch } }
          : p
      ),
    }));
    set({ project: nextProject });
  },

  updatePanelImage: (panelId, patch) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) =>
        p.id === panelId && p.image
          ? { ...p, image: { ...p.image, ...patch } }
          : p
      ),
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  clearPanelImage: (panelId) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      panels: pg.panels.map((p) =>
        p.id === panelId ? { ...p, image: undefined } : p
      ),
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      editingImagePanelId: null,
    });
  },

  addTextElement: (kind, x, y) => {
    const { project, activePageId, past } = get();
    const page = project.pages.find((p) => p.id === activePageId);
    if (!page) return;
    const w = kind === 'sfx' ? 210 : kind === 'caption' ? 240 : 210;
    const h = kind === 'sfx' ? 84 : kind === 'caption' ? 84 : 115;
    const tx = (x ?? page.size.w / 2) - w / 2;
    const ty = (y ?? page.size.h / 2) - h / 2;
    const maxZ = page.texts.reduce((m, t) => Math.max(m, t.z), 0);

    const defaultTexts: Record<TextKind, string> = {
      speech: 'Wait... did you hear that?',
      shout: 'WATCH OUT!',
      thought: 'Something feels off here...',
      whisper: 'keep your voice down...',
      caption: 'MEANWHILE, ACROSS TOWN...',
      sfx: 'KRAAAK!',
    };

    const hasTail =
      kind === 'speech' ||
      kind === 'shout' ||
      kind === 'thought' ||
      kind === 'whisper';

    const newText: TextElement = {
      id: `text-${crypto.randomUUID()}`,
      kind,
      text: defaultTexts[kind],
      x: Math.round(tx),
      y: Math.round(ty),
      w,
      h,
      z: maxZ + 1,
      style: defaultTextStyleForKind(kind),
      tail: hasTail
        ? { x: Math.round(tx + w * 0.3), y: Math.round(ty + h + 46) }
        : undefined,
    };

    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      texts: [...pg.texts, newText],
    }));

    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
      selectedTextId: newText.id,
      selectedPanelIds: [],
      tool: 'select',
    });
  },

  updateTextElementLive: (id, patch) => {
    const { project, activePageId } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      texts: pg.texts.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
    set({ project: nextProject });
  },

  updateTextElement: (id, patch) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      texts: pg.texts.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  toggleTextLock: (id) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      texts: pg.texts.map((t) =>
        t.id === id ? { ...t, locked: !t.locked } : t
      ),
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },

  toggleTextHidden: (id) => {
    const { project, activePageId, past } = get();
    const nextProject = updateActivePage(project, activePageId, (pg) => ({
      ...pg,
      texts: pg.texts.map((t) =>
        t.id === id ? { ...t, hidden: !t.hidden } : t
      ),
    }));
    set({
      past: pushPast(past, project, activePageId),
      future: [],
      project: nextProject,
    });
  },
}));

export function getActivePage(state: EditorState): Page {
  return (
    state.project.pages.find((p) => p.id === state.activePageId) ??
    state.project.pages[0]
  );
}

/**
 * Helper to compute bounding box center for a panel without React dependencies.
 */
export function getPanelCenter(panel: Panel): { cx: number; cy: number } {
  const box = getPointsBBox(panel.points);
  return { cx: box.cx, cy: box.cy };
}
