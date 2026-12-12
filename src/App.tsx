import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { ComicCanvas } from './canvas/ComicCanvas';
import { useEditorStore } from './store/useEditorStore';
import { ExportModal } from './ui/ExportModal';
import { LayoutPresetsModal } from './ui/LayoutPresetsModal';
import { LeftToolbar } from './ui/LeftToolbar';
import { PageStrip } from './ui/PageStrip';
import { RightInspector } from './ui/RightInspector';
import { TopBar } from './ui/TopBar';

interface WorkspaceLayoutState {
  leftOpen: boolean;
  rightOpen: boolean;
  bottomOpen: boolean;
  leftWidth: number;
  rightWidth: number;
  bottomHeight: number;
}

const DEFAULT_LAYOUT: WorkspaceLayoutState = {
  leftOpen: true,
  rightOpen: true,
  bottomOpen: true,
  leftWidth: 224,
  rightWidth: 288,
  bottomHeight: 112,
};

const LAYOUT_STORAGE_KEY = 'panelforge-workspace-layout';

function loadWorkspaceLayout(): WorkspaceLayoutState {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<WorkspaceLayoutState>;
    return {
      leftOpen: parsed.leftOpen ?? DEFAULT_LAYOUT.leftOpen,
      rightOpen: parsed.rightOpen ?? DEFAULT_LAYOUT.rightOpen,
      bottomOpen: parsed.bottomOpen ?? DEFAULT_LAYOUT.bottomOpen,
      leftWidth: Math.max(176, Math.min(380, parsed.leftWidth ?? DEFAULT_LAYOUT.leftWidth)),
      rightWidth: Math.max(230, Math.min(480, parsed.rightWidth ?? DEFAULT_LAYOUT.rightWidth)),
      bottomHeight: Math.max(76, Math.min(240, parsed.bottomHeight ?? DEFAULT_LAYOUT.bottomHeight)),
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export default function App() {
  const [exportOpen, setExportOpen] = useState(false);
  const [layoutsOpen, setLayoutsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [layout, setLayout] = useState<WorkspaceLayoutState>(loadWorkspaceLayout);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);

  const isHydrated = useEditorStore((s) => s.isHydrated);
  const hydrateFromDb = useEditorStore((s) => s.hydrateFromDb);
  const fitPageToViewport = useEditorStore((s) => s.fitPageToViewport);

  useEffect(() => {
    hydrateFromDb();
  }, [hydrateFromDb]);

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(layout));
    } catch {
      // Ignore storage quota errors
    }
  }, [layout]);

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const handleFitViewport = useCallback(() => {
    const el = canvasHostRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    fitPageToViewport(rect.width, rect.height);
  }, [fitPageToViewport]);

  const handleTogglePanel = useCallback((panel: 'left' | 'right' | 'bottom') => {
    setLayout((prev) => {
      if (panel === 'left') return { ...prev, leftOpen: !prev.leftOpen };
      if (panel === 'right') return { ...prev, rightOpen: !prev.rightOpen };
      return { ...prev, bottomOpen: !prev.bottomOpen };
    });
  }, []);

  const startResize = useCallback(
    (target: 'left' | 'right' | 'bottom', e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const origLeft = layout.leftWidth;
      const origRight = layout.rightWidth;
      const origBottom = layout.bottomHeight;

      const onMove = (me: MouseEvent) => {
        if (target === 'left') {
          const next = Math.max(176, Math.min(380, origLeft + (me.clientX - startX)));
          setLayout((prev) => ({ ...prev, leftWidth: Math.round(next) }));
        } else if (target === 'right') {
          const next = Math.max(230, Math.min(480, origRight - (me.clientX - startX)));
          setLayout((prev) => ({ ...prev, rightWidth: Math.round(next) }));
        } else {
          const next = Math.max(76, Math.min(240, origBottom - (me.clientY - startY)));
          setLayout((prev) => ({ ...prev, bottomHeight: Math.round(next) }));
        }
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [layout.leftWidth, layout.rightWidth, layout.bottomHeight]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (inInput) return;

      const store = useEditorStore.getState();
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          store.redo();
        } else {
          store.undo();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        store.redo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        store.duplicateSelected();
        return;
      }

      if (mod) return;

      // Backslash (\) or Tab toggles Focus Mode (hide/restore all side & bottom panels)
      if (e.key === '\\' || e.key === 'Tab') {
        e.preventDefault();
        setLayout((prev) => {
          const anyOpen = prev.leftOpen || prev.rightOpen || prev.bottomOpen;
          return {
            ...prev,
            leftOpen: !anyOpen,
            rightOpen: !anyOpen,
            bottomOpen: !anyOpen,
          };
        });
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'v':
          store.setTool('select');
          break;
        case 'p':
          store.setTool('pen');
          break;
        case 's':
          store.setTool('slice');
          break;
        case 't':
          store.setTool('text');
          break;
        case 'm':
          if (store.selectedPanelIds.length >= 2) {
            store.mergeSelectedPanels();
          } else {
            store.setTool('merge');
          }
          break;
        case 'g':
          store.toggleSnap();
          break;
        case 'delete':
        case 'backspace':
          e.preventDefault();
          store.deleteSelected();
          break;
        case '=':
        case '+':
          e.preventDefault();
          store.setZoom(store.zoom + 0.12);
          break;
        case '-':
          e.preventDefault();
          store.setZoom(store.zoom - 0.12);
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!isHydrated) {
    return (
      <div className="h-screen w-screen bg-[#0B0D11] flex items-center justify-center text-sm text-slate-400">
        Loading PanelForge workspace...
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#0B0D11] text-[#E6E9EF]">
      <TopBar
        onOpenExport={() => setExportOpen(true)}
        onFitViewport={handleFitViewport}
        onNotify={showNotice}
        panelVisibility={{
          left: layout.leftOpen,
          right: layout.rightOpen,
          bottom: layout.bottomOpen,
        }}
        onTogglePanel={handleTogglePanel}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {layout.leftOpen && (
          <>
            <LeftToolbar
              onOpenLayouts={() => setLayoutsOpen(true)}
              width={layout.leftWidth}
            />
            <div
              role="separator"
              aria-orientation="vertical"
              title="Drag to resize left panel (double-click to reset)"
              onMouseDown={(e) => startResize('left', e)}
              onDoubleClick={() =>
                setLayout((prev) => ({
                  ...prev,
                  leftWidth: DEFAULT_LAYOUT.leftWidth,
                }))
              }
              className="group relative w-1.5 shrink-0 bg-transparent hover:bg-amber-500/40 cursor-col-resize transition-colors flex items-center justify-center"
            >
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => handleTogglePanel('left')}
                title="Hide Left Toolbar"
                className="opacity-0 group-hover:opacity-100 absolute top-3 -right-2.5 z-20 h-6 w-5 rounded bg-[#1A1E28] border border-[#2F3644] text-slate-300 hover:text-white flex items-center justify-center shadow"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}

        <main ref={canvasHostRef} className="relative flex-1 min-w-0 h-full flex">
          <ComicCanvas />

          {/* Edge quick-restore buttons when panels are hidden */}
          {!layout.leftOpen && (
            <button
              type="button"
              onClick={() => handleTogglePanel('left')}
              title="Show Left Toolbar"
              className="absolute left-0 top-3 z-20 h-8 w-5 rounded-r-md bg-[#161A22]/90 border border-l-0 border-[#2A303C] text-slate-300 hover:text-amber-300 hover:bg-[#1E2430] flex items-center justify-center transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}

          {!layout.rightOpen && (
            <button
              type="button"
              onClick={() => handleTogglePanel('right')}
              title="Show Right Inspector"
              className="absolute right-0 top-3 z-20 h-8 w-5 rounded-l-md bg-[#161A22]/90 border border-r-0 border-[#2A303C] text-slate-300 hover:text-amber-300 hover:bg-[#1E2430] flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}

          {!layout.bottomOpen && (
            <button
              type="button"
              onClick={() => handleTogglePanel('bottom')}
              title="Show Bottom Page Strip"
              className="absolute bottom-0 right-4 z-20 h-5 w-10 rounded-t-md bg-[#161A22]/90 border border-b-0 border-[#2A303C] text-slate-300 hover:text-amber-300 hover:bg-[#1E2430] flex items-center justify-center transition-colors"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          )}
        </main>

        {layout.rightOpen && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              title="Drag to resize right inspector (double-click to reset)"
              onMouseDown={(e) => startResize('right', e)}
              onDoubleClick={() =>
                setLayout((prev) => ({
                  ...prev,
                  rightWidth: DEFAULT_LAYOUT.rightWidth,
                }))
              }
              className="group relative w-1.5 shrink-0 bg-transparent hover:bg-amber-500/40 cursor-col-resize transition-colors flex items-center justify-center"
            >
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => handleTogglePanel('right')}
                title="Hide Right Inspector"
                className="opacity-0 group-hover:opacity-100 absolute top-3 -left-2.5 z-20 h-6 w-5 rounded bg-[#1A1E28] border border-[#2F3644] text-slate-300 hover:text-white flex items-center justify-center shadow"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <RightInspector width={layout.rightWidth} />
          </>
        )}

        {toast && (
          <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-[#161A22] border border-emerald-500/50 px-4 py-2 text-xs font-medium text-emerald-200 shadow-xl">
            {toast}
          </div>
        )}
      </div>

      {layout.bottomOpen && (
        <>
          <div
            role="separator"
            aria-orientation="horizontal"
            title="Drag to resize page strip (double-click to reset)"
            onMouseDown={(e) => startResize('bottom', e)}
            onDoubleClick={() =>
              setLayout((prev) => ({
                ...prev,
                bottomHeight: DEFAULT_LAYOUT.bottomHeight,
              }))
            }
            className="group relative h-1.5 shrink-0 bg-transparent hover:bg-amber-500/40 cursor-row-resize transition-colors flex items-center justify-center"
          >
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => handleTogglePanel('bottom')}
              title="Hide Bottom Page Strip"
              className="opacity-0 group-hover:opacity-100 absolute right-4 -top-2.5 z-20 h-5 w-8 rounded bg-[#1A1E28] border border-[#2F3644] text-slate-300 hover:text-white flex items-center justify-center shadow"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
          <PageStrip height={layout.bottomHeight} />
        </>
      )}

      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <LayoutPresetsModal
        open={layoutsOpen}
        onClose={() => setLayoutsOpen(false)}
      />
    </div>
  );
}
