import type {
  ActiveToolWindow,
  BgBrushMode,
  BgPreviewView,
  BgRemoveMode,
  ColorMode,
  ColorVariant,
  DetailBoost,
  DitherMode,
  EditorSnapshot,
  EditorTool,
  GarmentCategory,
  GaugeId,
  ImageAnalysisData,
  JacquardBackingMode,
  KnitDirection,
  LayoutMode,
  MotifRect,
  PhotoPreset,
  SamplingMode,
  SelectionClipboard,
  SelectionRect,
  StudioDrawerTab,
  SweaterViewMode,
  SwatchEntry,
  YarnTypeId,
} from '../types/atelier';

export interface AppState {
  projectId: string;
  projectName: string;
  layout: LayoutMode;
  garmentCategory: GarmentCategory;
  sweaterType: string;
  placement: string;
  gauge: GaugeId;
  yarnType: YarnTypeId;
  yarnFuzz: number; // 0..100
  yarnTwist: number; // 0..100
  yarnTension: number; // 0.8..1.6 N
  sweaterViewMode: SweaterViewMode;
  studioDarkMode: boolean;
  showMacroStitch: boolean;
  autoRotate3D: boolean;
  jacquardBacking: JacquardBackingMode;
  realisticTexture: boolean;
  yarnLook: number; // 0..100 slider continuo Knithub
  repeatsX: number; // 1..6 slider repetición X
  repeatsY: number; // 1..6 slider repetición Y
  cuffBandMatch: boolean;
  trimTemplateId: string | null; // Segundo patrón opcional para puños/pretina
  sleevesSameAsBody: boolean;
  syncJacquardBg: boolean;
  zones: {
    body: string;
    sleeves: string;
    rib: string;
    buttons: string;
  };
  jqColors: string[];
  activeJqSlot: number;
  activeBrushHex: string;
  activeSwatchFamily: string;
  activeCategory: string;
  activeTemplateId: string;
  useActivePaletteInGallery: boolean;
  searchSweater: string;
  searchPlacement: string;
  searchTemplate: string;
  patternRows: number;
  patternCols: number;
  patternGrid: number[][];
  symbolGrid: (string | null)[][];
  activeSymbolId: string | null;
  showAutoSymbols: boolean;
  showFloats: boolean;
  editorTool: EditorTool;
  editorBrushSize: 1 | 2 | 3 | 5;
  editorSymmetry: boolean;
  editorStylusOnly: boolean; // Palm rejection para lápiz/Apple Pencil/S Pen
  drawOnPreview: boolean; // Dibujo directo sobre vista previa
  editorZoom: number; // 0.25 .. 8.0
  editorPanX: number;
  editorPanY: number;
  isDrawingEditor: boolean;
  selectionRect: SelectionRect | null;
  selectionClipboard: SelectionClipboard | null;
  editorHistory: EditorSnapshot[];
  editorRedo: EditorSnapshot[];
  hoveredZone: string | null;
  uploadedImage: HTMLImageElement | null;
  uploadedPreviewCanvas: HTMLCanvasElement | null;
  uploadedAnalysis: ImageAnalysisData | null;
  imgTargetCols: number;
  imgColorCount: 'exact' | number;
  imgColorMode: ColorMode;
  imgDitherMode: DitherMode;
  imgDetailBoost: DetailBoost;
  imgSamplingMode: SamplingMode;
  imgBrightness: number;
  imgContrast: number;
  imgSaturation: number;
  imgBilateralSmooth: boolean;
  imgDespeckle: boolean;
  imgMaxColorsPerRow: number;
  imgPreset: PhotoPreset;
  imgActiveStudioTab: StudioDrawerTab;
  activeWindow: ActiveToolWindow;
  imgBgRemoveMode: BgRemoveMode;
  imgBgTolerance: number;
  imgBgObjectProtect: number;
  imgBgCustomColor: string | null;
  imgBgAutoTrim: boolean;
  imgBgCleanHalo: boolean;
  imgBgKeepMainOnly: boolean;
  imgBgManualMask: Int8Array | null;
  bgMaskHistory: Int8Array[];
  bgMaskRedo: Int8Array[];
  imgBgBrushMode: BgBrushMode;
  imgBgBrushSize: number;
  imgBgPreviewView: BgPreviewView;
  bgPreviewZoom: number;
  bgPreviewPanX: number;
  bgPreviewPanY: number;
  isPaintingBgMask: boolean;
  lastBgPreviewData: { w: number; h: number; mask: Uint8Array; cleanData: Uint8ClampedArray } | null;
  hasCutoutBg: boolean;
  sizePreset: string;
  measurements: {
    widthCm: number;
    lengthCm: number;
    stsPer10: number;
    rowsPer10: number;
  };
  showMeasureGuides: boolean;
  motifPos: {
    x: number;
    y: number;
    widthCm: number;
    matchGauge: boolean;
    allowOnSleeves: boolean;
    transparentBg: boolean;
  };
  hoveredMotif: boolean;
  isDraggingMotif: boolean;
  dragMotifOffset: { dx: number; dy: number };
  lastMotifRect: MotifRect | null;
  lastGeom: any;
  // Variantes de color (Knithub) + Modo Tejido + Mis Muestras + Regla
  variants: ColorVariant[];
  activeVariantId: string;
  knitDirection: KnitDirection;
  knittingRow: number; // 1..patternRows desde abajo
  ballWeightGrams: number;
  wakeLockActive: boolean;
  swatches: SwatchEntry[];
  rulerPxPerCm: number;
  showRuler: boolean;
  // Dirty flags para cache de renderizado
  geomDirty: boolean;
  tileDirty: boolean;
}

