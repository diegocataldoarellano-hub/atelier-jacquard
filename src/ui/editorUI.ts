import { KNIT_SYMBOLS } from '../data/templates';
import {
  buildAnalysisCanvas,
  buildImageAnalysis,
  detectAutoBackdropProfile,
  ensureManualMask,
  paintBgStrokeSegment,
  pushBgMaskHistory,
  redoBgMask,
  renderBgPreviewCanvas,
  sampleBgAnalysisColorAt,
  undoBgMask,
} from '../engine/bgRemoval';
import {
  copySelection,
  fillSelectionWithActiveColor,
  flipSelection,
  floodFillGrid,
  getShapeCells,
  paintCellWithBrush,
  paintLineBresenham,
  pasteSelection,
  redoEditorAction,
  renderEditorCanvas,
  rotateSelection90,
  shiftPattern,
  undoEditorAction,
  type GridMetrics,
} from '../engine/editorEngine';
import { processUploadedImageToGrid } from '../engine/imageToKnit';
import { invalidateRenderCaches, pushEditorHistory, state } from '../state/store';
import type { EditorTool, PhotoPreset, StudioDrawerTab } from '../types/atelier';
import { setActiveToolWindow } from './windowManager';
import {
  buildJacquardSlotsUI,
  buildPlacementUI,
  buildTemplateGallery,
  highlightActiveTemplate,
  syncZoneInputs,
  updateActiveBrushUI,
  updateFreeMotifControlsUI,
  updateSweaterMetaUI,
} from './panels';
import { getCanvasCoords, showToast } from './toast';

let lastEditorCell: { r: number; c: number } | null = null;
let shapeStartCell: { r: number; c: number } | null = null;
let shapeCurrCell: { r: number; c: number } | null = null;
let lastBgCoords: { x: number; y: number } | null = null;
let isSpacePanning = false;
let isDraggingPan = false;
let panDragStart = { x: 0, y: 0, panX: 0, panY: 0 };

export function setStudioDrawerTab(tab: StudioDrawerTab) {
  state.imgActiveStudioTab = tab;
  if (tab === 'bg') setActiveToolWindow('bg');
  else if (tab === 'ai') setActiveToolWindow('ai');
  else setActiveToolWindow('photo');
}

export function syncPhotoControlsUI() {
  const setSel = (id: string, val: string) => {
    const el = document.getElementById(id) as HTMLSelectElement | null;
    if (el && Array.from(el.options).some((o) => o.value === val)) el.value = val;
  };
  setSel('img-cols-select', String(state.imgTargetCols));
  setSel('img-colors-select', String(state.imgColorCount));
  setSel('img-mode-select', state.imgColorMode);
  setSel('img-sampling-select', state.imgSamplingMode);
  setSel('img-dither-select', state.imgDitherMode);
  setSel('img-sharpness-select', state.imgDetailBoost);
  setSel('img-max-row-colors', String(state.imgMaxColorsPerRow));
  setSel('img-bg-remove-mode', state.imgBgRemoveMode);

  const brEl = document.getElementById('img-brightness-slider') as HTMLInputElement | null;
  const brLbl = document.getElementById('img-brightness-label');
  if (brEl) brEl.value = String(state.imgBrightness);
  if (brLbl) brLbl.textContent = `${state.imgBrightness > 0 ? '+' : ''}${state.imgBrightness}%`;

  const coEl = document.getElementById('img-contrast-slider') as HTMLInputElement | null;
  const coLbl = document.getElementById('img-contrast-label');
  if (coEl) coEl.value = String(state.imgContrast);
  if (coLbl) coLbl.textContent = `${state.imgContrast > 0 ? '+' : ''}${state.imgContrast}%`;

  const saEl = document.getElementById('img-saturation-slider') as HTMLInputElement | null;
  const saLbl = document.getElementById('img-sat-label');
  if (saEl) saEl.value = String(state.imgSaturation);
  if (saLbl) saLbl.textContent = `${state.imgSaturation > 0 ? '+' : ''}${state.imgSaturation}%`;

  const biChk = document.getElementById('img-bilateral-chk') as HTMLInputElement | null;
  if (biChk) biChk.checked = state.imgBilateralSmooth;
  const dsChk = document.getElementById('img-despeckle-chk') as HTMLInputElement | null;
  if (dsChk) dsChk.checked = state.imgDespeckle;

  document.querySelectorAll<HTMLButtonElement>('.photo-preset-btn').forEach((btn) => {
    const active = btn.dataset.photoPreset === state.imgPreset;
    btn.classList.toggle('bg-terracotta', active);
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('border-terracotta', active);
    btn.classList.toggle('bg-white', !active);
    btn.classList.toggle('text-charcoal', !active);
    btn.classList.toggle('border-sand', !active);
  });
}

function drawCheckerBg(ctx: CanvasRenderingContext2D, w: number, h: number, cell = 8) {
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      ctx.fillStyle = ((x / cell + y / cell) & 1) === 0 ? '#F4EFE7' : '#E5DDD0';
      ctx.fillRect(x, y, cell, cell);
    }
  }
}

