import './styles/main.css';

import { GAUGE_SPECS, SIZE_PRESETS } from './data/sweaters';
import { paintCellWithBrush, paintLineBresenham, renderEditorCanvas } from './engine/editorEngine';
import { exportChartCsv, exportSweaterPng, exportTechnicalChartPng, renderPrintableSheet } from './engine/exporter';
import { init3dGarmentViewport, rebuild3dGarment, reset3dCamera, sync3dBackdropTheme } from './engine/garment3dEngine';
import { hitTestMotif, hitTestSweater, type GarmentGeometry } from './engine/garmentGeometry';
import { renderSwatchRepeatCanvas, renderSweaterCanvas } from './engine/garmentRenderer';
import { renderPatternPiecesCanvas } from './engine/knitTextureStudio';
import { renderMacroStitch3d } from './engine/macroStitch3dEngine';
import { invalidateRenderCaches, pushEditorHistory, state, syncActiveVariantSnapshot } from './state/store';
import { loadRulerCalibration, restoreLastProjectIfAny, saveProjectToDb } from './state/storage';
import type { GaugeId, JacquardBackingMode, LayoutMode } from './types/atelier';
import { runImageProcessingPipeline, setupEditorAndBgUI } from './ui/editorUI';
import { setupKnittingModeUI } from './ui/knittingModeUI';
import { setupNvidiaStudioUI } from './ui/nvidiaStudioUI';
import {
  buildColorwaysUI,
  buildGarmentTypesUI,
  buildJacquardSlotsUI,
  buildPlacementUI,
  buildPresetPalettesUI,
  buildSizePresetsUI,
  buildSwatchUI,
  buildTemplateGallery,
  buildYarnTypesUI,
  loadTemplateById,
  syncMeasuresInputs,
  syncYarnPhysicsInputs,
  syncZoneInputs,
  updateActiveBrushUI,
  updateFreeMotifControlsUI,
  updateMeasuresAndFitUI,
  updateSweaterMetaUI,
  updateYarnProportionsUI,
} from './ui/panels';
import { setupProjectsAndVariantsUI } from './ui/projectsUI';
import { setupSwatchesAndRulerUI } from './ui/swatchesRulerUI';
import { getCanvasCoords, showToast } from './ui/toast';
import { setupTutorialUI } from './ui/tutorialUI';
import { setupWindowManagerUI } from './ui/windowManager';

const sweaterCanvas = document.getElementById('sweater-canvas') as HTMLCanvasElement;
const editorCanvas = document.getElementById('editor-canvas') as HTMLCanvasElement;
const swatchRepeatCanvas = document.getElementById('swatch-repeat-canvas') as HTMLCanvasElement;
const macroStitchCanvas = document.getElementById('macro-stitch-canvas') as HTMLCanvasElement | null;
const patternPiecesCanvas = document.getElementById('pattern-pieces-canvas') as HTMLCanvasElement | null;

let hasWebGlStudio = false;
let showPatternPiecesStrip = true;

function syncStudioThemeUI() {
  document.body.classList.toggle('studio-dark', state.studioDarkMode);
  const icon = document.getElementById('studio-theme-icon');
  if (icon) icon.textContent = state.studioDarkMode ? '☀️' : '🌙';
  sync3dBackdropTheme();
  if (macroStitchCanvas && state.showMacroStitch && state.sweaterViewMode === '3d') {
    renderMacroStitch3d(macroStitchCanvas);
  }
}

function syncViewModeUI() {
  const is3d = state.sweaterViewMode === '3d' && hasWebGlStudio;
  document.getElementById('sweater-3d-wrapper')?.classList.toggle('hidden', !is3d);
  document.getElementById('sweater-2d-wrapper')?.classList.toggle('hidden', is3d);

  const btn3d = document.getElementById('btn-view-3d');
  const btn2d = document.getElementById('btn-view-2d');
  if (btn3d) {
    btn3d.classList.toggle('bg-terracotta', is3d);
    btn3d.classList.toggle('text-white', is3d);
    btn3d.classList.toggle('shadow-sm', is3d);
    btn3d.classList.toggle('text-muted', !is3d);
  }
  if (btn2d) {
    btn2d.classList.toggle('bg-indigoYarn', !is3d);
    btn2d.classList.toggle('text-white', !is3d);
    btn2d.classList.toggle('shadow-sm', !is3d);
    btn2d.classList.toggle('text-muted', is3d);
  }

  document.getElementById('btn-3d-rotate')?.classList.toggle('hidden', !is3d);
  document.getElementById('btn-3d-reset')?.classList.toggle('hidden', !is3d);
  document.getElementById('btn-toggle-macro')?.classList.toggle('hidden', !is3d);
  document.getElementById('macro-stitch-card')?.classList.toggle('hidden', !is3d || !state.showMacroStitch);
  document.getElementById('pattern-pieces-card')?.classList.toggle('hidden', !showPatternPiecesStrip);

  const rotBtn = document.getElementById('btn-3d-rotate');
  if (rotBtn) {
    rotBtn.classList.toggle('bg-terracotta', state.autoRotate3D);
    rotBtn.classList.toggle('text-white', state.autoRotate3D);
    rotBtn.classList.toggle('border-terracotta', state.autoRotate3D);
  }
}