const defaultVariant: ColorVariant = {
  id: 'var-default',
  name: 'Nórdico Clásico',
  zones: {
    body: '#EBE3D5',
    sleeves: '#EBE3D5',
    rib: '#1E2D4A',
    buttons: '#6A422B',
  },
  jqColors: ['#EBE3D5', '#1E2D4A', '#B8392E', '#C9892E', '#142038'],
  knittingRow: 1,
};

export const state: AppState = {
  projectId: 'proj-inicial',
  projectName: 'Mi Chaleco Nórdico',
  layout: 'sweater',
  garmentCategory: 'sweaters',
  sweaterType: 'crewneck',
  placement: 'yoke',
  gauge: 'medium',
  yarnType: 'merino_7gg',
  yarnFuzz: 38,
  yarnTwist: 74,
  yarnTension: 1.2,
  sweaterViewMode: '3d',
  studioDarkMode: false,
  showMacroStitch: true,
  autoRotate3D: false,
  jacquardBacking: 'fair_isle',
  realisticTexture: true,
  yarnLook: 80,
  repeatsX: 2,
  repeatsY: 2,
  cuffBandMatch: true,
  trimTemplateId: null,
  sleevesSameAsBody: true,
  syncJacquardBg: true,
  zones: { ...defaultVariant.zones },
  jqColors: [...defaultVariant.jqColors],
  activeJqSlot: 1,
  activeBrushHex: '#2B3F5C',
  activeSwatchFamily: 'neutros',
  activeCategory: 'all',
  activeTemplateId: 'selburose',
  useActivePaletteInGallery: false,
  searchSweater: '',
  searchPlacement: '',
  searchTemplate: '',
  patternRows: 16,
  patternCols: 16,
  patternGrid: [],
  symbolGrid: [],
  activeSymbolId: null,
  showAutoSymbols: false,
  showFloats: true,
  editorTool: 'brush',
  editorBrushSize: 1,
  editorSymmetry: false,
  editorStylusOnly: false,
  drawOnPreview: false,
  editorZoom: 1,
  editorPanX: 0,
  editorPanY: 0,
  isDrawingEditor: false,
  selectionRect: null,
  selectionClipboard: null,
  editorHistory: [],
  editorRedo: [],
  hoveredZone: null,
  uploadedImage: null,
  uploadedPreviewCanvas: null,
  uploadedAnalysis: null,
  imgTargetCols: 48,
  imgColorCount: 'exact',
  imgColorMode: 'extract',
  imgDitherMode: 'sharp',
  imgDetailBoost: 'medium',
  imgSamplingMode: 'photo',
  imgBrightness: 2,
  imgContrast: 8,
  imgSaturation: 10,
  imgBilateralSmooth: false,
  imgDespeckle: true,
  imgMaxColorsPerRow: 0,
  imgPreset: 'photo_hd',
  imgActiveStudioTab: 'convert',
  activeWindow: 'none',
  imgBgRemoveMode: 'off',
  imgBgTolerance: 26,
  imgBgObjectProtect: 60,
  imgBgCustomColor: null,
  imgBgAutoTrim: true,
  imgBgCleanHalo: true,
  imgBgKeepMainOnly: true,
  imgBgManualMask: null,
  bgMaskHistory: [],
  bgMaskRedo: [],
  imgBgBrushMode: 'protect',
  imgBgBrushSize: 10,
  imgBgPreviewView: 'cutout',
  bgPreviewZoom: 1,
  bgPreviewPanX: 0,
  bgPreviewPanY: 0,
  isPaintingBgMask: false,
  lastBgPreviewData: null,
  hasCutoutBg: false,
  sizePreset: 'm',
  measurements: {
    widthCm: 52,
    lengthCm: 65,
    stsPer10: 22,
    rowsPer10: 28,
  },
  showMeasureGuides: true,
  motifPos: {
    x: 0.5,
    y: 0.42,
    widthCm: 14.5,
    matchGauge: true,
    allowOnSleeves: true,
    transparentBg: true,
  },
  hoveredMotif: false,
  isDraggingMotif: false,
  dragMotifOffset: { dx: 0, dy: 0 },
  lastMotifRect: null,
  lastGeom: null,
  variants: [defaultVariant],
  activeVariantId: defaultVariant.id,
  knitDirection: 'circular',
  knittingRow: 1,
  ballWeightGrams: 100,
  wakeLockActive: false,
  swatches: [],
  rulerPxPerCm: 37.8,
  showRuler: false,
  geomDirty: true,
  tileDirty: true,
};

