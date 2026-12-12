import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal2,
  ImagePlus,
  Lock,
  RotateCw,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import type {
  ImageFilterMode,
  ImageFitMode,
  PanelBorderStyle,
  TextAlign,
  TextKind,
} from '../types/comic';
import { createAssetFromFile } from '../storage/indexedDb';
import { getActivePage, useEditorStore } from '../store/useEditorStore';

type TabId = 'inspector' | 'assets' | 'layers';

const FONT_OPTIONS = [
  { label: 'Comic Neue (Classic)', value: "'Comic Neue', cursive" },
  { label: 'Architects Daughter', value: "'Architects Daughter', cursive" },
  { label: 'Patrick Hand (Manga)', value: "'Patrick Hand', cursive" },
  { label: 'Kalam (Brush)', value: "'Kalam', cursive" },
  { label: 'Indie Flower (Soft)', value: "'Indie Flower', cursive" },
  { label: 'Bangers (Action SFX)', value: "'Bangers', cursive" },
  { label: 'Luckiest Guy (Pop)', value: "'Luckiest Guy', cursive" },
  { label: 'Permanent Marker', value: "'Permanent Marker', cursive" },
  { label: 'Black Ops One (Mecha)', value: "'Black Ops One', cursive" },
  { label: 'Oswald (Caption)', value: "'Oswald', sans-serif" },
  { label: 'Bebas Neue (Title)', value: "'Bebas Neue', sans-serif" },
  { label: 'Creepster (Horror)', value: "'Creepster', cursive" },
  { label: 'Special Elite (Noir)', value: "'Special Elite', cursive" },
  { label: 'Plus Jakarta Sans', value: "'Plus Jakarta Sans', sans-serif" },
];

interface RightInspectorProps {
  width: number;
}