function renderBeforeAfterCompare(sourceCanvas?: HTMLCanvasElement) {
  const wrap = document.getElementById('img-before-after-wrap');
  const origCanvas = document.getElementById('img-compare-orig') as HTMLCanvasElement | null;
  const knitCanvas = document.getElementById('img-compare-knit') as HTMLCanvasElement | null;
  if (!wrap || !origCanvas || !knitCanvas || !sourceCanvas) return;

  wrap.classList.remove('hidden');

  const size = 136;
  origCanvas.width = size;
  origCanvas.height = size;
  const octx = origCanvas.getContext('2d')!;
  drawCheckerBg(octx, size, size);
  const scale = Math.min(size / sourceCanvas.width, size / sourceCanvas.height);
  const dw = sourceCanvas.width * scale;
  const dh = sourceCanvas.height * scale;
  octx.drawImage(sourceCanvas, (size - dw) / 2, (size - dh) / 2, dw, dh);

  knitCanvas.width = size;
  knitCanvas.height = size;
  const kctx = knitCanvas.getContext('2d')!;
  drawCheckerBg(kctx, size, size);
  const rows = state.patternRows || 1;
  const cols = state.patternCols || 1;
  const cell = Math.min(size / cols, size / rows);
  const ox = (size - cols * cell) / 2;
  const oy = (size - rows * cell) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = state.patternGrid[r]?.[c] ?? 0;
      if (state.hasCutoutBg && idx === 0) continue;
      kctx.fillStyle = state.jqColors[idx] || state.zones.body;
      kctx.fillRect(ox + c * cell, oy + r * cell, Math.ceil(cell + 0.2), Math.ceil(cell + 0.2));
    }
  }
}

export function updateBgRemoveUI(detectedHex: string | null) {
  const mode = state.imgBgRemoveMode;
  const row = document.getElementById('img-bg-controls-row');
  if (row) row.classList.toggle('hidden', mode === 'off');

  const tolLabel = document.getElementById('img-bg-tol-label');
  if (tolLabel) tolLabel.textContent = String(state.imgBgTolerance);
  const protectLabel = document.getElementById('img-bg-protect-label');
  if (protectLabel) protectLabel.textContent = `${state.imgBgObjectProtect}%`;

  const badge = document.getElementById('img-bg-color-badge');
  const picker = document.getElementById('img-bg-color-picker') as HTMLInputElement | null;
  if (state.imgBgCustomColor) {
    if (badge) badge.textContent = state.imgBgCustomColor.toUpperCase();
    if (picker) picker.value = state.imgBgCustomColor;
  } else if (detectedHex) {
    if (badge) badge.textContent = `Auto ${detectedHex}`;
    if (picker) picker.value = detectedHex;
  } else {
    if (badge) badge.textContent = 'Auto bordes';
  }

  document.querySelectorAll<HTMLButtonElement>('.bg-view-btn').forEach((btn) => {
    const active = btn.dataset.bgView === state.imgBgPreviewView;
    btn.classList.toggle('bg-white', active);
    btn.classList.toggle('text-charcoal', active);
    btn.classList.toggle('shadow-sm', active);
    btn.classList.toggle('text-muted', !active);
  });

  document.querySelectorAll<HTMLButtonElement>('.bg-brush-btn').forEach((btn) => {
    const active = btn.dataset.bgBrush === state.imgBgBrushMode;
    const modeVal = btn.dataset.bgBrush;
    btn.classList.toggle('bg-emerald-600', active && modeVal === 'protect');
    btn.classList.toggle('border-emerald-600', active && modeVal === 'protect');
    btn.classList.toggle('bg-red-600', active && modeVal === 'erase');
    btn.classList.toggle('border-red-600', active && modeVal === 'erase');
    btn.classList.toggle('bg-indigoYarn', active && modeVal === 'eyedropper');
    btn.classList.toggle('border-indigoYarn', active && modeVal === 'eyedropper');
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('bg-white', !active);
    btn.classList.toggle('text-charcoal', !active);
    btn.classList.toggle('border-sand', !active);
  });

  const hint = document.getElementById('img-bg-brush-hint');
  if (hint) {
    if (state.imgBgBrushMode === 'protect') {
      hint.innerHTML = 'Pinta en <strong class="text-emerald-700">verde</strong> para salvar objeto';
    } else if (state.imgBgBrushMode === 'erase') {
      hint.innerHTML = 'Pinta en <strong class="text-red-600">rojo</strong> para borrar fondo';
    } else {
      hint.innerHTML = 'Toca la foto para capturar color de fondo';
    }
  }

  const bgUndoBtn = document.getElementById('btn-bg-undo') as HTMLButtonElement | null;
  const bgRedoBtn = document.getElementById('btn-bg-redo') as HTMLButtonElement | null;
  if (bgUndoBtn) bgUndoBtn.disabled = state.bgMaskHistory.length <= 1;
  if (bgRedoBtn) bgRedoBtn.disabled = state.bgMaskRedo.length === 0;
}

export function runImageProcessingPipeline(onUpdate: () => void) {
  const res = processUploadedImageToGrid();
  updateBgRemoveUI(res.detectedHex);
  if (!res.ok) {
    if (res.errorMsg) showToast(res.errorMsg);
    return;
  }
  if (res.syncedBodyHex) syncZoneInputs();

  const trChk = document.getElementById('toggle-motif-transparent') as HTMLInputElement | null;
  if (trChk) trChk.checked = state.motifPos.transparentBg;

  syncPhotoControlsUI();
  renderBeforeAfterCompare(res.sourceCanvas);

  const statsEl = document.getElementById('img-detail-stats');
  if (statsEl) {
    const bgNote =
      state.imgBgRemoveMode !== 'off'
        ? res.removedPct > 0
          ? ` · Recorte ${res.removedPct}%`
          : ' · Sin recorte'
        : res.hasTransparency
          ? ' · PNG transp.'
          : '';
    statsEl.innerHTML = `<span>${res.usedColors} tonos · ${res.cols}×${res.rows} pts${bgNote}</span><span class="text-terracotta font-bold shrink-0">${res.modeLabel}</span>`;
  }

  updateActiveBrushUI();
  buildJacquardSlotsUI(onUpdate);
  buildTemplateGallery(onUpdate);
  highlightActiveTemplate();
  updateFreeMotifControlsUI();
  onUpdate();
}

