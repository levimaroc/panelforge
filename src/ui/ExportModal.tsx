import React, { useState } from 'react';
import { FileImage, FileText, X } from 'lucide-react';
import { exportPageAsPng, exportProjectAsPdf } from '../storage/export';
import { getActivePage, useEditorStore } from '../store/useEditorStore';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ open, onClose }) => {
  const project = useEditorStore((s) => s.project);
  const activePage = useEditorStore(getActivePage);
  const [dpi, setDpi] = useState<number>(150);
  const [busy, setBusy] = useState<'png' | 'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const outW = Math.round(activePage.size.widthInches * dpi);
  const outH = Math.round(activePage.size.heightInches * dpi);

  const handlePng = async () => {
    setBusy('png');
    setError(null);
    try {
      await exportPageAsPng(activePage, project.assets, dpi, project.name);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PNG export failed');
    } finally {
      setBusy(null);
    }
  };

  const handlePdf = async () => {
    setBusy('pdf');
    setError(null);
    try {
      await exportProjectAsPdf(project, dpi);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF export failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl bg-[#161A22] border border-[#2A303C] p-5 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">
            Export Comic
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#222834]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium text-slate-300 block">
            Export Resolution (uses full-resolution source images)
          </span>
          <div className="grid grid-cols-3 gap-2">
            {[72, 150, 300].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setDpi(val)}
                className={`h-9 rounded-md text-xs font-mono-tabular border transition-colors ${
                  dpi === val
                    ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                    : 'bg-[#0E1117] border-[#2A303C] text-slate-300 hover:border-slate-500'
                }`}
              >
                {val} DPI
              </button>
            ))}
          </div>
          <div className="font-mono-tabular text-[11px] text-slate-400">
            Active page output: {outW} × {outH} px
          </div>
        </div>

        {error && (
          <div className="rounded-md bg-red-500/15 border border-red-500/40 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            disabled={busy !== null}
            onClick={handlePng}
            className="h-11 px-4 rounded-lg bg-[#1F2532] hover:bg-[#283040] border border-[#32394A] text-xs font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
          >
            <FileImage className="w-4 h-4 text-sky-400" />
            {busy === 'png' ? 'Rendering...' : 'Current Page PNG'}
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={handlePdf}
            className="h-11 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
          >
            <FileText className="w-4 h-4" />
            {busy === 'pdf'
              ? 'Rendering...'
              : `All Pages PDF (${project.pages.length})`}
          </button>
        </div>
      </div>
    </div>
  );
};