export const RightInspector: React.FC<RightInspectorProps> = ({ width }) => {
  const [tab, setTab] = useState<TabId>('inspector');
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const project = useEditorStore((s) => s.project);
  const activePage = useEditorStore(getActivePage);
  const selectedPanelIds = useEditorStore((s) => s.selectedPanelIds);
  const selectedTextId = useEditorStore((s) => s.selectedTextId);
  const selectedVertexIndex = useEditorStore((s) => s.selectedVertexIndex);
  const editingImagePanelId = useEditorStore((s) => s.editingImagePanelId);

  const checkpoint = useEditorStore((s) => s.checkpoint);
  const setPageMargins = useEditorStore((s) => s.setPageMargins);
  const setPageGutterLive = useEditorStore((s) => s.setPageGutterLive);

  const updatePanelBorder = useEditorStore((s) => s.updatePanelBorder);
  const makePanelTachikiri = useEditorStore((s) => s.makePanelTachikiri);
  const toggleVertexCurve = useEditorStore((s) => s.toggleVertexCurve);
  const deleteSelectedVertex = useEditorStore((s) => s.deleteSelectedVertex);
  const updatePanelImage = useEditorStore((s) => s.updatePanelImage);
  const clearPanelImage = useEditorStore((s) => s.clearPanelImage);
  const setEditingImagePanel = useEditorStore((s) => s.setEditingImagePanel);
  const assignImageToPanel = useEditorStore((s) => s.assignImageToPanel);
  const autoFillPanelsWithAssets = useEditorStore((s) => s.autoFillPanelsWithAssets);
  const addAssets = useEditorStore((s) => s.addAssets);
  const removeAsset = useEditorStore((s) => s.removeAsset);

  const updateTextElement = useEditorStore((s) => s.updateTextElement);
  const selectPanel = useEditorStore((s) => s.selectPanel);
  const selectText = useEditorStore((s) => s.selectText);
  const togglePanelLock = useEditorStore((s) => s.togglePanelLock);
  const togglePanelHidden = useEditorStore((s) => s.togglePanelHidden);
  const toggleTextLock = useEditorStore((s) => s.toggleTextLock);
  const toggleTextHidden = useEditorStore((s) => s.toggleTextHidden);
  const reorderLayer = useEditorStore((s) => s.reorderLayer);
  const duplicateSelected = useEditorStore((s) => s.duplicateSelected);
  const deleteSelected = useEditorStore((s) => s.deleteSelected);

  const selectedPanel =
    selectedPanelIds.length === 1
      ? activePage.panels.find((p) => p.id === selectedPanelIds[0]) ?? null
      : null;

  const selectedText = selectedTextId
    ? activePage.texts.find((t) => t.id === selectedTextId) ?? null
    : null;

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) =>
      f.type.startsWith('image/')
    );
    e.target.value = '';
    if (files.length === 0) return;
    const assets = await Promise.all(files.map((f) => createAssetFromFile(f)));
    addAssets(assets);
    if (selectedPanel && assets.length === 1) {
      assignImageToPanel(selectedPanel.id, assets[0].id);
    }
  };

  return (
    <aside
      style={{ width }}
      className="shrink-0 h-full flex flex-col bg-[#13161E] border-l border-[#252A34]"
    >
      {/* Segmented Tabs */}
      <div className="p-2 border-b border-[#252A34]">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0D11]">
          {(
            [
              { id: 'inspector', label: 'Properties' },
              { id: 'assets', label: `Assets (${project.assets.length})` },
              { id: 'layers', label: 'Layers' },
            ] as { id: TabId; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-7 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-[#1E2430] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
        {tab === 'inspector' && (
          <>
            {/* Page Settings */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">
                  Page Layout
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {activePage.size.w} × {activePage.size.h}
                </span>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Global Gutter</span>
                  <span className="font-mono-tabular text-slate-200">
                    {activePage.gutter} px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={48}
                  step={1}
                  value={activePage.gutter}
                  onMouseDown={() => checkpoint()}
                  onChange={(e) => setPageGutterLive(Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    Margin (px)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={140}
                    value={activePage.margin}
                    onChange={(e) =>
                      setPageMargins(
                        activePage.bleed,
                        Math.max(0, Number(e.target.value))
                      )
                    }
                    className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] px-2 text-xs font-mono-tabular text-slate-100 outline-none focus:border-amber-500"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    Bleed (px)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={80}
                    value={activePage.bleed}
                    onChange={(e) =>
                      setPageMargins(
                        Math.max(0, Number(e.target.value)),
                        activePage.margin
                      )
                    }
                    className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] px-2 text-xs font-mono-tabular text-slate-100 outline-none focus:border-amber-500"
                  />
                </label>
              </div>
            </section>

            {/* Selected Panel Inspector */}
            {selectedPanel && (
              <section className="border-t border-[#252A34] pt-4 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Panel Properties
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={duplicateSelected}
                      title="Duplicate (Ctrl+D)"
                      className="h-7 w-7 flex items-center justify-center rounded hover:bg-[#1E232E] text-slate-300"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={deleteSelected}
                      title="Delete (Del)"
                      className="h-7 w-7 flex items-center justify-center rounded hover:bg-red-500/20 text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Vertex Controls */}
                {selectedVertexIndex !== null && (
                  <div className="rounded-lg bg-[#0B0D11] border border-[#252A34] p-2.5 space-y-2">
                    <div className="text-[11px] text-slate-300 font-medium">
                      Vertex #{selectedVertexIndex + 1}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          toggleVertexCurve(selectedPanel.id, selectedVertexIndex)
                        }
                        className="h-7 px-2 rounded bg-[#1A1E28] hover:bg-[#232938] text-xs text-slate-200 transition-colors"
                      >
                        {selectedPanel.points[selectedVertexIndex]?.cp1
                          ? 'Make Corner'
                          : 'Make Curve'}
                      </button>
                      <button
                        type="button"
                        disabled={selectedPanel.points.length <= 3}
                        onClick={deleteSelectedVertex}
                        className="h-7 px-2 rounded bg-[#1A1E28] hover:bg-red-500/20 text-xs text-red-300 disabled:opacity-35 transition-colors"
                      >
                        Delete Point
                      </button>
                    </div>
                  </div>
                )}

                {/* Border Style */}
                <div className="space-y-2.5">
                  <div className="text-[11px] font-medium text-slate-400">
                    Border
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="block">
                      <span className="text-[10px] text-slate-500 block mb-1">
                        Width
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={24}
                        value={selectedPanel.border.width}
                        onChange={(e) =>
                          updatePanelBorder(selectedPanel.id, {
                            width: Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] px-2 text-xs font-mono-tabular text-slate-100 outline-none focus:border-amber-500"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-slate-500 block mb-1">
                        Style
                      </span>
                      <select
                        value={selectedPanel.border.style}
                        onChange={(e) =>
                          updatePanelBorder(selectedPanel.id, {
                            style: e.target.value as PanelBorderStyle,
                          })
                        }
                        className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] px-1.5 text-xs text-slate-100 outline-none"
                      >
                        <option value="solid">Solid</option>
                        <option value="dashed">Dashed</option>
                        <option value="double">Double</option>
                        <option value="none">None</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[10px] text-slate-500 block mb-1">
                        Color
                      </span>
                      <input
                        type="color"
                        value={selectedPanel.border.color}
                        onChange={(e) =>
                          updatePanelBorder(selectedPanel.id, {
                            color: e.target.value,
                          })
                        }
                        className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] p-0.5 cursor-pointer"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => makePanelTachikiri(selectedPanel.id)}
                    title="Extend outer margin edges out to full page bleed (Manga Tachikiri)"
                    className="w-full h-7 rounded bg-[#1A1E28] hover:bg-[#232938] border border-[#2A303C] text-[11px] font-medium text-slate-200 transition-colors"
                  >
                    Tachikiri (Extend Outer Edges to Bleed)
                  </button>
                </div>

                {/* Panel Image Controls */}
                <div className="space-y-2.5 border-t border-[#252A34] pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-400">
                      Panel Image
                    </span>
                    {selectedPanel.image && (
                      <button
                        type="button"
                        onClick={() => clearPanelImage(selectedPanel.id)}
                        className="text-[11px] text-red-400 hover:text-red-300"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  {selectedPanel.image ? (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingImagePanel(
                            editingImagePanelId === selectedPanel.id
                              ? null
                              : selectedPanel.id
                          )
                        }
                        className={`w-full h-8 rounded-md text-xs font-medium border transition-colors ${
                          editingImagePanelId === selectedPanel.id
                            ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                            : 'bg-[#1A1E28] border-[#2A303C] text-slate-200 hover:border-amber-500/50'
                        }`}
                      >
                        {editingImagePanelId === selectedPanel.id
                          ? 'Done Panning Image'
                          : 'Reposition / Zoom Image'}
                      </button>

                      {/* Fit Mode */}
                      <div className="grid grid-cols-3 gap-1 bg-[#0B0D11] p-1 rounded-md">
                        {(['fill', 'fit', 'stretch'] as ImageFitMode[]).map(
                          (fit) => (
                            <button
                              key={fit}
                              type="button"
                              onClick={() =>
                                updatePanelImage(selectedPanel.id, { fit })
                              }
                              className={`h-6 rounded text-[11px] capitalize font-medium ${
                                selectedPanel.image?.fit === fit
                                  ? 'bg-[#1E2430] text-white'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {fit}
                            </button>
                          )
                        )}
                      </div>

                      {/* Scale Slider */}
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                          <span>Zoom</span>
                          <span className="font-mono-tabular text-slate-200">
                            {Math.round(selectedPanel.image.scale * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.2}
                          max={4}
                          step={0.05}
                          value={selectedPanel.image.scale}
                          onChange={(e) =>
                            updatePanelImage(selectedPanel.id, {
                              scale: Number(e.target.value),
                            })
                          }
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                      </div>

                      {/* Rotation + Flip */}
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updatePanelImage(selectedPanel.id, {
                              rotation:
                                ((selectedPanel.image?.rotation ?? 0) + 90) %
                                360,
                            })
                          }
                          className="h-8 rounded bg-[#1A1E28] hover:bg-[#232938] text-xs text-slate-200 flex items-center justify-center gap-1"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          90°
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updatePanelImage(selectedPanel.id, {
                              flipX: !selectedPanel.image?.flipX,
                            })
                          }
                          className={`h-8 rounded text-xs flex items-center justify-center gap-1 ${
                            selectedPanel.image.flipX
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-[#1A1E28] hover:bg-[#232938] text-slate-200'
                          }`}
                        >
                          <FlipHorizontal2 className="w-3.5 h-3.5" />
                          Flip
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updatePanelImage(selectedPanel.id, {
                              offsetX: 0,
                              offsetY: 0,
                              scale: 1,
                              rotation: 0,
                              flipX: false,
                            })
                          }
                          className="h-8 rounded bg-[#1A1E28] hover:bg-[#232938] text-xs text-slate-300"
                        >
                          Reset
                        </button>
                      </div>

                      {/* Filter */}
                      <label className="block">
                        <span className="text-[11px] text-slate-400 block mb-1">
                          Tone Filter
                        </span>
                        <select
                          value={selectedPanel.image.filter ?? 'none'}
                          onChange={(e) =>
                            updatePanelImage(selectedPanel.id, {
                              filter: e.target.value as ImageFilterMode,
                            })
                          }
                          className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] px-2 text-xs text-slate-100 outline-none"
                        >
                          <option value="none">Original Color</option>
                          <option value="grayscale">Grayscale</option>
                          <option value="contrast">High Contrast Ink</option>
                          <option value="halftone">Manga Monochrome</option>
                        </select>
                      </label>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => uploadInputRef.current?.click()}
                      className="w-full h-16 rounded-lg border border-dashed border-[#2F3644] hover:border-amber-500/60 bg-[#0B0D11] text-xs text-slate-400 hover:text-slate-200 flex flex-col items-center justify-center gap-1 transition-colors"
                    >
                      <ImagePlus className="w-4 h-4" />
                      Drop image or click to upload
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* Selected Text Balloon Inspector */}
            {selectedText && (
              <section className="border-t border-[#252A34] pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Lettering Balloon
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={duplicateSelected}
                      className="h-7 w-7 flex items-center justify-center rounded hover:bg-[#1E232E] text-slate-300"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={deleteSelected}
                      className="h-7 w-7 flex items-center justify-center rounded hover:bg-red-500/20 text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    Text Content
                  </span>
                  <textarea
                    rows={3}
                    value={selectedText.text}
                    onChange={(e) =>
                      updateTextElement(selectedText.id, {
                        text: e.target.value,
                      })
                    }
                    className="w-full rounded bg-[#0B0D11] border border-[#2A303C] p-2 text-xs text-slate-100 outline-none focus:border-amber-500"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">
                      Balloon Kind
                    </span>
                    <select
                      value={selectedText.kind}
                      onChange={(e) => {
                        const kind = e.target.value as TextKind;
                        const hasTail =
                          kind === 'speech' ||
                          kind === 'shout' ||
                          kind === 'thought' ||
                          kind === 'whisper';
                        updateTextElement(selectedText.id, {
                          kind,
                          tail:
                            hasTail && !selectedText.tail
                              ? {
                                  x: selectedText.x + selectedText.w * 0.3,
                                  y: selectedText.y + selectedText.h + 44,
                                }
                              : hasTail
                                ? selectedText.tail
                                : undefined,
                        });
                      }}
                      className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] px-2 text-xs text-slate-100 outline-none"
                    >
                      <option value="speech">Speech</option>
                      <option value="shout">Shout</option>
                      <option value="thought">Thought</option>
                      <option value="whisper">Whisper</option>
                      <option value="caption">Caption Box</option>
                      <option value="sfx">SFX</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">
                      Font Size
                    </span>
                    <input
                      type="number"
                      min={10}
                      max={96}
                      value={selectedText.style.fontSize}
                      onChange={(e) =>
                        updateTextElement(selectedText.id, {
                          style: {
                            ...selectedText.style,
                            fontSize: Math.max(10, Number(e.target.value)),
                          },
                        })
                      }
                      className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] px-2 text-xs font-mono-tabular text-slate-100 outline-none"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    Font Family
                  </span>
                  <select
                    value={selectedText.style.fontFamily}
                    onChange={(e) =>
                      updateTextElement(selectedText.id, {
                        style: {
                          ...selectedText.style,
                          fontFamily: e.target.value,
                        },
                      })
                    }
                    className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] px-2 text-xs text-slate-100 outline-none"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>

                {/* Alignment & Bold/Italic */}
                <div className="flex items-center gap-1.5">
                  <div className="flex-1 grid grid-cols-3 gap-1 bg-[#0B0D11] p-1 rounded-md">
                    {(['left', 'center', 'right'] as TextAlign[]).map((align) => (
                      <button
                        key={align}
                        type="button"
                        onClick={() =>
                          updateTextElement(selectedText.id, {
                            style: { ...selectedText.style, align },
                          })
                        }
                        className={`h-6 rounded text-[11px] capitalize font-medium ${
                          selectedText.style.align === align
                            ? 'bg-[#1E2430] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {align}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateTextElement(selectedText.id, {
                        style: {
                          ...selectedText.style,
                          fontWeight:
                            selectedText.style.fontWeight === 'bold'
                              ? 'normal'
                              : 'bold',
                        },
                      })
                    }
                    className={`h-8 w-8 rounded text-xs font-bold border ${
                      selectedText.style.fontWeight === 'bold'
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                        : 'bg-[#0B0D11] border-[#2A303C] text-slate-400'
                    }`}
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateTextElement(selectedText.id, {
                        style: {
                          ...selectedText.style,
                          fontStyle:
                            selectedText.style.fontStyle === 'italic'
                              ? 'normal'
                              : 'italic',
                        },
                      })
                    }
                    className={`h-8 w-8 rounded text-xs italic border ${
                      selectedText.style.fontStyle === 'italic'
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                        : 'bg-[#0B0D11] border-[#2A303C] text-slate-400'
                    }`}
                  >
                    I
                  </button>
                </div>

                {/* Quick Style Swatches */}
                <div className="space-y-1.5">
                  <span className="text-[10px] text-slate-500 block">
                    Quick Style Presets
                  </span>
                  <div className="grid grid-cols-5 gap-1">
                    {[
                      {
                        label: 'Classic',
                        text: '#111827',
                        fill: '#FFFFFF',
                        stroke: '#111827',
                      },
                      {
                        label: 'Shout',
                        text: '#111827',
                        fill: '#FEF08A',
                        stroke: '#111827',
                      },
                      {
                        label: 'Noir',
                        text: '#F8FAFC',
                        fill: '#0F172A',
                        stroke: '#F8FAFC',
                      },
                      {
                        label: 'Narration',
                        text: '#111827',
                        fill: '#FDE68A',
                        stroke: '#111827',
                      },
                      {
                        label: 'Red SFX',
                        text: '#EF4444',
                        fill: 'transparent',
                        stroke: '#111827',
                      },
                    ].map((sw) => (
                      <button
                        key={sw.label}
                        type="button"
                        onClick={() =>
                          updateTextElement(selectedText.id, {
                            style: {
                              ...selectedText.style,
                              textColor: sw.text,
                              fillColor: sw.fill,
                              strokeColor: sw.stroke,
                            },
                          })
                        }
                        className="h-7 rounded border border-[#2A303C] bg-[#181C26] hover:border-amber-500/60 text-[10px] text-slate-200 transition-colors"
                      >
                        {sw.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  <label className="block">
                    <span className="text-[10px] text-slate-500 block mb-1">
                      Text
                    </span>
                    <input
                      type="color"
                      value={selectedText.style.textColor}
                      onChange={(e) =>
                        updateTextElement(selectedText.id, {
                          style: {
                            ...selectedText.style,
                            textColor: e.target.value,
                          },
                        })
                      }
                      className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] p-0.5 cursor-pointer"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-500 block mb-1">
                      Fill
                    </span>
                    <input
                      type="color"
                      value={
                        selectedText.style.fillColor === 'transparent'
                          ? '#FFFFFF'
                          : selectedText.style.fillColor
                      }
                      onChange={(e) =>
                        updateTextElement(selectedText.id, {
                          style: {
                            ...selectedText.style,
                            fillColor: e.target.value,
                          },
                        })
                      }
                      className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] p-0.5 cursor-pointer"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-500 block mb-1">
                      Outline
                    </span>
                    <input
                      type="color"
                      value={selectedText.style.strokeColor}
                      onChange={(e) =>
                        updateTextElement(selectedText.id, {
                          style: {
                            ...selectedText.style,
                            strokeColor: e.target.value,
                          },
                        })
                      }
                      className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] p-0.5 cursor-pointer"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-500 block mb-1">
                      Stroke
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.5}
                      value={selectedText.style.strokeWidth}
                      onChange={(e) =>
                        updateTextElement(selectedText.id, {
                          style: {
                            ...selectedText.style,
                            strokeWidth: Math.max(0, Number(e.target.value)),
                          },
                        })
                      }
                      className="w-full h-8 rounded bg-[#0B0D11] border border-[#2A303C] px-1.5 text-xs font-mono-tabular text-slate-100 outline-none"
                    />
                  </label>
                </div>
              </section>
            )}

            {!selectedPanel && !selectedText && (
              <div className="border-t border-[#252A34] pt-4 text-xs text-slate-500 leading-relaxed">
                Select a panel or speech balloon on the canvas to edit borders,
                vertices, image framing, or lettering styles.
              </div>
            )}
          </>
        )}

        {tab === 'assets' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="flex-1 h-8 px-3 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                Add Images
              </button>
              {project.assets.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    autoFillPanelsWithAssets(project.assets.map((a) => a.id))
                  }
                  title="Fill empty panels in reading order"
                  className="h-8 px-2.5 rounded-md bg-[#1A1E28] hover:bg-[#232938] border border-[#2A303C] text-xs text-slate-200 flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  Auto-Fill
                </button>
              )}
            </div>

            {project.assets.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#2A303C] bg-[#0B0D11] p-6 text-center text-xs text-slate-400">
                Upload images or drag them straight from your desktop onto any
                panel. Paste from clipboard with Ctrl+V.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {project.assets.map((asset) => (
                  <div
                    key={asset.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/panelforge-asset',
                        asset.id
                      );
                    }}
                    onClick={() => {
                      if (selectedPanel) {
                        assignImageToPanel(selectedPanel.id, asset.id);
                      }
                    }}
                    className="group relative rounded-md overflow-hidden border border-[#252A34] bg-[#0B0D11] hover:border-amber-500/70 cursor-grab active:cursor-grabbing"
                  >
                    <img
                      src={asset.thumbnailDataUrl}
                      alt={asset.name}
                      className="w-full h-24 object-cover"
                    />
                    <div className="px-1.5 py-1 text-[10px] text-slate-300 truncate bg-[#13161E]">
                      {asset.name}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeAsset(asset.id);
                      }}
                      title="Delete Asset"
                      className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 h-6 w-6 rounded bg-black/75 text-red-400 hover:text-red-300 flex items-center justify-center transition-opacity"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'layers' && (
          <div className="space-y-4">
            {/* Texts */}
            <div>
              <div className="text-[11px] font-medium text-slate-400 mb-2">
                Lettering ({activePage.texts.length})
              </div>
              <div className="space-y-1">
                {[...activePage.texts]
                  .sort((a, b) => b.z - a.z)
                  .map((txt) => {
                    const active = selectedTextId === txt.id;
                    return (
                      <div
                        key={txt.id}
                        onClick={() => selectText(txt.id)}
                        className={`h-8 px-2 rounded-md flex items-center justify-between text-xs cursor-pointer ${
                          active
                            ? 'bg-amber-500/15 border border-amber-500/50 text-white'
                            : 'bg-[#181C26] border border-transparent text-slate-300 hover:bg-[#1E2330]'
                        }`}
                      >
                        <span className="truncate max-w-[125px]">
                          {txt.kind.toUpperCase()}: {txt.text}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              reorderLayer('text', txt.id, 'up');
                            }}
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              reorderLayer('text', txt.id, 'down');
                            }}
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleTextLock(txt.id);
                            }}
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            {txt.locked ? (
                              <Lock className="w-3 h-3 text-amber-400" />
                            ) : (
                              <Unlock className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleTextHidden(txt.id);
                            }}
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            {txt.hidden ? (
                              <EyeOff className="w-3 h-3 text-slate-500" />
                            ) : (
                              <Eye className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Panels */}
            <div>
              <div className="text-[11px] font-medium text-slate-400 mb-2">
                Panels ({activePage.panels.length})
              </div>
              <div className="space-y-1">
                {[...activePage.panels]
                  .sort((a, b) => b.z - a.z)
                  .map((pnl, i, arr) => {
                    const active = selectedPanelIds.includes(pnl.id);
                    return (
                      <div
                        key={pnl.id}
                        onClick={(e) => selectPanel(pnl.id, e.shiftKey)}
                        className={`h-8 px-2 rounded-md flex items-center justify-between text-xs cursor-pointer ${
                          active
                            ? 'bg-sky-500/15 border border-sky-500/50 text-white'
                            : 'bg-[#181C26] border border-transparent text-slate-300 hover:bg-[#1E2330]'
                        }`}
                      >
                        <span className="truncate max-w-[125px]">
                          Panel {arr.length - i}
                          {pnl.image ? ' · Img' : ''}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              reorderLayer('panel', pnl.id, 'up');
                            }}
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              reorderLayer('panel', pnl.id, 'down');
                            }}
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              togglePanelLock(pnl.id);
                            }}
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            {pnl.locked ? (
                              <Lock className="w-3 h-3 text-amber-400" />
                            ) : (
                              <Unlock className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              togglePanelHidden(pnl.id);
                            }}
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            {pnl.hidden ? (
                              <EyeOff className="w-3 h-3 text-slate-500" />
                            ) : (
                              <Eye className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}
      </div>

      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleUploadFiles}
        className="hidden"
      />
    </aside>
  );
};
