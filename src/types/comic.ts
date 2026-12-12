export type ReadingDirection = 'ltr' | 'rtl';

export type PagePresetId =
  | 'us-comic'
  | 'manga-b5'
  | 'a4'
  | 'square-1080'
  | 'webtoon';

export interface PageSize {
  w: number;
  h: number;
  preset: PagePresetId;
  label: string;
  /** Physical width in inches for DPI export & PDF sizing */
  widthInches: number;
  /** Physical height in inches for DPI export & PDF sizing */
  heightInches: number;
}

export interface Point {
  x: number;
  y: number;
  /** Optional cubic bezier incoming handle (from previous point to this point) */
  cp1?: { x: number; y: number };
  /** Optional cubic bezier outgoing handle (from this point to next point) */
  cp2?: { x: number; y: number };
}

export type PanelBorderStyle = 'solid' | 'dashed' | 'double' | 'none';

export interface PanelBorder {
  width: number;
  color: string;
  style: PanelBorderStyle;
}

export type ImageFitMode = 'fill' | 'fit' | 'stretch';
export type ImageFilterMode = 'none' | 'grayscale' | 'halftone' | 'contrast';

export interface PanelImage {
  assetId: string;
  offsetX: number;
  offsetY: number;
  scale: number;
  rotation: number;
  flipX: boolean;
  fit: ImageFitMode;
  filter?: ImageFilterMode;
  // TODO(phase-2): Add focusPoint?: { x: number; y: number } for smart crop & bleedOverflow?: boolean for panel-border breaking
}

export interface Panel {
  id: string;
  name?: string;
  points: Point[];
  border: PanelBorder;
  z: number;
  locked: boolean;
  hidden?: boolean;
  image?: PanelImage;
  // TODO(phase-2): Add readingOrder?: number and scriptPanelId?: string for script-linked panels & guided-view export
}

export type TextKind =
  | 'speech'
  | 'shout'
  | 'thought'
  | 'whisper'
  | 'caption'
  | 'sfx';

export type TextAlign = 'left' | 'center' | 'right';

export interface TextStyle {
  fontFamily: string;
  fontSize: number;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  align: TextAlign;
  textColor: string;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
}

export interface TextElement {
  id: string;
  kind: TextKind;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  locked?: boolean;
  hidden?: boolean;
  style: TextStyle;
  tail?: { x: number; y: number };
}

export interface Page {
  id: string;
  name: string;
  size: PageSize;
  bleed: number;
  margin: number;
  gutter: number;
  backgroundColor: string;
  panels: Panel[];
  texts: TextElement[];
}

export interface Asset {
  id: string;
  name: string;
  mimeType: string;
  width: number;
  height: number;
  /** Full-resolution blob kept untouched for non-destructive export */
  blob: Blob;
  /** Downscaled thumbnail data URL (~480px max dim) for smooth editing performance */
  thumbnailDataUrl: string;
  createdAt: number;
}

export interface Project {
  id: string;
  name: string;
  pages: Page[];
  assets: Asset[];
  readingDirection: ReadingDirection;
  updatedAt: number;
  // TODO(phase-2): Add collabRoomId?: string for real-time collaboration
}

export type EditorTool = 'select' | 'pen' | 'slice' | 'text' | 'merge';

export type ShapePresetType =
  | 'rect'
  | 'parallelogram'
  | 'triangle'
  | 'trapezoid'
  | 'ellipse'
  | 'hexagon';

export type GridPresetCategory = 'manga' | 'western' | 'action' | 'grid';

export type GridPresetType =
  | '2x2'
  | '3-row'
  | '3x2'
  | 'watchmen-9'
  | 'yonkoma'
  | 'kishotenketsu'
  | 'manga-5'
  | 'manga-6-zflow'
  | 'shonen-climax'
  | 'shojo-emotional'
  | 'tachikiri-bleed'
  | 'modern-6'
  | 'widescreen-4'
  | 'half-splash-top'
  | 'splash-inset'
  | 'cliffhanger-turn'
  | 'diagonal-slash'
  | 'shatter-impact'
  | 'triptych-vertical'
  | 'staircase-cascade';

export interface GridPresetMeta {
  id: GridPresetType;
  label: string;
  category: GridPresetCategory;
  note: string;
  defaultBorderStyle?: PanelBorderStyle;
  defaultBorderWidth?: number;
}

