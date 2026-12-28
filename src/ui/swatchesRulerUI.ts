import { deleteSwatchFromDb, listSwatchesFromDb, saveRulerCalibration, saveSwatchToDb } from '../state/storage';
import { invalidateRenderCaches, state } from '../state/store';
import type { GaugeId, SwatchEntry } from '../types/atelier';
import { syncMeasuresInputs } from './panels';
import { showToast } from './toast';

export function setupSwatchesAndRulerUI(onUpdate: () => void) {
  // -------------------------------------------------------------------------
  // 1. MIS MUESTRAS (MY SWATCHES)
  // -------------------------------------------------------------------------
  const modal = document.getElementById('swatches-modal');
  const listEl = document.getElementById('swatches-list');
  const form = document.getElementById('swatch-form') as HTMLFormElement | null;
  const photoInput = document.getElementById('swatch-photo-input') as HTMLInputElement | null;
  let pendingPhotoDataUrl: string | undefined;

  const renderSwatchesList = async () => {
    if (!listEl) return;
    const swatches = await listSwatchesFromDb();
    state.swatches = swatches;
    if (!swatches.length) {
      listEl.innerHTML =
        '<p class="text-xs text-muted text-center py-6">Aún no guardas muestras. Registra tu primera muestra de tensión arriba para reutilizarla en un clic.</p>';
      return;
    }

    listEl.innerHTML = '';
    swatches.forEach((sw) => {
      const card = document.createElement('div');
      card.className = 'flex items-center justify-between gap-3 p-2.5 rounded-xl bg-linen/70 border border-sand';
      card.innerHTML = `
        <div class="flex items-center gap-2.5 min-w-0">
          ${
            sw.photoDataUrl
              ? `<img src="${sw.photoDataUrl}" class="w-11 h-11 rounded-lg object-cover border border-sand shrink-0" />`
              : `<div class="w-11 h-11 rounded-lg bg-white border border-sand flex items-center justify-center text-[10px] font-bold text-indigoYarn shrink-0">${sw.stsPer10}×${sw.rowsPer10}</div>`
          }
          <div class="min-w-0">
            <div class="text-xs font-bold text-charcoal truncate">${sw.name}</div>
            <div class="text-[10.5px] text-muted truncate">${sw.brand || 'Lana personal'} · Palillo ${sw.needleMm || '4 mm'} · <strong>${sw.stsPer10} pts × ${sw.rowsPer10} filas</strong></div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" data-apply-swatch="${sw.id}" class="px-2.5 py-1 rounded-lg bg-indigoYarn text-white text-[11px] font-semibold">Aplicar</button>
          <button type="button" data-del-swatch="${sw.id}" class="px-2 py-1 rounded-lg bg-white border border-sand hover:bg-red-50 text-red-700 text-[11px] font-semibold">✕</button>
        </div>
      `;

      card.querySelector('[data-apply-swatch]')?.addEventListener('click', () => {
        state.measurements.stsPer10 = sw.stsPer10;
        state.measurements.rowsPer10 = sw.rowsPer10;
        state.gauge = sw.yarnWeight || 'medium';
        invalidateRenderCaches(true, true);
        syncMeasuresInputs();
        onUpdate();
        modal?.classList.add('hidden');
        showToast(`Muestra aplicada: ${sw.stsPer10}×${sw.rowsPer10}`);
      });

      card.querySelector('[data-del-swatch]')?.addEventListener('click', async () => {
        await deleteSwatchFromDb(sw.id);
        void renderSwatchesList();
        showToast('Muestra eliminada');
      });

      listEl.appendChild(card);
    });
  };

  photoInput?.addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      pendingPhotoDataUrl = String(ev.target?.result || '');
    };
    reader.readAsDataURL(file);
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = (document.getElementById('sw-name') as HTMLInputElement).value.trim() || 'Muestra sin nombre';
    const brand = (document.getElementById('sw-brand') as HTMLInputElement).value.trim();
    const needleMm = (document.getElementById('sw-needle') as HTMLInputElement).value.trim() || '4.0 mm';
    const yarnWeight = ((document.getElementById('sw-weight') as HTMLSelectElement).value as GaugeId) || 'medium';
    const stsPer10 = parseFloat((document.getElementById('sw-sts10') as HTMLInputElement).value) || 22;
    const rowsPer10 = parseFloat((document.getElementById('sw-rows10') as HTMLInputElement).value) || 28;

    const entry: SwatchEntry = {
      id: 'sw-' + Date.now(),
      name,
      brand,
      yarnWeight,
      needleMm,
      stsPer10,
      rowsPer10,
      notes: '',
      photoDataUrl: pendingPhotoDataUrl,
      createdAt: Date.now(),
    };

    await saveSwatchToDb(entry);
    pendingPhotoDataUrl = undefined;
    form.reset();
    await renderSwatchesList();
    showToast(`Muestra "${name}" guardada`);
  });

  document.getElementById('btn-open-swatches')?.addEventListener('click', () => {
    modal?.classList.remove('hidden');
    void renderSwatchesList();
  });
  document.getElementById('btn-close-swatches')?.addEventListener('click', () => modal?.classList.add('hidden'));

  // -------------------------------------------------------------------------
  // 2. REGLA CALIBRADA EN PANTALLA (Tarjeta física 85.6 mm = 8.56 cm)
  // -------------------------------------------------------------------------
  const rulerModal = document.getElementById('ruler-modal');
  const cardPreview = document.getElementById('ruler-calibration-card');
  const calSlider = document.getElementById('ruler-cal-slider') as HTMLInputElement | null;
  const calPxLabel = document.getElementById('ruler-cal-px-label');
  const rulerOverlay = document.getElementById('screen-ruler-overlay');
  const rulerTicks = document.getElementById('screen-ruler-ticks');

  const updateRulerOverlay = () => {
    if (!rulerOverlay || !rulerTicks) return;
    rulerOverlay.classList.toggle('hidden', !state.showRuler);
    if (!state.showRuler) return;

    const pxPerCm = state.rulerPxPerCm || 37.8;
    const cmCount = Math.min(35, Math.floor((window.innerWidth - 40) / pxPerCm));
    rulerTicks.innerHTML = '';
    rulerTicks.style.width = `${cmCount * pxPerCm}px`;

    for (let cm = 0; cm <= cmCount; cm++) {
      const tick = document.createElement('div');
      tick.style.left = `${cm * pxPerCm}px`;
      tick.className = 'absolute top-0 bottom-0 border-l border-charcoal/80 text-[9px] font-bold pl-0.5 text-charcoal';
      tick.textContent = cm === 0 ? '0 cm' : String(cm);
      rulerTicks.appendChild(tick);

      if (cm < cmCount) {
        const halfTick = document.createElement('div');
        halfTick.style.left = `${(cm + 0.5) * pxPerCm}px`;
        halfTick.className = 'absolute top-0 h-2.5 border-l border-charcoal/50';
        rulerTicks.appendChild(halfTick);
      }
    }
  };

  const syncCalibrationCard = (cardWidthPx: number) => {
    if (cardPreview) cardPreview.style.width = `${cardWidthPx}px`;
    const pxPerCm = cardWidthPx / 8.56;
    if (calPxLabel) calPxLabel.textContent = `${pxPerCm.toFixed(1)} px/cm (${cardWidthPx} px)`;
  };

  document.getElementById('btn-open-ruler')?.addEventListener('click', () => {
    rulerModal?.classList.remove('hidden');
    const cardW = Math.round((state.rulerPxPerCm || 37.8) * 8.56);
    if (calSlider) calSlider.value = String(cardW);
    syncCalibrationCard(cardW);
  });
  document.getElementById('btn-close-ruler')?.addEventListener('click', () => rulerModal?.classList.add('hidden'));

  calSlider?.addEventListener('input', () => {
    syncCalibrationCard(parseInt(calSlider.value, 10) || 324);
  });

  document.getElementById('btn-save-ruler-cal')?.addEventListener('click', () => {
    const cardW = parseInt(calSlider?.value || '324', 10) || 324;
    saveRulerCalibration(cardW / 8.56);
    state.showRuler = true;
    updateRulerOverlay();
    rulerModal?.classList.add('hidden');
    showToast('Regla calibrada y activada en pantalla');
  });

  document.getElementById('btn-toggle-ruler-overlay')?.addEventListener('click', () => {
    state.showRuler = !state.showRuler;
    updateRulerOverlay();
  });

  document.getElementById('btn-hide-ruler-overlay')?.addEventListener('click', () => {
    state.showRuler = false;
    updateRulerOverlay();
  });
}
