import React, { useRef, useState } from 'react';
import {
  Download,
  FilePlus2,
  FolderOpen,
  Maximize2,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PAGE_PRESETS, type PagePresetId } from '../types/comic';
import { exportProjectAsZip, importProjectFromZip } from '../storage/export';
import { getActivePage, useEditorStore } from '../store/useEditorStore';

interface TopBarProps {
  onOpenExport: () => void;
  onFitViewport: () => void;
  onNotify: (msg: string) => void;
  panelVisibility: {
    left: boolean;
    right: boolean;
    bottom: boolean;
  };
  onTogglePanel: (panel: 'left' | 'right' | 'bottom') => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  onOpenExport,
  onFitViewport,
  onNotify,
  panelVisibility,
  onTogglePanel,
}) => {
  const project = useEditorStore((s) => s.project);
  const activePageId = useEditorStore((s) => s.activePageId);
  const activePage = useEditorStore(getActivePage);
  const pastCount = useEditorStore((s) => s.past.length);
  const futureCount = useEditorStore((s) => s.future.length);
  const zoom = useEditorStore((s) => s.zoom);

  const setProjectName = useEditorStore((s) => s.setProjectName);
  const setReadingDirection = useEditorStore((s) => s.setReadingDirection);
  const setPageSize = useEditorStore((s) => s.setPageSize);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const setZoom = useEditorStore((s) => s.setZoom);
  const loadImportedProject = useEditorStore((s) => s.loadImportedProject);
  const createNewProject = useEditorStore((s) => s.createNewProject);

  const [editingTitle, setEditingTitle] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImportProject = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { project: loaded, activePageId: targetPageId } =
        await importProjectFromZip(file);
      loadImportedProject(loaded, targetPageId);
      onNotify(
        `Opened "${loaded.name}" (${loaded.pages.length} pages, ${loaded.assets.length} images)`
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Could not open project file'
      );
    }
  };

  const handleSaveProject = async () => {
    setSaving(true);
    try {
      await exportProjectAsZip(project, activePageId);
      onNotify(
        `Saved "${project.name}.panelforge" (${project.pages.length} pages, ${project.assets.length} images)`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <header className="h-12 shrink-0 flex items-center justify-between gap-4 px-4 bg-[#13161E] border-b border-[#252A34]">
      {/* Zone 1: Brand + Project Title */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          PanelForge
        </span>
        <span className="text-slate-600 select-none">/</span>
        {editingTitle ? (
          <input
            autoFocus
            defaultValue={project.name}
            onBlur={(e) => {
              const val = e.target.value.trim();
              if (val) setProjectName(val);
              setEditingTitle(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const val = e.currentTarget.value.trim();
                if (val) setProjectName(val);
                setEditingTitle(false);
              } else if (e.key === 'Escape') {
                setEditingTitle(false);
              }
            }}
            className="bg-[#0B0D11] border border-amber-500/70 rounded px-2 py-0.5 text-sm text-white outline-none w-44"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingTitle(true)}
            title="Click to rename project"
            className="text-sm font-medium text-slate-200 hover:text-white truncate max-w-[180px] text-left cursor-text"
          >
            {project.name}
          </button>
        )}
      </div>

      {/* Zone 2: Page Preset, Reading Direction, Undo/Redo, Zoom */}
      <div className="flex items-center gap-3 shrink-0">
        <select
          aria-label="Page Size Preset"
          value={activePage.size.preset}
          onChange={(e) => setPageSize(e.target.value as PagePresetId)}
          className="h-8 rounded-md bg-[#1A1E28] border border-[#2A303C] px-2 text-xs text-slate-200 outline-none focus:border-amber-500 cursor-pointer"
        >
          {Object.values(PAGE_PRESETS).map((preset) => (
            <option key={preset.preset} value={preset.preset}>
              {preset.label}
            </option>
          ))}
        </select>

        {/* LTR / RTL Manga Reading Direction */}
        <div
          className="flex items-center p-0.5 rounded-md bg-[#0B0D11] border border-[#252A34]"
          title="Reading direction (affects panel numbering & auto-fill)"
        >
          <button
            type="button"
            onClick={() => setReadingDirection('ltr')}
            className={`h-7 px-2 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              project.readingDirection === 'ltr'
                ? 'bg-[#1E2433] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            LTR
          </button>
          <button
            type="button"
            onClick={() => setReadingDirection('rtl')}
            className={`h-7 px-2 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              project.readingDirection === 'rtl'
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            RTL Manga
          </button>
        </div>

        <div className="flex items-center gap-1 border-l border-[#252A34] pl-3">
          <button
            type="button"
            onClick={undo}
            disabled={pastCount === 0}
            title="Undo (Ctrl+Z)"
            className="h-8 w-8 flex items-center justify-center rounded-md text-slate-300 hover:bg-[#1E232E] hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={futureCount === 0}
            title="Redo (Ctrl+Shift+Z)"
            className="h-8 w-8 flex items-center justify-center rounded-md text-slate-300 hover:bg-[#1E232E] hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 border-l border-[#252A34] pl-3">
          <button
            type="button"
            onClick={() => setZoom(zoom - 0.12)}
            title="Zoom Out (-)"
            className="h-8 w-7 flex items-center justify-center rounded-md text-slate-300 hover:bg-[#1E232E] hover:text-white transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono-tabular text-xs text-slate-300 w-11 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom(zoom + 0.12)}
            title="Zoom In (+)"
            className="h-8 w-7 flex items-center justify-center rounded-md text-slate-300 hover:bg-[#1E232E] hover:text-white transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onFitViewport}
            title="Fit Page to Screen"
            className="h-8 w-7 flex items-center justify-center rounded-md text-slate-300 hover:bg-[#1E232E] hover:text-white transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Workspace Panel Visibility Toggles */}
        <div className="flex items-center gap-0.5 border-l border-[#252A34] pl-3">
          <button
            type="button"
            onClick={() => onTogglePanel('left')}
            title="Show/Hide Left Toolbar"
            className={`h-8 w-7 flex items-center justify-center rounded-md transition-colors ${
              panelVisibility.left
                ? 'bg-[#1E2433] text-amber-300'
                : 'text-slate-500 hover:bg-[#1E232E] hover:text-slate-200'
            }`}
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onTogglePanel('bottom')}
            title="Show/Hide Bottom Page Strip"
            className={`h-8 w-7 flex items-center justify-center rounded-md transition-colors ${
              panelVisibility.bottom
                ? 'bg-[#1E2433] text-amber-300'
                : 'text-slate-500 hover:bg-[#1E232E] hover:text-slate-200'
            }`}
          >
            <PanelBottom className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onTogglePanel('right')}
            title="Show/Hide Right Inspector"
            className={`h-8 w-7 flex items-center justify-center rounded-md transition-colors ${
              panelVisibility.right
                ? 'bg-[#1E2433] text-amber-300'
                : 'text-slate-500 hover:bg-[#1E232E] hover:text-slate-200'
            }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Zone 3: New / Open File / Save Project File / Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        <input
          ref={fileInputRef}
          type="file"
          accept=".panelforge,.zip"
          onChange={handleImportProject}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => {
            createNewProject();
            onNotify('Started a new comic project');
          }}
          title="Start New Project"
          className="h-8 px-2.5 flex items-center gap-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white hover:bg-[#1E232E] border border-transparent hover:border-[#2A303C] transition-colors whitespace-nowrap shrink-0"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          New
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Open saved .panelforge or .zip project file"
          className="h-8 px-2.5 flex items-center gap-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white hover:bg-[#1E232E] border border-transparent hover:border-[#2A303C] transition-colors whitespace-nowrap shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          Open File
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={handleSaveProject}
          title="Save complete project + all images as .panelforge file"
          className="h-8 px-2.5 flex items-center gap-1.5 rounded-md text-xs font-medium bg-[#1A1E28] text-slate-100 hover:bg-[#232938] border border-[#2E3545] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5 text-emerald-400" />
          {saving ? 'Saving...' : 'Save Project'}
        </button>
        <button
          type="button"
          onClick={onOpenExport}
          className="h-8 px-3.5 flex items-center gap-1.5 rounded-md text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Export
        </button>
      </div>
    </header>
  );
};