export const GRID_PRESETS: GridPresetMeta[] = [
  // Manga Komawari Techniques
  {
    id: 'manga-5',
    label: 'Manga 5-Panel Dynamic',
    category: 'manga',
    note: 'Establishing tier, slanted dual reaction, asymmetric base',
  },
  {
    id: 'manga-6-zflow',
    label: 'Manga 6-Panel Z-Flow',
    category: 'manga',
    note: 'Staggered gutters guide eye zig-zag without crosshair stalls',
  },
  {
    id: 'yonkoma',
    label: 'Yonkoma (4-Koma)',
    category: 'manga',
    note: 'Classic 4 equal vertical frames for gag & slice-of-life beats',
  },
  {
    id: 'kishotenketsu',
    label: 'Kishotenketsu 4-Beat',
    category: 'manga',
    note: 'Setup, two-beat development, tilted twist, deep conclusion',
  },
  {
    id: 'shonen-climax',
    label: 'Shonen Battle Climax',
    category: 'manga',
    note: 'Diagonal hero impact flanked by sharp speed-cut reactions',
  },
  {
    id: 'shojo-emotional',
    label: 'Shojo Floating Montage',
    category: 'manga',
    note: 'Airy borderless-friendly layout with overlapping memory inset',
    defaultBorderWidth: 1.5,
  },
  {
    id: 'tachikiri-bleed',
    label: 'Tachikiri Edge Bleed',
    category: 'manga',
    note: 'Full-bleed frame breaking page margins for scale or emotion',
  },

  // Western Comic Techniques
  {
    id: 'watchmen-9',
    label: '9-Panel Metronome (3×3)',
    category: 'western',
    note: 'Uniform 3×3 grid for slow-burn tension & micro-expressions',
  },
  {
    id: 'modern-6',
    label: 'Modern 6-Panel Mixed',
    category: 'western',
    note: 'Asymmetric 3-tier American comic workhorse (2 / 3 / 1)',
  },
  {
    id: 'widescreen-4',
    label: 'Widescreen 4-Tier',
    category: 'western',
    note: 'Cinematic horizontal strips for sweeping vistas & dialogue',
  },
  {
    id: 'half-splash-top',
    label: 'Half-Splash + 3 Beats',
    category: 'western',
    note: '50% upper showcase splash anchored by 3 dialogue beats',
  },
  {
    id: 'splash-inset',
    label: 'Full Splash + Inset',
    category: 'western',
    note: 'Full-page hero scene with floating close-up reaction inset',
  },
  {
    id: 'cliffhanger-turn',
    label: 'Page-Turn Cliffhanger',
    category: 'western',
    note: 'Rapid buildup leading to an isolated bottom-right reveal',
  },

  // Action & Dramatic Cuts
  {
    id: 'diagonal-slash',
    label: 'Diagonal Action Slash',
    category: 'action',
    note: 'Tilted parallel cuts injecting speed and kinetic imbalance',
  },
  {
    id: 'shatter-impact',
    label: 'Center Impact Shatter',
    category: 'action',
    note: 'Central diamond burst framed by 4 angled reaction wedges',
  },
  {
    id: 'triptych-vertical',
    label: 'Vertical Triptych',
    category: 'action',
    note: 'Three tall vertical pillars for scale, falling, or standoffs',
  },
  {
    id: 'staircase-cascade',
    label: 'Cascading Montage',
    category: 'action',
    note: 'Stepped diagonal sequence floating over a wide establisher',
  },

  // Classic Strips & Grids
  {
    id: '2x2',
    label: '2 × 2 Quad Grid',
    category: 'grid',
    note: 'Balanced four-quadrant layout with clean orthogonal gutters',
  },
  {
    id: '3-row',
    label: '3-Row Storyboard',
    category: 'grid',
    note: 'Three horizontal tiers weighted for establishing & climax',
  },
  {
    id: '3x2',
    label: '2 × 3 Six-Grid',
    category: 'grid',
    note: 'Standard six-panel dialogue grid across three even rows',
  },
];

export interface SnapGuide {
  orientation: 'v' | 'h';
  position: number;
  start: number;
  end: number;
}

export const PAGE_PRESETS: Record<PagePresetId, PageSize> = {
  'us-comic': {
    preset: 'us-comic',
    label: 'US Comic (6.625 × 10.25 in)',
    w: 795,
    h: 1230,
    widthInches: 6.625,
    heightInches: 10.25,
  },
  'manga-b5': {
    preset: 'manga-b5',
    label: 'Manga B5 (182 × 257 mm)',
    w: 860,
    h: 1214,
    widthInches: 7.165,
    heightInches: 10.118,
  },
  a4: {
    preset: 'a4',
    label: 'A4 (210 × 297 mm)',
    w: 840,
    h: 1188,
    widthInches: 8.268,
    heightInches: 11.693,
  },
  'square-1080': {
    preset: 'square-1080',
    label: 'Square 1080 × 1080',
    w: 1080,
    h: 1080,
    widthInches: 9,
    heightInches: 9,
  },
  webtoon: {
    preset: 'webtoon',
    label: 'Webtoon (800 × 2400)',
    w: 800,
    h: 2400,
    widthInches: 6.667,
    heightInches: 20,
  },
};