export function invalidateRenderCaches(geom = true, tile = true) {
  if (geom) state.geomDirty = true;
  if (tile) state.tileDirty = true;
}

export function ensureSymbolGrid(rows: number, cols: number) {
  if (
    state.symbolGrid.length !== rows ||
    (state.symbolGrid[0] && state.symbolGrid[0].length !== cols)
  ) {
    state.symbolGrid = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => (state.symbolGrid[r]?.[c] ?? null))
    );
  }
}

export function syncActiveVariantSnapshot() {
  const v = state.variants.find((item) => item.id === state.activeVariantId);
  if (!v) return;
  v.zones = { ...state.zones };
  v.jqColors = [...state.jqColors];
  v.knittingRow = state.knittingRow;
}

export function pushEditorHistory() {
  ensureSymbolGrid(state.patternRows, state.patternCols);
  const snapshot: EditorSnapshot = {
    rows: state.patternRows,
    cols: state.patternCols,
    grid: state.patternGrid.map((row) => row.slice()),
    symbols: state.symbolGrid.map((row) => row.slice()),
    jqColors: state.jqColors.slice(),
    hasCutoutBg: state.hasCutoutBg,
  };
  state.editorHistory.push(snapshot);
  if (state.editorHistory.length > 35) state.editorHistory.shift();
  state.editorRedo = [];
  invalidateRenderCaches(false, true);
  updateUndoRedoButtons();
}

export function updateUndoRedoButtons() {
  const undoBtn = document.getElementById('ed-undo') as HTMLButtonElement | null;
  if (undoBtn) undoBtn.disabled = state.editorHistory.length <= 1;
  const redoBtn = document.getElementById('ed-redo') as HTMLButtonElement | null;
  if (redoBtn) redoBtn.disabled = state.editorRedo.length === 0;
}

export function applySnapshot(snap: EditorSnapshot) {
  state.patternRows = snap.rows;
  state.patternCols = snap.cols;
  state.patternGrid = snap.grid.map((row) => row.slice());
  state.symbolGrid = snap.symbols ? snap.symbols.map((row) => row.slice()) : Array.from({ length: snap.rows }, () => Array<string | null>(snap.cols).fill(null));
  state.jqColors = snap.jqColors.slice();
  state.hasCutoutBg = Boolean(snap.hasCutoutBg);
  if (state.activeJqSlot >= state.jqColors.length) state.activeJqSlot = 0;
  state.activeBrushHex = state.jqColors[state.activeJqSlot] || state.zones.body;
  invalidateRenderCaches(false, true);
  updateUndoRedoButtons();
}