function renderGarmentPreview() {
  if (state.sweaterViewMode === '3d' && hasWebGlStudio) {
    rebuild3dGarment();
  } else {
    renderSweaterCanvas(sweaterCanvas);
  }
  if (macroStitchCanvas && state.showMacroStitch && state.sweaterViewMode === '3d') {
    renderMacroStitch3d(macroStitchCanvas);
  }
  if (patternPiecesCanvas && showPatternPiecesStrip) {
    renderPatternPiecesCanvas(patternPiecesCanvas);
  }
}

let autosaveTimer: number | null = null;
function scheduleAutosave() {
  if (autosaveTimer) window.clearTimeout(autosaveTimer);
  autosaveTimer = window.setTimeout(() => {
    void saveProjectToDb();
  }, 900);
}

function renderAll() {
  if (state.sweaterViewMode === '3d' && hasWebGlStudio) {
    rebuild3dGarment();
  } else {
    renderSweaterCanvas(sweaterCanvas);
  }
  if (macroStitchCanvas && state.showMacroStitch && state.sweaterViewMode === '3d') {
    renderMacroStitch3d(macroStitchCanvas);
  }
  if (patternPiecesCanvas && showPatternPiecesStrip) {
    renderPatternPiecesCanvas(patternPiecesCanvas);
  }
  renderEditorCanvas(editorCanvas);
  if (state.layout === 'swatch') {
    renderSwatchRepeatCanvas(swatchRepeatCanvas);
  }
  updateYarnProportionsUI();
  updateFreeMotifControlsUI();
  updateMeasuresAndFitUI();
  scheduleAutosave();
}

function applyColorToActiveSlot(hex: string) {
  state.jqColors[state.activeJqSlot] = hex;
  state.activeBrushHex = hex;
  const picker = document.getElementById('custom-yarn-picker') as HTMLInputElement | null;
  if (picker) picker.value = hex;

  if (state.activeJqSlot === 0 && state.syncJacquardBg) {
    state.zones.body = hex;
    if (state.sleevesSameAsBody) state.zones.sleeves = hex;
    syncZoneInputs();
  }

  invalidateRenderCaches(false, true);
  syncActiveVariantSnapshot();
  updateActiveBrushUI();
  buildJacquardSlotsUI(renderAll);
  buildTemplateGallery(renderAll);
  renderAll();
}

function applyColorToZone(zone: string, hex: string) {
  if (zone === 'body') {
    state.zones.body = hex;
    if (state.sleevesSameAsBody) state.zones.sleeves = hex;
    if (state.syncJacquardBg) {
      state.jqColors[0] = hex;
      invalidateRenderCaches(false, true);
      buildJacquardSlotsUI(renderAll);
      buildTemplateGallery(renderAll);
    }
  } else if (zone === 'sleeves') {
    state.sleevesSameAsBody = false;
    (document.getElementById('toggle-sleeves-same') as HTMLInputElement).checked = false;
    state.zones.sleeves = hex;
  } else if (zone === 'rib') {
    state.zones.rib = hex;
  } else if (zone === 'buttons') {
    state.zones.buttons = hex;
  }
  syncActiveVariantSnapshot();
  syncZoneInputs();
  renderAll();
}

function setLayoutMode(mode: LayoutMode) {
  state.layout = mode;
  const sweaterCard = document.getElementById('sweater-card')!;
  const editorCard = document.getElementById('editor-card')!;
  const swatchCard = document.getElementById('swatch-card')!;
  const grid = document.getElementById('workspace-grid')!;

  document.querySelectorAll<HTMLButtonElement>('.layout-btn').forEach((btn) => {
    const active = btn.dataset.layout === mode;
    btn.classList.toggle('bg-white', active);
    btn.classList.toggle('text-charcoal', active);
    btn.classList.toggle('shadow-sm', active);
    btn.classList.toggle('text-muted', !active);
  });

  if (mode === 'sweater') {
    sweaterCard.classList.remove('hidden');
    editorCard.classList.add('hidden');
    swatchCard.classList.add('hidden');
    grid.className = 'grid grid-cols-1 gap-3.5';
  } else if (mode === 'editor') {
    sweaterCard.classList.add('hidden');
    editorCard.classList.remove('hidden');
    swatchCard.classList.add('hidden');
    grid.className = 'grid grid-cols-1 gap-3.5';
  } else if (mode === 'swatch') {
    sweaterCard.classList.add('hidden');
    editorCard.classList.add('hidden');
    swatchCard.classList.remove('hidden');
    grid.className = 'grid grid-cols-1 gap-3.5';
  } else {
    sweaterCard.classList.remove('hidden');
    editorCard.classList.remove('hidden');
    swatchCard.classList.add('hidden');
    grid.className = 'grid grid-cols-1 lg:grid-cols-2 gap-4';
  }
  renderAll();
}

