import { ALL_GARMENT_TYPES, PLACEMENTS, YARN_TYPE_PROFILES } from '../data/sweaters';
import { buildAnalysisCanvas, buildImageAnalysis } from '../engine/bgRemoval';
import { render3dHiResStudioSnapshotDataUrl, render3dSnapshotDataUrl } from '../engine/garment3dEngine';
import { computeYarnProportionsAndWeights, suggestKnittingTechnique } from '../engine/knittingEngine';
import { invalidateRenderCaches, pushEditorHistory, state } from '../state/store';
import { syncPhotoControlsUI } from './editorUI';
import { showToast } from './toast';

function normalizeSvgForRaster(rawSvg: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawSvg, 'text/html');
    const svgEl = doc.querySelector('svg');
    if (svgEl) {
      svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      if (!svgEl.getAttribute('viewBox')) svgEl.setAttribute('viewBox', '0 0 256 256');
      if (!svgEl.getAttribute('width')) svgEl.setAttribute('width', '256');
      if (!svgEl.getAttribute('height')) svgEl.setAttribute('height', '256');
      return new XMLSerializer().serializeToString(svgEl);
    }
  } catch {
    // Fallback al SVG original sanitizado
  }
  return rawSvg;
}

export function getApiBaseUrl(): string {
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  if (host === 'appassets.androidplatform.net' || window.location.protocol === 'file:') {
    return 'https://atelier-jacquard.pages.dev';
  }
  return '';
}

