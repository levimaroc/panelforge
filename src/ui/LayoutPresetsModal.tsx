import React, { useMemo, useState } from 'react';
import { FlipHorizontal2, Search, X } from 'lucide-react';
import {
  GRID_PRESETS,
  type GridPresetCategory,
  type GridPresetType,
} from '../types/comic';
import {
  createGridPreset,
  flattenPoints,
  getPointsBBox,
  mirrorPointsHorizontally,
} from '../geometry/polygon';
import { getActivePage, useEditorStore } from '../store/useEditorStore';

interface LayoutPresetsModalProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORIES: { id: 'all' | GridPresetCategory; label: string }[] = [
  { id: 'all', label: 'All Layouts (20)' },
  { id: 'manga', label: 'Manga (7)' },
  { id: 'western', label: 'Western (6)' },
  { id: 'action', label: 'Action (4)' },
  { id: 'grid', label: 'Grids (3)' },
];

export const LayoutPresetsModal: React.FC<LayoutPresetsModalProps> = ({
  open,
  onClose,
}) => {
  const [category, setCategory] = useState<'all' | GridPresetCategory>('all');
  const [query, setQuery] = useState('');
  const [mirrorPreview, setMirrorPreview] = useState(false);

  const activePage = useEditorStore(getActivePage);
  const readingDirection = useEditorStore((s) => s.project.readingDirection);
  const applyGridPreset = useEditorStore((s) => s.applyGridPreset);
  const flipPageLayoutHorizontally = useEditorStore(
    (s) => s.flipPageLayoutHorizontally
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GRID_PRESETS.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.note.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  if (!open) return null;

  const { w, h } = activePage.size;
  const margin = activePage.margin;
  const gutter = activePage.gutter;

  const handleSelect = (presetId: GridPresetType) => {
    applyGridPreset(presetId);
    if (mirrorPreview) {
      flipPageLayoutHorizontally();
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[86vh] flex flex-col rounded-xl bg-[#13161E] border border-[#2A303C] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#252A34] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Manga &amp; Comic Paneling Layouts
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Choose a classic storytelling layout. Replaces panels on the active page (Ctrl+Z to undo).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#222834]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Filter + Search + RTL Mirror */}
        <div className="px-5 py-3 border-b border-[#252A34] flex flex-wrap items-center justify-between gap-3 bg-[#0E1117] shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#161A22] border border-[#252A34]">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === c.id
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMirrorPreview((v) => !v)}
              title="Mirror layout horizontally (helpful for RTL manga)"
              className={`h-8 px-2.5 rounded-md text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                mirrorPreview
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                  : 'bg-[#161A22] border-[#2A303C] text-slate-300 hover:text-white'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              Mirror ({readingDirection.toUpperCase()})
            </button>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search layouts..."
                className="h-8 w-44 rounded-md bg-[#161A22] border border-[#2A303C] pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-amber-500"
              />
            </div>
          </div>
        </div>

        {/* Grid of Live SVG Layout Thumbnails */}
        <div className="flex-1 overflow-y-auto p-5">
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">
              No layouts match "{query}".
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {filtered.map((preset) => {
                const rawPolys = createGridPreset(
                  preset.id,
                  margin,
                  margin,
                  w - margin * 2,
                  h - margin * 2,
                  gutter,
                  { w, h, bleed: activePage.bleed }
                );
                const polys = mirrorPreview
                  ? rawPolys.map((pts) => mirrorPointsHorizontally(pts, w))
                  : rawPolys;

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelect(preset.id)}
                    className="group text-left rounded-lg border border-[#252A34] bg-[#181C26] hover:border-amber-500/80 hover:bg-[#1E2330] p-3 flex flex-col gap-2.5 transition-colors"
                  >
                    <div className="w-full flex justify-center py-1 bg-[#0B0D11] rounded-md border border-[#222733]">
                      <svg
                        viewBox={`0 0 ${w} ${h}`}
                        className="h-32 w-auto bg-white rounded-[2px] shadow-sm"
                      >
                        {polys.map((pts, idx) => {
                          const flat = flattenPoints(pts, 8);
                          const box = getPointsBBox(pts);
                          const str = flat.map((p) => `${p.x},${p.y}`).join(' ');
                          return (
                            <g key={idx}>
                              <polygon
                                points={str}
                                fill="#E2E8F0"
                                stroke="#0F172A"
                                strokeWidth={Math.max(10, w * 0.015)}
                                className="group-hover:fill-amber-100 transition-colors"
                              />
                              <text
                                x={box.cx}
                                y={box.cy}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fill="#475569"
                                fontSize={Math.max(54, w * 0.085)}
                                fontWeight="700"
                                fontFamily="Plus Jakarta Sans, sans-serif"
                              >
                                {idx + 1}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-100 group-hover:text-amber-300 truncate">
                          {preset.label}
                        </span>
                        <span className="font-mono-tabular text-[10px] text-slate-500 shrink-0">
                          {polys.length}p
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug line-clamp-2">
                        {preset.note}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
