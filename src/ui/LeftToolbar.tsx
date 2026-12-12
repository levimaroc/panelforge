import React from 'react';
import {
  Circle,
  Combine,
  Eye,
  FlipHorizontal2,
  Hexagon,
  LayoutGrid,
  ListOrdered,
  Magnet,
  MessageSquare,
  MousePointer2,
  PenTool,
  Scissors,
  Square,
  Triangle,
} from 'lucide-react';
import type {
  EditorTool,
  GridPresetType,
  ShapePresetType,
  TextKind,
} from '../types/comic';
import { useEditorStore } from '../store/useEditorStore';

interface LeftToolbarProps {
  onOpenLayouts: () => void;
  width: number;
}

const TOOLS: {
  id: EditorTool;
  label: string;
  shortcut: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: MousePointer2 },
  { id: 'slice', label: 'Slice', shortcut: 'S', icon: Scissors },
  { id: 'pen', label: 'Pen', shortcut: 'P', icon: PenTool },
  { id: 'text', label: 'Text', shortcut: 'T', icon: MessageSquare },
  { id: 'merge', label: 'Merge', shortcut: 'M', icon: Combine },
];

const SHAPES: {
  id: ShapePresetType;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'rect', label: 'Rect', icon: Square },
  { id: 'parallelogram', label: 'Slant', icon: LayoutGrid },
  { id: 'triangle', label: 'Tri', icon: Triangle },
  { id: 'trapezoid', label: 'Trap', icon: Square },
  { id: 'ellipse', label: 'Oval', icon: Circle },
  { id: 'hexagon', label: 'Hex', icon: Hexagon },
];

const QUICK_GRIDS: { id: GridPresetType; label: string }[] = [
  { id: 'manga-5', label: 'Manga 5-Panel' },
  { id: 'yonkoma', label: 'Yonkoma (4-Koma)' },
  { id: 'watchmen-9', label: '9-Panel Metronome' },
  { id: 'shonen-climax', label: 'Shonen Climax' },
  { id: '2x2', label: '2 × 2 Grid' },
];

const BALLOONS: { id: TextKind; label: string }[] = [
  { id: 'speech', label: 'Speech' },
  { id: 'shout', label: 'Shout' },
  { id: 'thought', label: 'Thought' },
  { id: 'whisper', label: 'Whisper' },
  { id: 'caption', label: 'Caption' },
  { id: 'sfx', label: 'SFX' },
];