export function setupNvidiaStudioUI(
  onUpdate: () => void,
  onRunImagePipeline: () => void,
  onApplyPresetSync: () => void
) {
  const promptInput = document.getElementById('nvidia-motif-prompt') as HTMLInputElement | null;
  const styleSelect = document.getElementById('nvidia-art-style') as HTMLSelectElement | null;
  const sizeSelect = document.getElementById('nvidia-motif-size') as HTMLSelectElement | null;
  const colorsSelect = document.getElementById('nvidia-motif-colors') as HTMLSelectElement | null;
  const outputBox = document.getElementById('nvidia-ai-output');

  const btnCreateArt = document.getElementById('btn-nvidia-create-art') as HTMLButtonElement | null;
  const btnAnalyze = document.getElementById('btn-nvidia-analyze') as HTMLButtonElement | null;
  const btnGenerateGrid = document.getElementById('btn-nvidia-generate') as HTMLButtonElement | null;
  const btnAdvisor = document.getElementById('btn-nvidia-advisor') as HTMLButtonElement | null;

  // SKILL 1: Crear Ilustración IA -> Convertir directo a Jacquard
  btnCreateArt?.addEventListener('click', async () => {
    const prompt = promptInput?.value.trim() || '';
    if (!prompt) {
      showToast('Escribe qué dibujo quieres crear (ej: zorrito con bufanda)');
      return;
    }
    btnCreateArt.disabled = true;
    const orig = btnCreateArt.innerHTML;
    btnCreateArt.textContent = 'Creando dibujo IA...';
    if (outputBox) {
      outputBox.classList.remove('hidden');
      outputBox.innerHTML = '<p class="text-xs text-muted animate-pulse">Generando ilustración vectorial con NVIDIA NIM y pasando a puntos...</p>';
    }

    try {
      const res = await fetch(`${getApiBaseUrl()}/api/nvidia/create-artwork`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          style: styleSelect?.value || 'flat_knit',
          palette: state.jqColors.slice(1, 5),
        }),
      });
      const json = (await res.json()) as any;
      if (!res.ok || !json.ok || !json.artwork?.svg) throw new Error(json.error || 'Error creando imagen');

      const art = json.artwork;
      const safeSvg = normalizeSvgForRaster(art.svg);
      const svgBlob = new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' });
      const svgUrl = URL.createObjectURL(svgBlob);

      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          state.uploadedImage = img;
          const previewCanvas = buildAnalysisCanvas(img, 400);
          state.uploadedPreviewCanvas = previewCanvas;
          state.uploadedAnalysis = buildImageAnalysis(previewCanvas);
          state.imgBgManualMask = new Int8Array(state.uploadedAnalysis.total);
          state.bgMaskHistory = [new Int8Array(state.uploadedAnalysis.total)];
          state.bgMaskRedo = [];
          state.lastBgPreviewData = null;
          state.imgBgCustomColor = null;
          state.imgBgRemoveMode = 'off';
          const sizeVal = sizeSelect?.value;
          const targetCols = sizeVal && sizeVal !== 'auto' ? Number(sizeVal) : Number(art.recommendedCols || 40);
          state.imgTargetCols = Math.max(24, Math.min(96, targetCols));
          state.imgColorCount = Math.max(2, Math.min(16, Number(colorsSelect?.value || art.recommendedColors || 6)));
          state.imgColorMode = 'extract';
          state.imgDitherMode = 'sharp';
          state.imgBilateralSmooth = false;
          state.imgDespeckle = true;
          state.placement = 'big_center';

          const statusEl = document.getElementById('img-upload-status');
          if (statusEl) statusEl.textContent = `IA: ${art.title}`;
          document.getElementById('img-convert-controls')?.classList.remove('hidden');
          document.getElementById('btn-apply-big-center')?.classList.remove('hidden');

          syncPhotoControlsUI();
          onApplyPresetSync();
          onRunImagePipeline();
          URL.revokeObjectURL(svgUrl);
          resolve();
        };
        img.onerror = () => {
          URL.revokeObjectURL(svgUrl);
          reject(new Error('No se pudo rasterizar la ilustración SVG'));
        };
        img.src = svgUrl;
      });

      if (outputBox) {
        outputBox.innerHTML = `
          <div class="text-xs space-y-1">
            <div class="flex items-center justify-between">
              <strong class="text-terracotta">🎨 ${art.title}</strong>
              <span class="text-[10px] font-mono bg-linen px-1.5 py-0.5 rounded">${state.patternCols}×${state.patternRows} pts</span>
            </div>
            <p class="text-[11px] text-muted">${art.notes || 'Convertido a puntos sobre tu prenda. Ajusta puntos u ovillos arriba.'}</p>
          </div>
        `;
      }
      showToast(`Ilustración "${art.title}" convertida a Jacquard`);
    } catch (err: any) {
      if (outputBox) outputBox.innerHTML = `<p class="text-xs text-red-700">${err?.message || 'Error creando ilustración'}</p>`;
    } finally {
      btnCreateArt.disabled = false;
      btnCreateArt.innerHTML = orig;
    }
  });

  // SKILL 2: Visión IA — Optimizar Foto Real -> Píxel + Botón 1-clic
  btnAnalyze?.addEventListener('click', async () => {
    if (!outputBox) return;
    btnAnalyze.disabled = true;
    const orig = btnAnalyze.innerHTML;
    btnAnalyze.textContent = 'Analizando...';
    outputBox.classList.remove('hidden');
    outputBox.innerHTML = '<p class="text-xs text-muted animate-pulse">Inspeccionando imagen con NVIDIA Vision...</p>';

    try {
      let imageDataUrl = '';
      if (state.uploadedPreviewCanvas) {
        imageDataUrl = state.uploadedPreviewCanvas.toDataURL('image/jpeg', 0.85);
      }
      const garmentName = ALL_GARMENT_TYPES.find((g) => g.id === state.sweaterType)?.name || state.sweaterType;
      const res = await fetch(`${getApiBaseUrl()}/api/nvidia/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          garmentName,
          widthCm: state.measurements.widthCm,
          lengthCm: state.measurements.lengthCm,
          stsPer10: state.measurements.stsPer10,
          rowsPer10: state.measurements.rowsPer10,
          currentColors: state.jqColors.slice(0, 8),
        }),
      });
      const json = (await res.json()) as any;
      if (!res.ok || !json.ok) throw new Error(json.error || 'Error en análisis Vision');

      const a = json.analysis;
      const paletteHtml = Array.isArray(a.suggestedPalette)
        ? a.suggestedPalette
            .map(
              (hex: string) =>
                `<span class="w-4 h-4 rounded-full border border-black/20 inline-block" style="background:${hex}" title="${hex}"></span>`
            )
            .join('')
        : '';

      outputBox.innerHTML = `
        <div class="space-y-1.5 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-indigoYarn">${a.recommendedTechnique || 'Fair Isle / Jacquard'}</span>
            <span class="text-[9.5px] font-mono bg-linen px-1.5 py-0.5 rounded border border-sand">${json.model}</span>
          </div>
          <p class="text-charcoal leading-snug text-[11px]">${a.summary || ''}</p>
          <div class="grid grid-cols-2 gap-1 text-[10.5px] text-muted bg-linen/70 p-1.5 rounded-lg border border-sand">
            <div><strong>Ancho:</strong> ${a.recommendedCols || 32} pts</div>
            <div><strong>Ovillos:</strong> ${a.recommendedColorsCount || 6} tonos</div>
            <div><strong>Fondo:</strong> ${a.recommendedBgMode || 'smart_subject'}</div>
            <div><strong>Hebras:</strong> ${a.floatStrategy || 'Cada 4-5p'}</div>
          </div>
          <div class="flex items-center justify-between gap-2 pt-1 flex-wrap">
            <div class="flex items-center gap-1">${paletteHtml}</div>
            <div class="flex gap-1.5 ml-auto">
              ${state.uploadedImage ? '<button type="button" id="btn-apply-vision-opt" class="px-2 py-1 rounded-lg bg-indigoYarn text-white text-[10px] font-bold">Aplicar a mi foto</button>' : ''}
              ${paletteHtml ? '<button type="button" id="btn-apply-ai-palette" class="px-2 py-1 rounded-lg bg-terracotta text-white text-[10px] font-bold">Usar paleta</button>' : ''}
            </div>
          </div>
        </div>
      `;

      document.getElementById('btn-apply-vision-opt')?.addEventListener('click', () => {
        if (a.recommendedCols) state.imgTargetCols = Math.max(16, Math.min(96, Number(a.recommendedCols)));
        if (a.recommendedColorsCount) state.imgColorCount = Math.max(2, Math.min(64, Number(a.recommendedColorsCount)));
        if (['off', 'smart_subject', 'auto_edges', 'color_key'].includes(a.recommendedBgMode)) {
          state.imgBgRemoveMode = a.recommendedBgMode;
        }
        if (a.recommendedBgTolerance) state.imgBgTolerance = Math.max(8, Math.min(65, Number(a.recommendedBgTolerance)));
        if (['sharp', 'dither_soft', 'dither_full'].includes(a.recommendedDither)) state.imgDitherMode = a.recommendedDither;
        if (['off', 'medium', 'high'].includes(a.recommendedSharpness)) state.imgDetailBoost = a.recommendedSharpness;
        if (typeof a.recommendedDespeckle === 'boolean') state.imgDespeckle = a.recommendedDespeckle;
        if (typeof a.recommendedMaxColorsPerRow === 'number') state.imgMaxColorsPerRow = a.recommendedMaxColorsPerRow;
        if (a.recommendedPlacement) state.placement = a.recommendedPlacement;

        syncPhotoControlsUI();
        onApplyPresetSync();
        onRunImagePipeline();
        showToast('Ajustes óptimos de NVIDIA Vision aplicados');
      });

      document.getElementById('btn-apply-ai-palette')?.addEventListener('click', () => {
        if (Array.isArray(a.suggestedPalette) && a.suggestedPalette.length >= 2) {
          state.jqColors = a.suggestedPalette.map((h: string) => (/^#[0-9A-Fa-f]{6}$/.test(h) ? h : '#2B3F5C'));
          while (state.jqColors.length < 5) state.jqColors.push('#6E8CA6');
          if (state.syncJacquardBg) state.zones.body = state.jqColors[0];
          state.activeJqSlot = 1;
          state.activeBrushHex = state.jqColors[1];
          invalidateRenderCaches(false, true);
          onApplyPresetSync();
          onUpdate();
          showToast('Paleta IA aplicada');
        }
      });
    } catch (err: any) {
      outputBox.innerHTML = `<p class="text-xs text-red-700">${err?.message || 'Error conectando con NVIDIA Vision'}</p>`;
    } finally {
      btnAnalyze.disabled = false;
      btnAnalyze.innerHTML = orig;
    }
  });

  // SKILL 3: Generador Directo de Gráfico Simétrico
  btnGenerateGrid?.addEventListener('click', async () => {
    const prompt = promptInput?.value.trim() || '';
    if (!prompt) {
      showToast('Escribe una idea de motivo (ej: estrella mapuche o corazón)');
      return;
    }
    const sizeVal = sizeSelect?.value;
    const size = sizeVal && sizeVal !== 'auto' ? Math.min(32, parseInt(sizeVal, 10) || 16) : 16;
    const maxColors = Math.min(5, parseInt(colorsSelect?.value || '4', 10) || 4);

    btnGenerateGrid.disabled = true;
    const orig = btnGenerateGrid.innerHTML;
    btnGenerateGrid.textContent = 'Tejiendo gráfico...';
    if (outputBox) {
      outputBox.classList.remove('hidden');
      outputBox.innerHTML = '<p class="text-xs text-muted animate-pulse">Creando matriz simétrica punto por punto...</p>';
    }

    try {
      const res = await fetch(`${getApiBaseUrl()}/api/nvidia/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, cols: size, rows: size, maxColors }),
      });
      const json = (await res.json()) as any;
      if (!res.ok || !json.ok || !json.pattern) throw new Error(json.error || 'Error generando gráfico');

      const pat = json.pattern;
      state.patternCols = pat.cols;
      state.patternRows = pat.rows;
      state.patternGrid = pat.grid;
      state.symbolGrid = Array.from({ length: pat.rows }, () => Array<string | null>(pat.cols).fill(null));
      state.jqColors = pat.palette.slice();
      while (state.jqColors.length < 5) state.jqColors.push('#6E8CA6');
      if (state.syncJacquardBg) state.jqColors[0] = state.zones.body;
      state.hasCutoutBg = false;
      state.activeTemplateId = 'nvidia_ai';
      state.activeJqSlot = 1;
      state.activeBrushHex = state.jqColors[1];
      state.selectionRect = null;
      invalidateRenderCaches(false, true);
      pushEditorHistory();
      onApplyPresetSync();
      onUpdate();

      if (outputBox) {
        outputBox.innerHTML = `
          <div class="text-xs space-y-1">
            <div class="font-bold text-terracotta">🧶 ${pat.title} (${pat.cols}×${pat.rows} pts)</div>
            <p class="text-[11px] text-muted">${pat.notes || 'Gráfico simétrico listo en el editor.'}</p>
          </div>
        `;
      }
      showToast(`Gráfico "${pat.title}" creado`);
    } catch (err: any) {
      if (outputBox) outputBox.innerHTML = `<p class="text-xs text-red-700">${err?.message || 'Error en NVIDIA NIM'}</p>`;
    } finally {
      btnGenerateGrid.disabled = false;
      btnGenerateGrid.innerHTML = orig;
    }
  });

  // SKILL 4: Asesor Técnico de Tejido y Cálculo de Prenda
  btnAdvisor?.addEventListener('click', async () => {
    if (!outputBox) return;
    btnAdvisor.disabled = true;
    const orig = btnAdvisor.innerHTML;
    btnAdvisor.textContent = 'Calculando...';
    outputBox.classList.remove('hidden');
    outputBox.innerHTML = '<p class="text-xs text-muted animate-pulse">Calculando puntos, sisas y hebras con NVIDIA NIM...</p>';

    try {
      const garmentName = ALL_GARMENT_TYPES.find((g) => g.id === state.sweaterType)?.name || state.sweaterType;
      const placementName = PLACEMENTS.find((p) => p.id === state.placement)?.name || state.placement;
      const yarnStats = computeYarnProportionsAndWeights();
      const tech = suggestKnittingTechnique();

      const res = await fetch(`${getApiBaseUrl()}/api/nvidia/yarn-advisor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          garmentName,
          placementName,
          widthCm: state.measurements.widthCm,
          lengthCm: state.measurements.lengthCm,
          stsPer10: state.measurements.stsPer10,
          rowsPer10: state.measurements.rowsPer10,
          patternCols: state.patternCols,
          patternRows: state.patternRows,
          totalGrams: yarnStats.totalGrams,
          maxColorsPerRow: tech.maxColorsPerRow,
          floatRowsCount: tech.floatRowsCount,
        }),
      });
      const json = (await res.json()) as any;
      if (!res.ok || !json.ok || !json.guide) throw new Error(json.error || 'Error en cálculo IA');

      const g = json.guide;
      outputBox.innerHTML = `
        <div class="text-xs space-y-1.5">
          <div class="font-bold text-indigoYarn">📐 Guía Técnica IA · ${garmentName}</div>
          <div class="grid grid-cols-2 gap-1 bg-linen/70 p-1.5 rounded-lg border border-sand text-[10.5px]">
            <div><strong>Montar:</strong> ${g.castOnStitches || '—'} pts</div>
            <div><strong>Sisa aprox:</strong> Fila ${g.armholeRow || '—'}</div>
          </div>
          <p class="text-[11px] text-charcoal"><strong>Hebras:</strong> ${g.floatGuide || ''}</p>
          <ul class="list-disc pl-4 text-[10.5px] text-muted space-y-0.5">
            ${Array.isArray(g.steps) ? g.steps.map((s: string) => `<li>${s}</li>`).join('') : ''}
          </ul>
        </div>
      `;
    } catch (err: any) {
      outputBox.innerHTML = `<p class="text-xs text-red-700">${err?.message || 'Error calculando guía'}</p>`;
    } finally {
      btnAdvisor.disabled = false;
      btnAdvisor.innerHTML = orig;
    }
  });

  // Estudio Fotográfico HD 1600px + Acabado Editorial Opcional NVIDIA FLUX
  const photoModal = document.getElementById('studio-photo-modal');
  const photoImg = document.getElementById('studio-photo-preview') as HTMLImageElement | null;
  const photoStatus = document.getElementById('studio-photo-status');
  const btnOpenPhoto = document.getElementById('btn-studio-photo');
  const btnClosePhoto = document.getElementById('btn-close-studio-photo');
  const btnDownloadPhoto = document.getElementById('btn-download-studio-hd');
  const btnFluxPhoto = document.getElementById('btn-flux-studio-render') as HTMLButtonElement | null;
  let currentStudioPhotoUrl = '';

  btnOpenPhoto?.addEventListener('click', () => {
    const hd = render3dHiResStudioSnapshotDataUrl(1600, 1800) || render3dSnapshotDataUrl();
    if (!hd) {
      showToast('Activa la vista Maniquí 3D para capturar la foto HD');
      return;
    }
    currentStudioPhotoUrl = hd;
    if (photoImg) photoImg.src = hd;
    if (photoStatus) {
      photoStatus.classList.add('hidden');
      photoStatus.textContent = '';
    }
    photoModal?.classList.remove('hidden');
  });

  btnClosePhoto?.addEventListener('click', () => photoModal?.classList.add('hidden'));
  photoModal?.addEventListener('click', (e) => {
    if (e.target === photoModal) photoModal.classList.add('hidden');
  });

  btnDownloadPhoto?.addEventListener('click', () => {
    if (!currentStudioPhotoUrl) return;
    const link = document.createElement('a');
    link.href = currentStudioPhotoUrl;
    link.download = `${state.projectName.replace(/\s+/g, '_').toLowerCase()}_estudio_hd.png`;
    link.click();
    showToast('Foto de Estudio HD descargada');
  });

  btnFluxPhoto?.addEventListener('click', async () => {
    const condSnap = render3dHiResStudioSnapshotDataUrl(1024, 1024) || currentStudioPhotoUrl;
    if (!condSnap) return;
    btnFluxPhoto.disabled = true;
    const origLabel = btnFluxPhoto.textContent || '✨ Acabado FLUX Estudio (IA)';
    btnFluxPhoto.textContent = 'Renderizando IA...';
    if (photoStatus) {
      photoStatus.classList.remove('hidden');
      photoStatus.textContent = 'Enviando silueta 3D a NVIDIA FLUX Canny...';
    }
    try {
      const garmentName = ALL_GARMENT_TYPES.find((g) => g.id === state.sweaterType)?.name || state.sweaterType;
      const yarnProf = YARN_TYPE_PROFILES[state.yarnType] || YARN_TYPE_PROFILES.merino_7gg;
      const res = await fetch(`${getApiBaseUrl()}/api/nvidia/studio-render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: condSnap,
          garmentName,
          yarnDesc: `${yarnProf.name} ${yarnProf.gaugeLabel}`,
          bodyHex: state.zones.body,
          ribHex: state.zones.rib,
          darkStudio: state.studioDarkMode,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; imageDataUrl?: string; error?: string };
      if (!res.ok || !json.ok || !json.imageDataUrl) {
        throw new Error(json.error || 'No se pudo generar el acabado FLUX');
      }
      currentStudioPhotoUrl = json.imageDataUrl;
      if (photoImg) photoImg.src = json.imageDataUrl;
      if (photoStatus) photoStatus.textContent = 'Acabado fotográfico FLUX listo (puedes descargarlo o cerrar).';
      showToast('Acabado Estudio FLUX completado');
    } catch (err: any) {
      if (photoStatus) {
        photoStatus.textContent = `${err?.message || 'Error FLUX'} — Tu captura 3D HD exacta sigue lista para descargar.`;
      }
    } finally {
      btnFluxPhoto.disabled = false;
      btnFluxPhoto.textContent = origLabel;
    }
  });
}
