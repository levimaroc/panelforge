import React, { useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { flattenPoints } from '../geometry/polygon';
import { useEditorStore } from '../store/useEditorStore';

interface PageStripProps {
  height: number;
}

export const PageStrip: React.FC<PageStripProps> = ({ height }) => {
  const pages = useEditorStore((s) => s.project.pages);
  const activePageId = useEditorStore((s) => s.activePageId);
  const setActivePage = useEditorStore((s) => s.setActivePage);
  const addPage = useEditorStore((s) => s.addPage);
  const duplicatePage = useEditorStore((s) => s.duplicatePage);
  const deletePage = useEditorStore((s) => s.deletePage);
  const reorderPages = useEditorStore((s) => s.reorderPages);

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const thumbH = Math.max(40, Math.min(180, height - 42));

  return (
    <footer
      style={{ height }}
      className="shrink-0 bg-[#13161E] border-t border-[#252A34] px-4 flex items-center gap-3 overflow-x-auto"
    >
      {pages.map((page, index) => {
        const isActive = page.id === activePageId;
        const aspect = page.size.w / page.size.h;
        const thumbW = Math.max(28, Math.min(200, Math.round(thumbH * aspect)));

        return (
          <div
            key={page.id}
            draggable
            onDragStart={() => setDragIdx(index)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragIdx !== null && dragIdx !== index) {
                reorderPages(dragIdx, index);
              }
              setDragIdx(null);
            }}
            onClick={() => setActivePage(page.id)}
            className={`group relative shrink-0 rounded-lg px-2.5 py-2 flex items-center gap-2.5 border transition-colors cursor-pointer ${
              isActive
                ? 'bg-[#1B202C] border-amber-500/80'
                : 'bg-[#0E1117] border-[#252A34] hover:border-[#3A4252]'
            }`}
          >
            {/* Miniature SVG page layout preview */}
            <svg
              width={thumbW}
              height={thumbH}
              viewBox={`0 0 ${page.size.w} ${page.size.h}`}
              className="rounded-sm bg-white shadow-sm shrink-0"
            >
              {page.panels
                .filter((p) => !p.hidden)
                .map((panel) => {
                  const verts = flattenPoints(panel.points, 8);
                  const ptsStr = verts.map((v) => `${v.x},${v.y}`).join(' ');
                  return (
                    <polygon
                      key={panel.id}
                      points={ptsStr}
                      fill={panel.image ? '#64748B' : '#CBD5E1'}
                      stroke={panel.border.color}
                      strokeWidth={Math.max(8, panel.border.width * 2)}
                    />
                  );
                })}
            </svg>

            <div className="flex flex-col justify-between min-w-[64px] self-stretch py-0.5">
              <div className="text-xs font-medium text-slate-200 whitespace-nowrap">
                {index + 1}. {page.name}
              </div>
              <div className="font-mono-tabular text-[10px] text-slate-500">
                {page.panels.length} panels
              </div>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    duplicatePage(page.id);
                  }}
                  title="Duplicate Page"
                  className="p-1 rounded hover:bg-[#2A303C] text-slate-300"
                >
                  <Copy className="w-3 h-3" />
                </button>
                {pages.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deletePage(page.id);
                    }}
                    title="Delete Page"
                    className="p-1 rounded hover:bg-red-500/20 text-red-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => addPage()}
        style={{ height: Math.max(48, thumbH + 10) }}
        className="px-4 shrink-0 rounded-lg border border-dashed border-[#2F3644] hover:border-amber-500/70 bg-[#0E1117] hover:bg-[#171B24] text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
      >
        <Plus className="w-4 h-4" />
        Add Page
      </button>
    </footer>
  );
};