function setupMainEventListeners() {
  // Modos de vista
  document.querySelectorAll<HTMLButtonElement>('.layout-btn').forEach((btn) => {
    btn.addEventListener('click', () => setLayoutMode((btn.dataset.layout as LayoutMode) || 'sweater'));
  });

  // Pestañas Chalecos vs Accesorios
  document.querySelectorAll<HTMLButtonElement>('.garment-cat-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.garmentCategory = btn.dataset.garmentCat === 'accessories' ? 'accessories' : 'sweaters';
      state.sweaterType = state.garmentCategory === 'accessories' ? 'beanie' : 'crewneck';
      invalidateRenderCaches(true, false);
      updateSweaterMetaUI();
      buildGarmentTypesUI(renderAll);
      renderAll();
    });
  });

  // Evento global para aplicar color comercial
  window.addEventListener('atelier:applyColor', (e: Event) => {
    const hex = (e as CustomEvent<string>).detail;
    if (hex) applyColorToActiveSlot(hex);
  });

  // Exportar Modal + Botones
  const exportModal = document.getElementById('export-modal');
  document.getElementById('btn-open-export')?.addEventListener('click', () => exportModal?.classList.remove('hidden'));
  document.getElementById('btn-close-export')?.addEventListener('click', () => exportModal?.classList.add('hidden'));

  document.getElementById('btn-download-sweater')?.addEventListener('click', () => {
    exportSweaterPng(sweaterCanvas);
    exportModal?.classList.add('hidden');
    showToast('Imagen PNG HD descargada');
  });
  document.getElementById('btn-export-chart-png')?.addEventListener('click', () => {
    exportTechnicalChartPng();
    exportModal?.classList.add('hidden');
    showToast('Gráfico técnico PNG descargado');
  });
  document.getElementById('btn-export-csv')?.addEventListener('click', () => {
    exportChartCsv();
    exportModal?.classList.add('hidden');
    showToast('Tabla CSV exportada');
  });
  document.getElementById('btn-export-print-pdf')?.addEventListener('click', () => {
    const printBox = document.getElementById('print-sheet-container');
    if (printBox) {
      renderPrintableSheet(printBox, sweaterCanvas);
      exportModal?.classList.add('hidden');
      window.setTimeout(() => window.print(), 180);
    }
  });

  // Minimizar/Maximizar secciones
  document.querySelectorAll<HTMLButtonElement>('.collapse-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.collapseTarget || '');
      if (!target) return;
      const isHidden = target.classList.toggle('hidden');
      btn.textContent = isHidden ? '+' : '−';
      if (btn.dataset.collapseBadge) {
        document.getElementById(btn.dataset.collapseBadge)?.classList.toggle('hidden', !isHidden);
      }
    });
  });

  // Buscadores
  document.getElementById('search-sweater')?.addEventListener('input', (e) => {
    state.searchSweater = (e.target as HTMLInputElement).value;
    buildGarmentTypesUI(renderAll);
  });
  document.getElementById('search-placement')?.addEventListener('input', (e) => {
    state.searchPlacement = (e.target as HTMLInputElement).value;
    buildPlacementUI(renderAll);
  });
  document.getElementById('search-template')?.addEventListener('input', (e) => {
    state.searchTemplate = (e.target as HTMLInputElement).value;
    buildTemplateGallery(renderAll);
  });

  // Colores por zona
  document.getElementById('zone-body-color')?.addEventListener('input', (e) => applyColorToZone('body', (e.target as HTMLInputElement).value));
  document.getElementById('zone-sleeves-color')?.addEventListener('input', (e) => applyColorToZone('sleeves', (e.target as HTMLInputElement).value));
  document.getElementById('zone-rib-color')?.addEventListener('input', (e) => applyColorToZone('rib', (e.target as HTMLInputElement).value));
  document.getElementById('zone-buttons-color')?.addEventListener('input', (e) => applyColorToZone('buttons', (e.target as HTMLInputElement).value));

  document.getElementById('toggle-sleeves-same')?.addEventListener('change', (e) => {
    state.sleevesSameAsBody = (e.target as HTMLInputElement).checked;
    if (state.sleevesSameAsBody) state.zones.sleeves = state.zones.body;
    syncZoneInputs();
    renderAll();
  });

  document.querySelectorAll<HTMLButtonElement>('.apply-active-zone').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyColorToZone(btn.dataset.targetZone || 'body', state.activeBrushHex);
      showToast('Color aplicado a la zona');
    });
  });

  // Grosor de lana + Yarn-look + Repeats X/Y
  const applyGaugeUI = (gaugeId: GaugeId) => {
    state.gauge = gaugeId;
    if (gaugeId === 'fine' && state.yarnType !== 'cotton_12gg') {
      state.yarnType = 'cotton_12gg';
    } else if (gaugeId === 'medium' && state.yarnType !== 'merino_7gg' && state.yarnType !== 'highland_8gg') {
      state.yarnType = 'merino_7gg';
    } else if (gaugeId === 'chunky' && state.yarnType !== 'rustic_3gg' && state.yarnType !== 'alpaca_5gg' && state.yarnType !== 'mohair_6gg') {
      state.yarnType = 'rustic_3gg';
    }
    const spec = GAUGE_SPECS[gaugeId];
    state.measurements.stsPer10 = spec.stsPer10;
    state.measurements.rowsPer10 = spec.rowsPer10;
    document.getElementById('gauge-label')!.textContent = spec.label;
    invalidateRenderCaches(true, true);
    syncMeasuresInputs();
    buildYarnTypesUI(renderAll);
    document.querySelectorAll<HTMLButtonElement>('.gauge-btn').forEach((b) => {
      const active = b.dataset.gauge === gaugeId;
      b.classList.toggle('bg-terracotta', active);
      b.classList.toggle('text-white', active);
      b.classList.toggle('border-terracotta', active);
      b.classList.toggle('bg-white', !active);
      b.classList.toggle('text-charcoal', !active);
      b.classList.toggle('border-sand', !active);
    });
    renderAll();
  };

  document.querySelectorAll<HTMLButtonElement>('.gauge-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyGaugeUI((btn.dataset.gauge as GaugeId) || 'medium'));
  });

  // Controles de Vista 3D / 2D, Tema Estudio, Micro 3D, Piezas y Física de Lanas
  document.getElementById('btn-toggle-studio-theme')?.addEventListener('click', () => {
    state.studioDarkMode = !state.studioDarkMode;
    syncStudioThemeUI();
    showToast(state.studioDarkMode ? 'Estudio Oscuro Pro activado' : 'Estudio Claro Atelier activado');
  });

  document.getElementById('btn-view-3d')?.addEventListener('click', () => {
    if (!hasWebGlStudio) {
      showToast('WebGL no disponible en este navegador, usando vista 2D');
      return;
    }
    state.sweaterViewMode = '3d';
    syncViewModeUI();
    renderAll();
  });

  document.getElementById('btn-view-2d')?.addEventListener('click', () => {
    state.sweaterViewMode = '2d';
    syncViewModeUI();
    renderAll();
  });

  document.getElementById('btn-3d-rotate')?.addEventListener('click', () => {
    state.autoRotate3D = !state.autoRotate3D;
    syncViewModeUI();
  });

  document.getElementById('btn-3d-reset')?.addEventListener('click', () => {
    reset3dCamera();
  });

  const toggleMacroView = (force?: boolean) => {
    state.showMacroStitch = force ?? !state.showMacroStitch;
    syncViewModeUI();
    if (state.showMacroStitch && macroStitchCanvas) {
      renderMacroStitch3d(macroStitchCanvas);
    }
  };
  document.getElementById('btn-toggle-macro')?.addEventListener('click', () => toggleMacroView());
  document.getElementById('btn-close-macro-card')?.addEventListener('click', () => toggleMacroView(false));

  const togglePiecesStrip = (force?: boolean) => {
    showPatternPiecesStrip = force ?? !showPatternPiecesStrip;
    syncViewModeUI();
    if (showPatternPiecesStrip && patternPiecesCanvas) {
      renderPatternPiecesCanvas(patternPiecesCanvas);
    }
  };
  document.getElementById('btn-toggle-pieces')?.addEventListener('click', () => togglePiecesStrip());
  document.getElementById('btn-close-pieces-card')?.addEventListener('click', () => togglePiecesStrip(false));
  document.getElementById('btn-show-pieces-from-size')?.addEventListener('click', () => {
    togglePiecesStrip(true);
    document.getElementById('pattern-pieces-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  document.getElementById('slider-yarn-fuzz')?.addEventListener('input', (e) => {
    state.yarnFuzz = parseInt((e.target as HTMLInputElement).value, 10) || 0;
    syncYarnPhysicsInputs();
    renderAll();
  });

  document.getElementById('slider-yarn-twist')?.addEventListener('input', (e) => {
    state.yarnTwist = parseInt((e.target as HTMLInputElement).value, 10) || 50;
    syncYarnPhysicsInputs();
    invalidateRenderCaches(false, true);
    renderAll();
  });

  document.getElementById('slider-yarn-tension')?.addEventListener('input', (e) => {
    state.yarnTension = parseFloat((e.target as HTMLInputElement).value) || 1.2;
    syncYarnPhysicsInputs();
    renderAll();
  });

  document.querySelectorAll<HTMLInputElement>('input[name="jacquard-backing"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      state.jacquardBacking = (radio.value as JacquardBackingMode) || 'fair_isle';
      renderAll();
    });
  });

  document.getElementById('slider-yarn-look')?.addEventListener('input', (e) => {
    state.yarnLook = parseInt((e.target as HTMLInputElement).value, 10) || 0;
    document.getElementById('yarn-look-label')!.textContent = `${state.yarnLook}%`;
    invalidateRenderCaches(false, true);
    renderAll();
  });

  document.getElementById('repeats-x-slider')?.addEventListener('input', (e) => {
    state.repeatsX = parseInt((e.target as HTMLInputElement).value, 10) || 2;
    document.getElementById('repeats-x-label')!.textContent = `${state.repeatsX}×`;
    renderSwatchRepeatCanvas(swatchRepeatCanvas);
  });
  document.getElementById('repeats-y-slider')?.addEventListener('input', (e) => {
    state.repeatsY = parseInt((e.target as HTMLInputElement).value, 10) || 2;
    document.getElementById('repeats-y-label')!.textContent = `${state.repeatsY}×`;
    renderSwatchRepeatCanvas(swatchRepeatCanvas);
  });

  // Validación de medidas en change/blur (Corrección Bug 6: permite escribir "48" sin saltar a 30)
  const commitMeasureField = (id: string, key: 'widthCm' | 'lengthCm' | 'stsPer10' | 'rowsPer10', min: number, max: number, def: number, isSize: boolean) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (!el) return;
    el.addEventListener('input', () => {
      const parsed = parseFloat(el.value);
      if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
        state.measurements[key] = parsed;
        if (isSize) {
          state.sizePreset = 'custom';
          buildSizePresetsUI(renderAll);
        }
        invalidateRenderCaches(true, true);
        renderAll();
      }
    });
    const clampOnCommit = () => {
      const parsed = parseFloat(el.value);
      const clamped = Math.max(min, Math.min(max, Number.isFinite(parsed) ? parsed : def));
      state.measurements[key] = clamped;
      el.value = String(clamped);
      if (isSize) {
        state.sizePreset = SIZE_PRESETS.find((s) => s.widthCm === state.measurements.widthCm && s.lengthCm === state.measurements.lengthCm)?.id || 'custom';
        buildSizePresetsUI(renderAll);
      } else {
        document.getElementById('gauge-label')!.textContent = `${state.measurements.stsPer10} pts`;
      }
      invalidateRenderCaches(true, true);
      syncMeasuresInputs();
      renderAll();
    };
    el.addEventListener('change', clampOnCommit);
    el.addEventListener('blur', clampOnCommit);
  };

  commitMeasureField('measure-width-cm', 'widthCm', 30, 85, 52, true);
  commitMeasureField('measure-length-cm', 'lengthCm', 32, 95, 65, true);
  commitMeasureField('measure-sts10', 'stsPer10', 8, 40, 22, false);
  commitMeasureField('measure-rows10', 'rowsPer10', 10, 50, 28, false);

  document.getElementById('toggle-measure-guides')?.addEventListener('change', (e) => {
    state.showMeasureGuides = (e.target as HTMLInputElement).checked;
    renderGarmentPreview();
  });

  document.getElementById('btn-snap-width-multiple')?.addEventListener('click', (e) => {
    const targetW = parseFloat((e.currentTarget as HTMLElement).dataset.targetWidthCm || '0');
    if (!targetW) return;
    state.measurements.widthCm = targetW;
    state.sizePreset = 'custom';
    invalidateRenderCaches(true, false);
    syncMeasuresInputs();
    buildSizePresetsUI(renderAll);
    renderAll();
    showToast(`Ancho ajustado a ${targetW} cm (múltiplo exacto del motivo)`);
  });

  // Motivo libre
  const motifPresets: Record<string, { x: number; y: number }> = {
    center: { x: 0.5, y: 0.42 },
    left_chest: { x: 0.34, y: 0.28 },
    right_chest: { x: 0.66, y: 0.28 },
    top: { x: 0.5, y: 0.22 },
    bottom: { x: 0.5, y: 0.78 },
    bottom_left: { x: 0.32, y: 0.78 },
  };
  document.querySelectorAll<HTMLButtonElement>('.motif-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pr = motifPresets[btn.dataset.motifPreset || ''];
      if (!pr) return;
      state.motifPos.x = pr.x;
      state.motifPos.y = pr.y;
      renderGarmentPreview();
      updateFreeMotifControlsUI();
      updateMeasuresAndFitUI();
    });
  });

  document.getElementById('motif-x-slider')?.addEventListener('input', (e) => {
    state.motifPos.x = (parseFloat((e.target as HTMLInputElement).value) || 0) / 100;
    renderGarmentPreview();
    updateFreeMotifControlsUI();
    updateMeasuresAndFitUI();
  });
  document.getElementById('motif-y-slider')?.addEventListener('input', (e) => {
    state.motifPos.y = (parseFloat((e.target as HTMLInputElement).value) || 0) / 100;
    renderGarmentPreview();
    updateFreeMotifControlsUI();
    updateMeasuresAndFitUI();
  });
  document.getElementById('motif-width-cm-slider')?.addEventListener('input', (e) => {
    state.motifPos.matchGauge = false;
    state.motifPos.widthCm = parseFloat((e.target as HTMLInputElement).value) || 14.5;
    renderGarmentPreview();
    updateFreeMotifControlsUI();
    updateMeasuresAndFitUI();
  });
  document.getElementById('toggle-motif-match-gauge')?.addEventListener('change', (e) => {
    state.motifPos.matchGauge = (e.target as HTMLInputElement).checked;
    renderGarmentPreview();
    updateFreeMotifControlsUI();
    updateMeasuresAndFitUI();
  });
  document.getElementById('toggle-motif-sleeves')?.addEventListener('change', (e) => {
    state.motifPos.allowOnSleeves = (e.target as HTMLInputElement).checked;
    renderGarmentPreview();
    updateMeasuresAndFitUI();
  });
  document.getElementById('toggle-motif-transparent')?.addEventListener('change', (e) => {
    state.motifPos.transparentBg = (e.target as HTMLInputElement).checked;
    renderAll();
  });

  document.getElementById('btn-resample-to-measure')?.addEventListener('click', () => {
    if (!state.uploadedImage) return;
    const needed = Math.max(12, Math.min(96, Math.round(state.motifPos.widthCm * (state.measurements.stsPer10 / 10))));
    state.imgTargetCols = needed;
    state.motifPos.matchGauge = true;

    const sel = document.getElementById('img-cols-select') as HTMLSelectElement;
    let existingOpt = Array.from(sel.options).find((o) => Number(o.value) === needed);
    if (!existingOpt) {
      document.getElementById('img-cols-custom-opt')?.remove();
      existingOpt = document.createElement('option');
      existingOpt.id = 'img-cols-custom-opt';
      existingOpt.value = String(needed);
      existingOpt.textContent = `${needed} pts (Según medida)`;
      sel.appendChild(existingOpt);
    }
    sel.value = String(needed);
    runImageProcessingPipeline(renderAll);
    showToast(`Imagen adaptada a ${state.patternCols} × ${state.patternRows} pts`);
  });

  document.getElementById('toggle-texture')?.addEventListener('change', (e) => {
    state.realisticTexture = (e.target as HTMLInputElement).checked;
    invalidateRenderCaches(false, true);
    renderAll();
  });
  document.getElementById('toggle-cuff-band')?.addEventListener('change', (e) => {
    state.cuffBandMatch = (e.target as HTMLInputElement).checked;
    renderGarmentPreview();
    updateYarnProportionsUI();
  });

  // =========================================================================
  // INTERACCIÓN DIRECTA EN #sweater-canvas Y #swatch-repeat-canvas (PointerEvent + Dibujar en vista previa)
  // =========================================================================
  const zoneNames: Record<string, string> = {
    body: 'Cuerpo Base',
    sleeves: 'Mangas',
    rib: 'Cuello / Puños / Pretina',
    buttons: 'Botones / Cierre / Cordones',
  };
  let suppressClickAfterDrag = false;
  let isDrawingOnSweaterMotif = false;
  let lastPreviewCell: { r: number; c: number } | null = null;

  const paintDirectOnMotif = (x: number, y: number): boolean => {
    const r = state.lastMotifRect;
    if (!r || state.placement !== 'big_center') return false;
    if (x < r.left || x > r.left + r.width || y < r.top || y > r.top + r.height) return false;
    const c = Math.max(0, Math.min(state.patternCols - 1, Math.floor(((x - r.left) / r.width) * state.patternCols)));
    const row = Math.max(0, Math.min(state.patternRows - 1, Math.floor(((y - r.top) / r.height) * state.patternRows)));
    if (lastPreviewCell) {
      paintLineBresenham(lastPreviewCell.r, lastPreviewCell.c, row, c, state.activeJqSlot, 1, state.activeSymbolId);
    } else {
      paintCellWithBrush(row, c, state.activeJqSlot, 1, state.activeSymbolId);
    }
    lastPreviewCell = { r: row, c };
    invalidateRenderCaches(false, true);
    renderAll();
    return true;
  };

  const moveMotifToCoords = (x: number, y: number) => {
    const r = state.lastMotifRect;
    if (!r) return;
    const targetCx = x - state.dragMotifOffset.dx;
    const targetCy = y - state.dragMotifOffset.dy;
    state.motifPos.x = Math.max(0, Math.min(1, (targetCx - r.minCenterX) / Math.max(1, r.maxCenterX - r.minCenterX)));
    state.motifPos.y = Math.max(0, Math.min(1, (targetCy - r.bodyTopY) / Math.max(1, r.bodyBotY - r.bodyTopY)));
    renderSweaterCanvas(sweaterCanvas);
    updateFreeMotifControlsUI();
    updateMeasuresAndFitUI();
  };

  sweaterCanvas.addEventListener('pointerdown', (evt: PointerEvent) => {
    const { x, y } = getCanvasCoords(sweaterCanvas, evt);
    if (state.drawOnPreview && state.placement === 'big_center' && hitTestMotif(x, y)) {
      evt.preventDefault();
      sweaterCanvas.setPointerCapture(evt.pointerId);
      isDrawingOnSweaterMotif = true;
      suppressClickAfterDrag = true;
      lastPreviewCell = null;
      paintDirectOnMotif(x, y);
      return;
    }
    if (hitTestMotif(x, y)) {
      evt.preventDefault();
      sweaterCanvas.setPointerCapture(evt.pointerId);
      state.isDraggingMotif = true;
      state.hoveredMotif = true;
      suppressClickAfterDrag = true;
      state.dragMotifOffset = {
        dx: x - state.lastMotifRect!.centerX,
        dy: y - state.lastMotifRect!.centerY,
      };
      sweaterCanvas.style.cursor = 'grabbing';
      document.getElementById('hover-zone-badge')!.textContent = 'Soltar para fijar la ubicación del motivo';
      renderSweaterCanvas(sweaterCanvas);
    }
  });

  sweaterCanvas.addEventListener('pointermove', (evt: PointerEvent) => {
    const { x, y } = getCanvasCoords(sweaterCanvas, evt);
    if (isDrawingOnSweaterMotif) {
      paintDirectOnMotif(x, y);
      return;
    }
    if (state.isDraggingMotif) {
      moveMotifToCoords(x, y);
      return;
    }

    const overMotif = hitTestMotif(x, y);
    if (overMotif) {
      sweaterCanvas.style.cursor = state.drawOnPreview ? 'crosshair' : 'grab';
      if (!state.hoveredMotif || state.hoveredZone !== null) {
        state.hoveredMotif = true;
        state.hoveredZone = null;
        document.getElementById('hover-zone-badge')!.textContent = state.drawOnPreview
          ? 'Pinta directamente sobre el motivo'
          : 'Arrastra para mover el motivo libremente';
        renderSweaterCanvas(sweaterCanvas);
      }
      return;
    }

    sweaterCanvas.style.cursor = 'pointer';
    const ctx = sweaterCanvas.getContext('2d')!;
    const zone = hitTestSweater(ctx, x, y);
    if (state.hoveredMotif || zone !== state.hoveredZone) {
      state.hoveredMotif = false;
      state.hoveredZone = zone;
      const geom = state.lastGeom as GarmentGeometry | null;
      const hint = zone
        ? `Clic para pintar: ${zoneNames[zone] || zone}`
        : geom?.isAccessory
          ? 'Pasa el mouse por el accesorio y haz clic para pintar'
          : 'Pasa el mouse por el chaleco y haz clic para pintar';
      document.getElementById('hover-zone-badge')!.textContent = hint;
      renderSweaterCanvas(sweaterCanvas);
    }
  });

  const endSweaterPointer = () => {
    if (isDrawingOnSweaterMotif) {
      isDrawingOnSweaterMotif = false;
      lastPreviewCell = null;
      pushEditorHistory();
    }
    if (state.isDraggingMotif) {
      state.isDraggingMotif = false;
      sweaterCanvas.style.cursor = state.hoveredMotif ? 'grab' : 'pointer';
      renderSweaterCanvas(sweaterCanvas);
    }
  };
  sweaterCanvas.addEventListener('pointerup', endSweaterPointer);
  sweaterCanvas.addEventListener('pointercancel', endSweaterPointer);

  sweaterCanvas.addEventListener('pointerleave', () => {
    if (state.isDraggingMotif || isDrawingOnSweaterMotif) return;
    if (state.hoveredZone !== null || state.hoveredMotif) {
      state.hoveredZone = null;
      state.hoveredMotif = false;
      document.getElementById('hover-zone-badge')!.textContent = 'Pasa el mouse por la prenda y haz clic para pintar';
      renderSweaterCanvas(sweaterCanvas);
    }
  });

  sweaterCanvas.addEventListener('click', (evt) => {
    if (suppressClickAfterDrag) {
      suppressClickAfterDrag = false;
      return;
    }
    const { x, y } = getCanvasCoords(sweaterCanvas, evt);
    if (hitTestMotif(x, y)) return;
    const zone = hitTestSweater(sweaterCanvas.getContext('2d')!, x, y);
    if (zone) {
      applyColorToZone(zone, state.activeBrushHex);
      showToast(`Pintado: ${zoneNames[zone]}`);
    }
  });

  // Dibujo directo sobre Vista Previa de Tela Repeats (#swatch-repeat-canvas)
  let isDrawingOnSwatch = false;
  let lastSwatchCell: { r: number; c: number } | null = null;
  const paintOnSwatchAt = (evt: PointerEvent) => {
    const m = (swatchRepeatCanvas as any)._swatchMetrics as
      | { cellW: number; cellH: number; cols: number; rows: number }
      | undefined;
    if (!m) return;
    const { x, y } = getCanvasCoords(swatchRepeatCanvas, evt);
    const c = Math.floor(x / m.cellW) % m.cols;
    const r = Math.floor(y / m.cellH) % m.rows;
    if (r < 0 || r >= m.rows || c < 0 || c >= m.cols) return;
    if (lastSwatchCell) {
      paintLineBresenham(lastSwatchCell.r, lastSwatchCell.c, r, c, state.activeJqSlot, 1, state.activeSymbolId);
    } else {
      paintCellWithBrush(r, c, state.activeJqSlot, 1, state.activeSymbolId);
    }
    lastSwatchCell = { r, c };
    invalidateRenderCaches(false, true);
    renderAll();
  };
  swatchRepeatCanvas.addEventListener('pointerdown', (evt: PointerEvent) => {
    evt.preventDefault();
    swatchRepeatCanvas.setPointerCapture(evt.pointerId);
    isDrawingOnSwatch = true;
    lastSwatchCell = null;
    paintOnSwatchAt(evt);
  });
  swatchRepeatCanvas.addEventListener('pointermove', (evt: PointerEvent) => {
    if (isDrawingOnSwatch) paintOnSwatchAt(evt);
  });
  const endSwatchStroke = () => {
    if (!isDrawingOnSwatch) return;
    isDrawingOnSwatch = false;
    lastSwatchCell = null;
    pushEditorHistory();
  };
  swatchRepeatCanvas.addEventListener('pointerup', endSwatchStroke);
  swatchRepeatCanvas.addEventListener('pointercancel', endSwatchStroke);

  // Ovillos Jacquard
  document.getElementById('custom-yarn-picker')?.addEventListener('input', (e) => {
    applyColorToActiveSlot((e.target as HTMLInputElement).value);
  });
  document.getElementById('toggle-sync-bg')?.addEventListener('change', (e) => {
    state.syncJacquardBg = (e.target as HTMLInputElement).checked;
    if (state.syncJacquardBg) {
      state.jqColors[0] = state.zones.body;
      invalidateRenderCaches(false, true);
      buildJacquardSlotsUI(renderAll);
      buildTemplateGallery(renderAll);
      renderAll();
    }
  });

  // Rotar e invertir protegiendo ranura 0 si hasCutoutBg === true (Corrección Bug 5)
  document.getElementById('btn-rotate-jacquard')?.addEventListener('click', () => {
    if (state.jqColors.length < 2) return;
    const bg = state.jqColors[0];
    const rest = state.jqColors.slice(1);
    if (rest.length < 2) return;
    state.jqColors = [bg, ...rest.slice(1), rest[0]];
    state.activeBrushHex = state.jqColors[state.activeJqSlot] || state.zones.body;
    invalidateRenderCaches(false, true);
    updateActiveBrushUI();
    buildJacquardSlotsUI(renderAll);
    buildTemplateGallery(renderAll);
    renderAll();
    showToast('Colores del motivo rotados');
  });

  document.getElementById('btn-invert-jacquard')?.addEventListener('click', () => {
    if (state.hasCutoutBg) {
      if (state.jqColors.length < 3) {
        showToast('Imagen recortada: el fondo transparente permanece protegido');
        return;
      }
      const tmp = state.jqColors[1];
      state.jqColors[1] = state.jqColors[2];
      state.jqColors[2] = tmp;
      showToast('Colores principales del objeto invertidos (fondo protegido)');
    } else {
      if (state.jqColors.length < 2) return;
      const tmp = state.jqColors[0];
      state.jqColors[0] = state.jqColors[1];
      state.jqColors[1] = tmp;
      if (state.syncJacquardBg) {
        state.zones.body = state.jqColors[0];
        if (state.sleevesSameAsBody) state.zones.sleeves = state.zones.body;
        syncZoneInputs();
      }
      showToast('Fondo y color principal invertidos');
    }
    state.activeBrushHex = state.jqColors[state.activeJqSlot] || state.zones.body;
    invalidateRenderCaches(false, true);
    updateActiveBrushUI();
    buildJacquardSlotsUI(renderAll);
    buildTemplateGallery(renderAll);
    renderAll();
  });

  // Filtros de plantillas + Toggle paleta aislada
  document.querySelectorAll<HTMLButtonElement>('.cat-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeCategory = btn.dataset.cat || 'all';
      document.querySelectorAll<HTMLButtonElement>('.cat-btn').forEach((b) => {
        const active = b.dataset.cat === state.activeCategory;
        b.classList.toggle('bg-terracotta', active);
        b.classList.toggle('text-white', active);
        b.classList.toggle('border-terracotta', active);
        b.classList.toggle('bg-white', !active);
        b.classList.toggle('text-muted', !active);
        b.classList.toggle('border-sand', !active);
      });
      buildTemplateGallery(renderAll);
    });
  });

  document.getElementById('toggle-gallery-active-pal')?.addEventListener('change', (e) => {
    state.useActivePaletteInGallery = (e.target as HTMLInputElement).checked;
    buildTemplateGallery(renderAll);
  });
}