export function setupEditorAndBgUI(editorCanvas: HTMLCanvasElement, onUpdate: () => void) {
  // Atajo opcional dentro de Editor
  document.querySelectorAll<HTMLButtonElement>('[data-studio-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setStudioDrawerTab((btn.dataset.studioTab as StudioDrawerTab) || 'convert');
    });
  });

  // 4 Estílos Pro 1-clic en Foto -> Jacquard
  const applyPhotoPreset = (preset: PhotoPreset) => {
    state.imgPreset = preset;
    if (preset === 'photo_hd') {
      state.imgTargetCols = Math.max(40, state.imgTargetCols < 40 ? 48 : state.imgTargetCols);
      state.imgColorCount = 'exact';
      state.imgColorMode = 'extract';
      state.imgSamplingMode = 'photo';
      state.imgDitherMode = 'sharp';
      state.imgDetailBoost = 'medium';
      state.imgMaxColorsPerRow = 0;
      state.imgBilateralSmooth = false;
      state.imgDespeckle = false;
      state.imgBrightness = 2;
      state.imgContrast = 8;
      state.imgSaturation = 10;
    } else if (preset === 'intarsia') {
      state.imgTargetCols = 40;
      state.imgColorCount = 10;
      state.imgColorMode = 'extract';
      state.imgSamplingMode = 'photo';
      state.imgDitherMode = 'sharp';
      state.imgDetailBoost = 'medium';
      state.imgMaxColorsPerRow = 0;
      state.imgBilateralSmooth = true;
      state.imgDespeckle = true;
      state.imgBrightness = 2;
      state.imgContrast = 12;
      state.imgSaturation = 14;
    } else if (preset === 'fair_isle') {
      state.imgTargetCols = 36;
      state.imgColorCount = 4;
      state.imgColorMode = 'extract';
      state.imgSamplingMode = 'photo';
      state.imgDitherMode = 'sharp';
      state.imgDetailBoost = 'high';
      state.imgMaxColorsPerRow = 2;
      state.imgBilateralSmooth = true;
      state.imgDespeckle = true;
      state.imgBrightness = 0;
      state.imgContrast = 16;
      state.imgSaturation = 14;
    } else {
      const nw = state.uploadedImage?.naturalWidth || 32;
      state.imgTargetCols = nw <= 64 ? Math.max(12, nw) : 32;
      state.imgColorCount = 'exact';
      state.imgColorMode = 'extract';
      state.imgSamplingMode = 'pixel_art';
      state.imgDitherMode = 'sharp';
      state.imgDetailBoost = 'off';
      state.imgMaxColorsPerRow = 0;
      state.imgBilateralSmooth = false;
      state.imgDespeckle = false;
      state.imgBrightness = 0;
      state.imgContrast = 0;
      state.imgSaturation = 0;
    }
    syncPhotoControlsUI();
    if (state.uploadedImage) {
      runImageProcessingPipeline(onUpdate);
      showToast(`Estilo aplicado: ${preset === 'photo_hd' ? 'Foto HD' : preset === 'intarsia' ? 'Intarsia Limpia' : preset === 'fair_isle' ? 'Fair Isle Pro' : 'Pixel-Art Nítido'}`);
    }
  };

  document.querySelectorAll<HTMLButtonElement>('.photo-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyPhotoPreset((btn.dataset.photoPreset as PhotoPreset) || 'photo_hd'));
  });

  const updateEditorToolButtons = () => {
    document.querySelectorAll<HTMLButtonElement>('.ed-tool-btn').forEach((b) => {
      const active = b.dataset.tool === state.editorTool;
      b.classList.toggle('bg-terracotta', active);
      b.classList.toggle('text-white', active);
      b.classList.toggle('border-terracotta', active);
      b.classList.toggle('bg-white', !active);
      b.classList.toggle('text-charcoal', !active);
      b.classList.toggle('border-sand', !active);
    });
    const selBar = document.getElementById('editor-selection-actions');
    if (selBar) {
      selBar.classList.toggle('hidden', state.editorTool !== 'select' && !state.selectionRect);
    }
  };

  document.querySelectorAll<HTMLButtonElement>('.ed-tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.editorTool = (btn.dataset.tool as EditorTool) || 'brush';
      updateEditorToolButtons();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.ed-brush-size-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sz = parseInt(btn.dataset.brushSize || '1', 10) as 1 | 2 | 3 | 5;
      state.editorBrushSize = sz;
      document.querySelectorAll<HTMLButtonElement>('.ed-brush-size-btn').forEach((b) => {
        const active = Number(b.dataset.brushSize) === sz;
        b.classList.toggle('bg-indigoYarn', active);
        b.classList.toggle('text-white', active);
        b.classList.toggle('border-indigoYarn', active);
        b.classList.toggle('bg-white', !active);
        b.classList.toggle('text-charcoal', !active);
      });
    });
  });

  const zoomLabel = document.getElementById('ed-zoom-label');
  const setEditorZoom = (nextZoom: number) => {
    state.editorZoom = Math.max(0.25, Math.min(8, Math.round(nextZoom * 4) / 4));
    if (zoomLabel) zoomLabel.textContent = `${Math.round(state.editorZoom * 100)}%`;
    renderEditorCanvas(
      editorCanvas,
      shapeStartCell && shapeCurrCell
        ? { r0: shapeStartCell.r, c0: shapeStartCell.c, r1: shapeCurrCell.r, c1: shapeCurrCell.c }
        : null
    );
  };
  document.getElementById('ed-zoom-in')?.addEventListener('click', () => setEditorZoom(state.editorZoom + 0.25));
  document.getElementById('ed-zoom-out')?.addEventListener('click', () => setEditorZoom(state.editorZoom - 0.25));
  document.getElementById('ed-zoom-reset')?.addEventListener('click', () => {
    state.editorPanX = 0;
    state.editorPanY = 0;
    setEditorZoom(1);
  });

  document.getElementById('ed-stylus-only')?.addEventListener('change', (e) => {
    state.editorStylusOnly = (e.target as HTMLInputElement).checked;
    showToast(state.editorStylusOnly ? 'Solo lápiz activo' : 'Dedo y lápiz activados');
  });
  document.getElementById('ed-draw-on-preview')?.addEventListener('change', (e) => {
    state.drawOnPreview = (e.target as HTMLInputElement).checked;
    showToast(state.drawOnPreview ? 'Dibujo en vista previa activado' : 'Dibujo directo desactivado');
  });
  document.getElementById('ed-toggle-floats')?.addEventListener('change', (e) => {
    state.showFloats = (e.target as HTMLInputElement).checked;
    renderEditorCanvas(editorCanvas);
  });
  document.getElementById('ed-toggle-autosymbols')?.addEventListener('change', (e) => {
    state.showAutoSymbols = (e.target as HTMLInputElement).checked;
    renderEditorCanvas(editorCanvas);
  });

  const symRow = document.getElementById('editor-symbols-row');
  if (symRow) {
    const clearSymBtn = document.createElement('button');
    clearSymBtn.type = 'button';
    clearSymBtn.title = 'Pintar sin símbolo técnico';
    clearSymBtn.textContent = '∅';
    clearSymBtn.className = 'sym-btn w-6 h-6 rounded-lg border text-[11px] font-bold bg-indigoYarn text-white border-indigoYarn';
    clearSymBtn.addEventListener('click', () => {
      state.activeSymbolId = null;
      symRow.querySelectorAll('button').forEach((b) => b.classList.remove('ring-2', 'ring-terracotta'));
      clearSymBtn.classList.add('ring-2', 'ring-terracotta');
    });
    symRow.appendChild(clearSymBtn);

    KNIT_SYMBOLS.forEach((sym) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = `${sym.name}: ${sym.desc}`;
      b.className = 'sym-btn w-6 h-6 rounded-lg border border-sand bg-white hover:border-terracotta text-[11px] font-bold text-charcoal';
      b.textContent = sym.code;
      b.addEventListener('click', () => {
        state.activeSymbolId = sym.id;
        symRow.querySelectorAll('button').forEach((x) => x.classList.remove('ring-2', 'ring-terracotta'));
        b.classList.add('ring-2', 'ring-terracotta');
        showToast(`${sym.name} (${sym.code})`);
      });
      symRow.appendChild(b);
    });
  }

  document.getElementById('ed-symmetry')?.addEventListener('click', (e) => {
    state.editorSymmetry = !state.editorSymmetry;
    const btn = e.currentTarget as HTMLElement;
    btn.classList.toggle('bg-terracotta', state.editorSymmetry);
    btn.classList.toggle('text-white', state.editorSymmetry);
    btn.classList.toggle('border-terracotta', state.editorSymmetry);
    renderEditorCanvas(editorCanvas);
  });

  document.getElementById('ed-undo')?.addEventListener('click', () => {
    if (undoEditorAction()) {
      updateActiveBrushUI();
      buildJacquardSlotsUI(onUpdate);
      onUpdate();
      showToast('Deshecho');
    }
  });
  document.getElementById('ed-redo')?.addEventListener('click', () => {
    if (redoEditorAction()) {
      updateActiveBrushUI();
      buildJacquardSlotsUI(onUpdate);
      onUpdate();
      showToast('Rehecho');
    }
  });
  document.getElementById('ed-clear')?.addEventListener('click', () => {
    state.patternGrid = Array.from({ length: state.patternRows }, () => Array<number>(state.patternCols).fill(0));
    state.symbolGrid = Array.from({ length: state.patternRows }, () => Array<string | null>(state.patternCols).fill(null));
    state.hasCutoutBg = false;
    state.selectionRect = null;
    pushEditorHistory();
    onUpdate();
    showToast('Patrón limpiado');
  });

  document.getElementById('ed-shift-left')?.addEventListener('click', () => { shiftPattern(0, -1); onUpdate(); });
  document.getElementById('ed-shift-right')?.addEventListener('click', () => { shiftPattern(0, 1); onUpdate(); });
  document.getElementById('ed-shift-up')?.addEventListener('click', () => { shiftPattern(-1, 0); onUpdate(); });
  document.getElementById('ed-shift-down')?.addEventListener('click', () => { shiftPattern(1, 0); onUpdate(); });

  document.getElementById('sel-copy')?.addEventListener('click', () => { if (copySelection(false)) showToast('Copiado'); });
  document.getElementById('sel-cut')?.addEventListener('click', () => { if (copySelection(true)) { onUpdate(); showToast('Cortado'); } });
  document.getElementById('sel-paste')?.addEventListener('click', () => { if (pasteSelection()) { onUpdate(); showToast('Pegado'); } });
  document.getElementById('sel-flip-h')?.addEventListener('click', () => { if (flipSelection('h')) { onUpdate(); showToast('Espejo H'); } });
  document.getElementById('sel-flip-v')?.addEventListener('click', () => { if (flipSelection('v')) { onUpdate(); showToast('Espejo V'); } });
  document.getElementById('sel-rot-90')?.addEventListener('click', () => { if (rotateSelection90()) { onUpdate(); showToast('Rotado 90°'); } });
  document.getElementById('sel-fill')?.addEventListener('click', () => { if (fillSelectionWithActiveColor()) { onUpdate(); showToast('Rellenado'); } });
  document.getElementById('sel-clear')?.addEventListener('click', () => {
    state.selectionRect = null;
    updateEditorToolButtons();
    renderEditorCanvas(editorCanvas);
  });

  document.getElementById('btn-apply-big-center')?.addEventListener('click', () => {
    state.placement = 'big_center';
    state.motifPos.x = 0.5;
    state.motifPos.y = 0.42;
    updateSweaterMetaUI();
    buildPlacementUI(onUpdate);
    updateFreeMotifControlsUI();
    onUpdate();
    showToast('Motivo libre centrado en la prenda');
  });

  const editorScrollBox = document.getElementById('editor-scroll-box');
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
      isSpacePanning = true;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (e.shiftKey) { if (redoEditorAction()) onUpdate(); }
      else { if (undoEditorAction()) onUpdate(); }
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') isSpacePanning = false;
  });

  editorCanvas.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setEditorZoom(state.editorZoom + (e.deltaY < 0 ? 0.25 : -0.25));
      }
    },
    { passive: false }
  );

  const getCellFromPointer = (evt: PointerEvent) => {
    const m = (editorCanvas as any)._gridMetrics as GridMetrics | undefined;
    if (!m || !state.patternGrid.length) return null;
    const { x, y } = getCanvasCoords(editorCanvas, evt);
    const c = Math.floor((x - m.padLeft) / m.cell);
    const r = Math.floor((y - m.padTop) / m.cell);
    if (r < 0 || r >= m.rows || c < 0 || c >= m.cols) return null;
    return { r, c, m };
  };

  editorCanvas.addEventListener('pointerdown', (evt: PointerEvent) => {
    if (isSpacePanning || evt.button === 1 || (state.editorStylusOnly && evt.pointerType === 'touch')) {
      if (editorScrollBox) {
        isDraggingPan = true;
        panDragStart = { x: evt.clientX, y: evt.clientY, panX: editorScrollBox.scrollLeft, panY: editorScrollBox.scrollTop };
        editorCanvas.setPointerCapture(evt.pointerId);
      }
      return;
    }

    const hit = getCellFromPointer(evt);
    if (!hit) return;
    evt.preventDefault();
    editorCanvas.setPointerCapture(evt.pointerId);

    const { r, c, m } = hit;
    const slot = state.activeJqSlot;

    if (state.editorTool === 'eyedropper') {
      const pickedSlot = state.patternGrid[r]?.[c] ?? 0;
      state.activeJqSlot = pickedSlot;
      state.activeBrushHex = state.jqColors[pickedSlot] || state.zones.body;
      updateActiveBrushUI();
      buildJacquardSlotsUI(onUpdate);
      showToast(`Gotero: ${state.activeBrushHex}`);
      return;
    }

    if (state.editorTool === 'wand') {
      floodFillGrid(r, c, 0);
      if (state.editorSymmetry) floodFillGrid(r, m.cols - 1 - c, 0);
      state.hasCutoutBg = true;
      state.motifPos.transparentBg = true;
      const trChk = document.getElementById('toggle-motif-transparent') as HTMLInputElement | null;
      if (trChk) trChk.checked = true;
      pushEditorHistory();
      onUpdate();
      showToast('Área borrada (fondo transparente)');
      return;
    }

    if (state.editorTool === 'bucket') {
      floodFillGrid(r, c, slot);
      if (state.editorSymmetry) floodFillGrid(r, m.cols - 1 - c, slot);
      pushEditorHistory();
      onUpdate();
      return;
    }

    if (state.editorTool === 'select') {
      state.isDrawingEditor = true;
      state.selectionRect = { r0: r, c0: c, r1: r, c1: c };
      updateEditorToolButtons();
      renderEditorCanvas(editorCanvas);
      return;
    }

    if (state.editorTool === 'line' || state.editorTool === 'rect' || state.editorTool === 'ellipse') {
      state.isDrawingEditor = true;
      shapeStartCell = { r, c };
      shapeCurrCell = { r, c };
      renderEditorCanvas(editorCanvas, { r0: r, c0: c, r1: r, c1: c });
      return;
    }

    state.isDrawingEditor = true;
    lastEditorCell = { r, c };
    paintCellWithBrush(r, c, slot, state.editorBrushSize, state.activeSymbolId);
    invalidateRenderCaches(false, true);
    onUpdate();
  });

  editorCanvas.addEventListener('pointermove', (evt: PointerEvent) => {
    if (isDraggingPan && editorScrollBox) {
      editorScrollBox.scrollLeft = panDragStart.panX - (evt.clientX - panDragStart.x);
      editorScrollBox.scrollTop = panDragStart.panY - (evt.clientY - panDragStart.y);
      return;
    }
    if (!state.isDrawingEditor) return;
    if (state.editorStylusOnly && evt.pointerType === 'touch') return;
    const hit = getCellFromPointer(evt);
    if (!hit) return;
    const { r, c } = hit;

    if (state.editorTool === 'select' && state.selectionRect) {
      state.selectionRect.r1 = r;
      state.selectionRect.c1 = c;
      renderEditorCanvas(editorCanvas);
      return;
    }

    if ((state.editorTool === 'line' || state.editorTool === 'rect' || state.editorTool === 'ellipse') && shapeStartCell) {
      shapeCurrCell = { r, c };
      renderEditorCanvas(editorCanvas, { r0: shapeStartCell.r, c0: shapeStartCell.c, r1: r, c1: c });
      return;
    }

    const slot = state.activeJqSlot;
    if (lastEditorCell) {
      paintLineBresenham(lastEditorCell.r, lastEditorCell.c, r, c, slot, state.editorBrushSize, state.activeSymbolId);
    } else {
      paintCellWithBrush(r, c, slot, state.editorBrushSize, state.activeSymbolId);
    }
    lastEditorCell = { r, c };
    invalidateRenderCaches(false, true);
    onUpdate();
  });

  const endEditorStroke = () => {
    if (isDraggingPan) {
      isDraggingPan = false;
      return;
    }
    if (!state.isDrawingEditor) return;
    state.isDrawingEditor = false;
    lastEditorCell = null;

    if (state.editorTool === 'select') {
      updateEditorToolButtons();
      renderEditorCanvas(editorCanvas);
      return;
    }

    if ((state.editorTool === 'line' || state.editorTool === 'rect' || state.editorTool === 'ellipse') && shapeStartCell && shapeCurrCell) {
      const pts = getShapeCells(state.editorTool, shapeStartCell.r, shapeStartCell.c, shapeCurrCell.r, shapeCurrCell.c);
      for (const [pr, pc] of pts) {
        paintCellWithBrush(pr, pc, state.activeJqSlot, 1, state.activeSymbolId);
      }
      shapeStartCell = null;
      shapeCurrCell = null;
      pushEditorHistory();
      onUpdate();
      return;
    }

    pushEditorHistory();
    onUpdate();
  };

  editorCanvas.addEventListener('pointerup', endEditorStroke);
  editorCanvas.addEventListener('pointercancel', endEditorStroke);

  // =========================================================================
  // CONVERSOR DE IMAGEN REAL A JACQUARD + RECORTE DE FONDO
  // =========================================================================
  const imgInput = document.getElementById('img-upload-input') as HTMLInputElement | null;
  document.getElementById('btn-upload-image')?.addEventListener('click', () => imgInput?.click());

  imgInput?.addEventListener('change', (evt) => {
    const target = evt.target as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        state.uploadedImage = img;
        const previewCanvas = buildAnalysisCanvas(img, 400);
        state.uploadedPreviewCanvas = previewCanvas;
        state.uploadedAnalysis = buildImageAnalysis(previewCanvas);
        state.imgBgManualMask = new Int8Array(state.uploadedAnalysis.total);
        state.bgMaskHistory = [new Int8Array(state.uploadedAnalysis.total)];
        state.bgMaskRedo = [];
        state.bgPreviewZoom = 1;
        state.bgPreviewPanX = 0;
        state.bgPreviewPanY = 0;
        state.lastBgPreviewData = null;
        state.imgBgCustomColor = null;

        const backdrop = detectAutoBackdropProfile(state.uploadedAnalysis);
        const nw = img.naturalWidth || img.width;
        const nh = img.naturalHeight || img.height;

        if (nw <= 96 && nh <= 96) {
          state.imgPreset = 'pixel_art';
          state.imgTargetCols = Math.max(12, Math.min(64, nw));
          state.imgColorCount = 'exact';
          state.imgSamplingMode = 'pixel_art';
          state.imgDetailBoost = 'off';
          state.imgDitherMode = 'sharp';
          state.imgBilateralSmooth = false;
          state.imgBrightness = 0;
          state.imgContrast = 0;
          state.imgSaturation = 0;
        } else {
          state.imgPreset = 'photo_hd';
          const estAspect = nh / Math.max(1, nw);
          state.imgTargetCols = estAspect > 1.35 ? 36 : 48;
          state.imgColorCount = 'exact';
          state.imgSamplingMode = 'photo';
          state.imgDetailBoost = 'medium';
          state.imgDitherMode = 'sharp';
          state.imgBilateralSmooth = false;
          state.imgDespeckle = false;
          state.imgBrightness = 2;
          state.imgContrast = 8;
          state.imgSaturation = 10;
        }

        if (backdrop.hasNativeAlpha) {
          state.imgBgRemoveMode = 'off';
        } else if (backdrop.hasUniformBackdrop) {
          state.imgBgRemoveMode = 'smart_subject';
          state.imgBgTolerance = 24;
          state.imgBgObjectProtect = 68;
          state.imgBgAutoTrim = true;
          state.imgBgCleanHalo = true;
        } else {
          state.imgBgRemoveMode = 'off';
        }

        document.getElementById('img-upload-status')!.textContent = file.name;
        document.getElementById('img-convert-controls')?.classList.remove('hidden');
        document.getElementById('btn-apply-big-center')?.classList.remove('hidden');
        state.placement = 'big_center';
        updateSweaterMetaUI();
        buildPlacementUI(onUpdate);
        updateBgRemoveUI(null);
        syncPhotoControlsUI();
        setActiveToolWindow('photo');
        runImageProcessingPipeline(onUpdate);

        // Si tras el auto-recorte el sujeto es muy vertical (ej: mascota alta), ajusta escala a 32-36p para que quepa armónicamente en el pecho
        if (state.patternRows > 72 && state.imgPreset === 'photo_hd' && state.imgTargetCols > 32) {
          state.imgTargetCols = 32;
          syncPhotoControlsUI();
          runImageProcessingPipeline(onUpdate);
        }

        if (backdrop.hasNativeAlpha) {
          showToast('PNG transparente detectado y ajustado al sujeto');
        } else if (backdrop.hasUniformBackdrop) {
          showToast('Fondo uniforme quitado automáticamente (edítalo en ✂️ Fondo)');
        } else {
          showToast('Foto convertida en HD — prueba los estilos rápidos arriba');
        }
      };
      img.onerror = () => showToast('No se pudo leer la imagen');
      img.src = String(e.target?.result || '');
    };
    reader.readAsDataURL(file);
    target.value = '';
  });

  document.getElementById('img-cols-select')?.addEventListener('change', (e) => {
    state.imgTargetCols = parseInt((e.target as HTMLSelectElement).value, 10) || 48;
    runImageProcessingPipeline(onUpdate);
  });
  document.getElementById('img-colors-select')?.addEventListener('change', (e) => {
    const val = (e.target as HTMLSelectElement).value;
    state.imgColorCount = val === 'exact' ? 'exact' : parseInt(val, 10) || 16;
    runImageProcessingPipeline(onUpdate);
  });
  document.getElementById('img-mode-select')?.addEventListener('change', (e) => {
    state.imgColorMode = (e.target as HTMLSelectElement).value as any;
    runImageProcessingPipeline(onUpdate);
  });
  document.getElementById('img-dither-select')?.addEventListener('change', (e) => {
    state.imgDitherMode = (e.target as HTMLSelectElement).value as any;
    runImageProcessingPipeline(onUpdate);
  });
  document.getElementById('img-sharpness-select')?.addEventListener('change', (e) => {
    state.imgDetailBoost = (e.target as HTMLSelectElement).value as any;
    runImageProcessingPipeline(onUpdate);
  });
  document.getElementById('img-sampling-select')?.addEventListener('change', (e) => {
    state.imgSamplingMode = (e.target as HTMLSelectElement).value as any;
    runImageProcessingPipeline(onUpdate);
  });
  document.getElementById('img-max-row-colors')?.addEventListener('change', (e) => {
    state.imgMaxColorsPerRow = parseInt((e.target as HTMLSelectElement).value, 10) || 0;
    runImageProcessingPipeline(onUpdate);
  });
  document.getElementById('img-bilateral-chk')?.addEventListener('change', (e) => {
    state.imgBilateralSmooth = (e.target as HTMLInputElement).checked;
    runImageProcessingPipeline(onUpdate);
  });
  document.getElementById('img-despeckle-chk')?.addEventListener('change', (e) => {
    state.imgDespeckle = (e.target as HTMLInputElement).checked;
    runImageProcessingPipeline(onUpdate);
  });

  let toneRaf: number | null = null;
  const scheduleToneReprocess = () => {
    if (toneRaf) return;
    toneRaf = requestAnimationFrame(() => {
      toneRaf = null;
      runImageProcessingPipeline(onUpdate);
    });
  };
  document.getElementById('img-brightness-slider')?.addEventListener('input', (e) => {
    state.imgBrightness = parseInt((e.target as HTMLInputElement).value, 10) || 0;
    const lbl = document.getElementById('img-brightness-label');
    if (lbl) lbl.textContent = `${state.imgBrightness > 0 ? '+' : ''}${state.imgBrightness}%`;
    scheduleToneReprocess();
  });
  document.getElementById('img-contrast-slider')?.addEventListener('input', (e) => {
    state.imgContrast = parseInt((e.target as HTMLInputElement).value, 10) || 0;
    document.getElementById('img-contrast-label')!.textContent = `${state.imgContrast > 0 ? '+' : ''}${state.imgContrast}%`;
    scheduleToneReprocess();
  });
  document.getElementById('img-saturation-slider')?.addEventListener('input', (e) => {
    state.imgSaturation = parseInt((e.target as HTMLInputElement).value, 10) || 0;
    document.getElementById('img-sat-label')!.textContent = `${state.imgSaturation > 0 ? '+' : ''}${state.imgSaturation}%`;
    scheduleToneReprocess();
  });

  document.getElementById('img-bg-remove-mode')?.addEventListener('change', (e) => {
    state.imgBgRemoveMode = (e.target as HTMLSelectElement).value as any;
    if (state.imgBgRemoveMode !== 'off') {
      state.motifPos.transparentBg = true;
      const trChk = document.getElementById('toggle-motif-transparent') as HTMLInputElement | null;
      if (trChk) trChk.checked = true;
    }
    updateBgRemoveUI(null);
    runImageProcessingPipeline(onUpdate);
  });

  let bgSliderRaf: number | null = null;
  const scheduleBgReprocess = () => {
    if (bgSliderRaf) return;
    bgSliderRaf = requestAnimationFrame(() => {
      bgSliderRaf = null;
      runImageProcessingPipeline(onUpdate);
    });
  };

  document.getElementById('img-bg-tolerance')?.addEventListener('input', (e) => {
    state.imgBgTolerance = parseInt((e.target as HTMLInputElement).value, 10) || 26;
    document.getElementById('img-bg-tol-label')!.textContent = String(state.imgBgTolerance);
    scheduleBgReprocess();
  });
  document.getElementById('img-bg-protect')?.addEventListener('input', (e) => {
    state.imgBgObjectProtect = parseInt((e.target as HTMLInputElement).value, 10);
    document.getElementById('img-bg-protect-label')!.textContent = `${state.imgBgObjectProtect}%`;
    scheduleBgReprocess();
  });
  document.getElementById('img-bg-color-picker')?.addEventListener('input', (e) => {
    state.imgBgCustomColor = (e.target as HTMLInputElement).value;
    updateBgRemoveUI(state.imgBgCustomColor);
    scheduleBgReprocess();
  });
  document.getElementById('btn-bg-color-auto')?.addEventListener('click', () => {
    state.imgBgCustomColor = null;
    runImageProcessingPipeline(onUpdate);
    showToast('Fondo autodetectado');
  });
  document.getElementById('img-bg-keep-main')?.addEventListener('change', (e) => {
    state.imgBgKeepMainOnly = (e.target as HTMLInputElement).checked;
    runImageProcessingPipeline(onUpdate);
  });
  document.getElementById('img-bg-trim')?.addEventListener('change', (e) => {
    state.imgBgAutoTrim = (e.target as HTMLInputElement).checked;
    runImageProcessingPipeline(onUpdate);
  });
  document.getElementById('img-bg-halo')?.addEventListener('change', (e) => {
    state.imgBgCleanHalo = (e.target as HTMLInputElement).checked;
    runImageProcessingPipeline(onUpdate);
  });

  document.querySelectorAll<HTMLButtonElement>('.bg-view-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.imgBgPreviewView = (btn.dataset.bgView as any) || 'cutout';
      updateBgRemoveUI(null);
      renderBgPreviewCanvas();
    });
  });
  document.querySelectorAll<HTMLButtonElement>('.bg-brush-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.imgBgBrushMode = (btn.dataset.bgBrush as any) || 'protect';
      updateBgRemoveUI(null);
    });
  });
  document.getElementById('img-bg-brush-size')?.addEventListener('input', (e) => {
    state.imgBgBrushSize = parseInt((e.target as HTMLInputElement).value, 10) || 10;
  });

  document.getElementById('btn-bg-zoom-in')?.addEventListener('click', () => {
    state.bgPreviewZoom = Math.min(4, state.bgPreviewZoom + 0.5);
    renderBgPreviewCanvas();
  });
  document.getElementById('btn-bg-zoom-out')?.addEventListener('click', () => {
    state.bgPreviewZoom = Math.max(1, state.bgPreviewZoom - 0.5);
    if (state.bgPreviewZoom === 1) {
      state.bgPreviewPanX = 0;
      state.bgPreviewPanY = 0;
    }
    renderBgPreviewCanvas();
  });
  document.getElementById('btn-bg-undo')?.addEventListener('click', () => {
    if (undoBgMask()) {
      runImageProcessingPipeline(onUpdate);
      showToast('Máscara deshecha');
    }
  });
  document.getElementById('btn-bg-redo')?.addEventListener('click', () => {
    if (redoBgMask()) {
      runImageProcessingPipeline(onUpdate);
      showToast('Máscara rehecha');
    }
  });
  document.getElementById('btn-bg-reset-mask')?.addEventListener('click', () => {
    if (state.uploadedAnalysis) {
      state.imgBgManualMask = new Int8Array(state.uploadedAnalysis.total);
      pushBgMaskHistory();
      runImageProcessingPipeline(onUpdate);
      showToast('Marcas reiniciadas');
    }
  });

  const bgPreviewCanvas = document.getElementById('img-bg-preview-canvas') as HTMLCanvasElement | null;
  if (bgPreviewCanvas) {
    bgPreviewCanvas.addEventListener('pointerdown', (evt: PointerEvent) => {
      if (state.imgBgRemoveMode === 'off' || !state.uploadedAnalysis) return;
      evt.preventDefault();
      bgPreviewCanvas.setPointerCapture(evt.pointerId);
      const coords = getCanvasCoords(bgPreviewCanvas, evt);

      if (state.imgBgBrushMode === 'eyedropper') {
        const picked = sampleBgAnalysisColorAt(coords.x, coords.y);
        if (picked) {
          state.imgBgCustomColor = picked;
          state.imgBgBrushMode = 'protect';
          updateBgRemoveUI(picked);
          runImageProcessingPipeline(onUpdate);
          showToast(`Fondo capturado: ${picked}`);
        }
        return;
      }

      ensureManualMask(state.uploadedAnalysis);
      state.isPaintingBgMask = true;
      lastBgCoords = coords;
      paintBgStrokeSegment(coords.x, coords.y, coords.x, coords.y);
    });

    bgPreviewCanvas.addEventListener('pointermove', (evt: PointerEvent) => {
      if (!state.isPaintingBgMask) return;
      const coords = getCanvasCoords(bgPreviewCanvas, evt);
      if (lastBgCoords) {
        paintBgStrokeSegment(lastBgCoords.x, lastBgCoords.y, coords.x, coords.y);
      } else {
        paintBgStrokeSegment(coords.x, coords.y, coords.x, coords.y);
      }
      lastBgCoords = coords;
    });

    const endBgStroke = () => {
      if (!state.isPaintingBgMask) return;
      state.isPaintingBgMask = false;
      lastBgCoords = null;
      pushBgMaskHistory();
      runImageProcessingPipeline(onUpdate);
    };

    bgPreviewCanvas.addEventListener('pointerup', endBgStroke);
    bgPreviewCanvas.addEventListener('pointercancel', endBgStroke);
  }
}
