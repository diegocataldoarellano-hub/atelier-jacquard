export type LayoutMode = 'sweater' | 'split' | 'editor' | 'swatch';
export type GarmentCategory = 'sweaters' | 'accessories';
export type GaugeId = 'fine' | 'medium' | 'chunky';
export type EditorTool = 'brush' | 'bucket' | 'wand' | 'eyedropper' | 'line' | 'rect' | 'ellipse' | 'select';
export type BgRemoveMode = 'off' | 'smart_subject' | 'auto_edges' | 'color_key';
export type BgBrushMode = 'protect' | 'erase' | 'eyedropper';
export type BgPreviewView = 'cutout' | 'overlay';
export type ColorMode = 'extract' | 'current';
export type DitherMode = 'sharp' | 'dither_soft' | 'dither_full';
export type DetailBoost = 'off' | 'medium' | 'high';
export type SamplingMode = 'photo' | 'pixel_art';
export type StudioDrawerTab = 'convert' | 'bg' | 'ai';
export type ActiveToolWindow = 'none' | 'garment' | 'size' | 'placement' | 'yarns' | 'templates' | 'photo' | 'bg' | 'ai';
export type PhotoPreset = 'photo_hd' | 'intarsia' | 'fair_isle' | 'pixel_art';
export type YarnTypeId = 'merino_7gg' | 'alpaca_5gg' | 'rustic_3gg' | 'cotton_12gg' | 'mohair_6gg' | 'highland_8gg';
export type SweaterViewMode = '3d' | '2d';
export type JacquardBackingMode = 'fair_isle' | 'ladderback' | 'intarsia';
export type KnitDirection = 'circular' | 'flat';

export interface SweaterTypeSpec {
  id: string;
  name: string;
  desc: string;
  category: GarmentCategory;
}

export interface PlacementSpec {
  id: string;
  name: string;
  desc: string;
}

export interface YarnTypeProfile {
  id: YarnTypeId;
  name: string;
  gaugeLabel: string;
  plyLabel: string;
  gauge: GaugeId;
  stsPer10: number;
  rowsPer10: number;
  needleMm: string;
  metersPer100g: number;
  twist: number; // 0..100
  fuzz: number; // 0..100
  sheen: number; // 0..1
  desc: string;
}

export interface SizePreset {
  id: string;
  label: string;
  widthCm: number;
  lengthCm: number;
  sleeveCm?: number;
  shoulderCm?: number;
  fitNote?: string;
}

export interface GaugeSpec {
  label: string;
  stsPer10: number;
  rowsPer10: number;
  needleMm: string;
  metersPer100g: number;
}

export interface YarnFamily {
  id: string;
  name: string;
  colors: string[];
}

export interface PresetPalette {
  name: string;
  body: string;
  rib: string;
  jq: string[];
}

export interface CommercialYarnShade {
  brand: string;
  line: string;
  code: string;
  name: string;
  hex: string;
}

export interface JacquardTemplate {
  id: string;
  name: string;
  cat: 'nordico' | 'naturaleza' | 'geometrico' | 'andino' | 'clasico';
  rows: string[];
}

export interface KnitSymbolDef {
  id: string;
  code: string;
  name: string;
  group: 'knit' | 'crochet';
  desc: string;
}

export interface EditorSnapshot {
  rows: number;
  cols: number;
  grid: number[][];
  symbols: (string | null)[][];
  jqColors: string[];
  hasCutoutBg: boolean;
}

export interface SelectionRect {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

export interface SelectionClipboard {
  rows: number;
  cols: number;
  grid: number[][];
  symbols: (string | null)[][];
}

export interface ColorVariant {
  id: string;
  name: string;
  zones: {
    body: string;
    sleeves: string;
    rib: string;
    buttons: string;
  };
  jqColors: string[];
  knittingRow: number; // 1-indexed from bottom
}

export interface SwatchEntry {
  id: string;
  name: string;
  brand: string;
  yarnWeight: GaugeId;
  needleMm: string;
  stsPer10: number;
  rowsPer10: number;
  notes: string;
  photoDataUrl?: string;
  createdAt: number;
}

export interface SavedProject {
  id: string;
  name: string;
  updatedAt: number;
  sweaterType: string;
  garmentCategory: GarmentCategory;
  placement: string;
  gauge: GaugeId;
  patternRows: number;
  patternCols: number;
  patternGrid: number[][];
  symbolGrid: (string | null)[][];
  trimTemplateId: string | null;
  hasCutoutBg: boolean;
  measurements: {
    widthCm: number;
    lengthCm: number;
    stsPer10: number;
    rowsPer10: number;
  };
  motifPos: {
    x: number;
    y: number;
    widthCm: number;
    matchGauge: boolean;
    allowOnSleeves: boolean;
    transparentBg: boolean;
  };
  variants: ColorVariant[];
  activeVariantId: string;
}

export interface ImageAnalysisData {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  total: number;
  data: Uint8ClampedArray;
  L: Float32Array;
  A: Float32Array;
  B: Float32Array;
  baseAlpha: Uint8Array;
  edgeMag: Float32Array;
}

export interface MotifRect {
  left: number;
  top: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  minCenterX: number;
  maxCenterX: number;
  bodyTopY: number;
  bodyBotY: number;
  widthCm: number;
  heightCm: number;
}