async function initApp() {
  state.rulerPxPerCm = loadRulerCalibration();
  setupMainEventListeners();
  setupWindowManagerUI();
  setupTutorialUI();
  setupEditorAndBgUI(editorCanvas, renderAll);
  setupKnittingModeUI(renderAll);
  setupSwatchesAndRulerUI(renderAll);
  setupProjectsAndVariantsUI(renderAll);
  setupNvidiaStudioUI(
    renderAll,
    () => runImageProcessingPipeline(renderAll),
    () => {
      syncZoneInputs();
      updateSweaterMetaUI();
      buildPlacementUI(renderAll);
      updateActiveBrushUI();
      buildJacquardSlotsUI(renderAll);
      buildTemplateGallery(renderAll);
    }
  );

  // Carga inicial limpia sin llamadas redundantes a renderAll (Corrección Bug 8)
  const restored = await restoreLastProjectIfAny();
  if (!restored) {
    const tpl = 'selburose';
    loadTemplateById(tpl, () => {});
  }

  buildSizePresetsUI(renderAll);
  syncMeasuresInputs();
  updateSweaterMetaUI();
  buildGarmentTypesUI(renderAll);
  buildPlacementUI(renderAll);
  buildYarnTypesUI(renderAll);
  buildColorwaysUI(renderAll);
  buildJacquardSlotsUI(renderAll);
  buildSwatchUI(applyColorToActiveSlot);
  buildPresetPalettesUI(renderAll);
  buildTemplateGallery(renderAll);
  syncZoneInputs();
  syncYarnPhysicsInputs();
  updateActiveBrushUI();
  updateFreeMotifControlsUI();

  const stage3dEl = document.getElementById('sweater-3d-stage');
  if (stage3dEl) {
    hasWebGlStudio = init3dGarmentViewport(stage3dEl);
  }
  if (!hasWebGlStudio) {
    state.sweaterViewMode = '2d';
  }
  syncStudioThemeUI();
  syncViewModeUI();
  setLayoutMode('sweater');
}

window.addEventListener('DOMContentLoaded', () => {
  void initApp();
});