export const LeftToolbar: React.FC<LeftToolbarProps> = ({
  onOpenLayouts,
  width,
}) => {
  const tool = useEditorStore((s) => s.tool);
  const setTool = useEditorStore((s) => s.setTool);
  const snapEnabled = useEditorStore((s) => s.snapEnabled);
  const toggleSnap = useEditorStore((s) => s.toggleSnap);
  const showGuides = useEditorStore((s) => s.showGuides);
  const toggleGuides = useEditorStore((s) => s.toggleGuides);
  const showReadingOrder = useEditorStore((s) => s.showReadingOrder);
  const toggleReadingOrder = useEditorStore((s) => s.toggleReadingOrder);
  const flipPageLayoutHorizontally = useEditorStore(
    (s) => s.flipPageLayoutHorizontally
  );
  const selectedPanelIds = useEditorStore((s) => s.selectedPanelIds);
  const mergeSelectedPanels = useEditorStore((s) => s.mergeSelectedPanels);
  const addShapePreset = useEditorStore((s) => s.addShapePreset);
  const applyGridPreset = useEditorStore((s) => s.applyGridPreset);
  const addTextElement = useEditorStore((s) => s.addTextElement);

  return (
    <aside
      style={{ width }}
      className="shrink-0 h-full overflow-y-auto bg-[#13161E] border-r border-[#252A34] p-3 flex flex-col gap-5"
    >
      {/* Primary Tools */}
      <section>
        <div className="text-[11px] font-medium text-slate-400 mb-2 px-1">
          Tools
        </div>
        <div className="grid grid-cols-1 gap-1">
          {TOOLS.map((t) => {
            const Icon = t.icon;
            const active = tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (t.id === 'merge' && selectedPanelIds.length >= 2) {
                    mergeSelectedPanels();
                  } else {
                    setTool(t.id);
                  }
                }}
                className={`h-9 px-2.5 rounded-md flex items-center justify-between text-xs font-medium transition-colors ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-200 hover:bg-[#1E232E]'
                }`}
              >
                <span className="flex items-center gap-2 whitespace-nowrap shrink-0">
                  <Icon className="w-4 h-4" />
                  {t.label}
                </span>
                <span
                  className={`font-mono-tabular text-[11px] ${
                    active ? 'text-slate-900' : 'text-slate-500'
                  }`}
                >
                  {t.shortcut}
                </span>
              </button>
            );
          })}
        </div>

        {selectedPanelIds.length >= 2 && (
          <button
            type="button"
            onClick={() => mergeSelectedPanels()}
            className="mt-2 w-full h-8 rounded-md bg-sky-500/15 border border-sky-400/40 text-sky-300 hover:bg-sky-500/25 text-xs font-medium transition-colors"
          >
            Merge {selectedPanelIds.length} Selected
          </button>
        )}
      </section>

      {/* Snap, Guides, Flow & Flip */}
      <section className="border-t border-[#252A34] pt-4">
        <div className="text-[11px] font-medium text-slate-400 mb-2 px-1">
          Precision &amp; Flow
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={toggleSnap}
            title="Toggle Snapping (G)"
            className={`h-8 px-2 rounded-md flex items-center justify-center gap-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              snapEnabled
                ? 'bg-[#1E2433] border-amber-500/60 text-amber-300'
                : 'bg-transparent border-[#252A34] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            Snap
          </button>
          <button
            type="button"
            onClick={toggleGuides}
            title="Toggle Bleed & Margin Guides"
            className={`h-8 px-2 rounded-md flex items-center justify-center gap-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              showGuides
                ? 'bg-[#1E2433] border-cyan-500/60 text-cyan-300'
                : 'bg-transparent border-[#252A34] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Guides
          </button>
          <button
            type="button"
            onClick={toggleReadingOrder}
            title="Show Reading Order Overlay"
            className={`h-8 px-2 rounded-md flex items-center justify-center gap-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              showReadingOrder
                ? 'bg-[#1E2433] border-emerald-500/60 text-emerald-300'
                : 'bg-transparent border-[#252A34] text-slate-400 hover:text-slate-200'
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5" />
            Order
          </button>
          <button
            type="button"
            onClick={flipPageLayoutHorizontally}
            title="Mirror Page Layout Horizontally (LTR ↔ RTL)"
            className="h-8 px-2 rounded-md flex items-center justify-center gap-1.5 text-xs font-medium border border-[#252A34] text-slate-300 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
            Flip H
          </button>
        </div>
      </section>

      {/* Shape Presets (Drag to Canvas or Click to Insert) */}
      <section className="border-t border-[#252A34] pt-4">
        <div className="flex items-center justify-between px-1 mb-2">
          <span className="text-[11px] font-medium text-slate-400">
            Shape Panels
          </span>
          <span className="text-[10px] text-slate-500">Drag or click</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {SHAPES.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                type="button"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/panelforge-shape', s.id);
                }}
                onClick={() => addShapePreset(s.id)}
                className="h-14 rounded-md border border-[#252A34] bg-[#181C26] hover:border-amber-500/50 hover:bg-[#1E2330] flex flex-col items-center justify-center gap-1 text-[11px] text-slate-300 transition-colors cursor-grab active:cursor-grabbing"
              >
                <Icon
                  className={`w-4 h-4 ${
                    s.id === 'parallelogram'
                      ? '-skew-x-12'
                      : s.id === 'trapezoid'
                        ? 'scale-x-90'
                        : ''
                  }`}
                />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Manga & Comic Layout Presets */}
      <section className="border-t border-[#252A34] pt-4">
        <div className="flex items-center justify-between px-1 mb-2">
          <span className="text-[11px] font-medium text-slate-400">
            Page Layouts
          </span>
          <span className="font-mono-tabular text-[10px] text-slate-500">
            20
          </span>
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          <button
            type="button"
            onClick={onOpenLayouts}
            className="h-9 px-2.5 rounded-md bg-amber-500/15 border border-amber-500/50 hover:bg-amber-500/25 text-amber-300 text-xs font-semibold flex items-center justify-between transition-colors whitespace-nowrap shrink-0"
          >
            <span className="flex items-center gap-1.5">
              <LayoutGrid className="w-3.5 h-3.5" />
              Browse All Layouts
            </span>
            <span className="font-mono-tabular text-[11px]">20</span>
          </button>
          {QUICK_GRIDS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => applyGridPreset(g.id)}
              className="h-8 px-2.5 rounded-md border border-[#252A34] bg-[#181C26] hover:border-amber-500/50 hover:bg-[#1E2330] text-left text-xs text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              {g.label}
            </button>
          ))}
        </div>
      </section>

      {/* Lettering Balloons */}
      <section className="border-t border-[#252A34] pt-4">
        <div className="text-[11px] font-medium text-slate-400 mb-2 px-1">
          Lettering
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {BALLOONS.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => addTextElement(b.id)}
              className="h-8 px-2 rounded-md border border-[#252A34] bg-[#181C26] hover:border-amber-500/50 hover:bg-[#1E2330] text-xs text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              {b.label}
            </button>
          ))}
        </div>
      </section>
    </aside>
  );
};
