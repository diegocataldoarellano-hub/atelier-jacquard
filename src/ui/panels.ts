import { ACCESSORY_TYPES, ALL_GARMENT_TYPES, GAUGE_SPECS, PLACEMENTS, SIZE_PRESETS, SWEATER_TYPES, YARN_TYPE_PROFILES } from '../data/sweaters';
import { TEMPLATES } from '../data/templates';
import { PRESET_PALETTES, TEMPLATE_THUMB_PALETTE, YARN_FAMILIES } from '../data/yarns';
import { matchCommercialYarn } from '../engine/color';
import { computeYarnProportionsAndWeights, suggestKnittingTechnique } from '../engine/knittingEngine';
import { getYarnSpoolSvg } from '../engine/knitTextureStudio';
import { invalidateRenderCaches, pushEditorHistory, state, syncActiveVariantSnapshot } from '../state/store';
import { getGarmentIconSvg, getPlacementIconSvg } from './icons';
import { showToast } from './toast';

export function buildGarmentTypesUI(onUpdate: () => void) {
  const grid = document.getElementById('sweater-types-grid');
  if (!grid) return;

  const list = state.garmentCategory === 'accessories' ? ACCESSORY_TYPES : SWEATER_TYPES;
  const q = state.searchSweater.trim().toLowerCase();
  const filtered = list.filter((t) => !q || t.name.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q));

  const countEl = document.getElementById('sweater-count');
  if (countEl) countEl.textContent = String(filtered.length);

  document.querySelectorAll<HTMLButtonElement>('.garment-cat-tab').forEach((btn) => {
    const active = btn.dataset.garmentCat === state.garmentCategory;
    btn.classList.toggle('bg-terracotta', active);
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('border-terracotta', active);
    btn.classList.toggle('bg-white', !active);
    btn.classList.toggle('text-charcoal', !active);
    btn.classList.toggle('border-sand', !active);
  });

  grid.innerHTML = '';
  if (!filtered.length) {
    grid.innerHTML = '<p class="col-span-2 text-center text-[11px] text-muted py-4">Sin modelos coincidentes.</p>';
    return;
  }

  filtered.forEach((item) => {
    const active = state.sweaterType === item.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = `${item.name} — ${item.desc}`;
    btn.className = `p-1.5 rounded-xl border text-left transition flex items-center gap-2 ${
      active
        ? 'bg-terracotta/12 border-terracotta text-terracotta ring-2 ring-terracotta/20'
        : 'bg-white border-sand hover:border-terracotta/50 text-charcoal'
    }`;
    btn.innerHTML = `
      <span class="${active ? 'text-terracotta' : 'text-indigoYarn/80'}">${getGarmentIconSvg(item.id)}</span>
      <span class="min-w-0 flex flex-col">
        <span class="text-[10.5px] font-bold leading-tight truncate text-charcoal">${item.name}</span>
        <span class="text-[9px] text-muted truncate">${item.desc}</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      state.sweaterType = item.id;
      invalidateRenderCaches(true, false);
      updateSweaterMetaUI();
      buildGarmentTypesUI(onUpdate);
      onUpdate();
    });
    grid.appendChild(btn);
  });
}

export function buildPlacementUI(onUpdate: () => void) {
  const grid = document.getElementById('placement-grid');
  if (!grid) return;
  const q = state.searchPlacement.trim().toLowerCase();
  const filtered = PLACEMENTS.filter((p) => !q || p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q));
  const cnt = document.getElementById('placement-count');
  if (cnt) cnt.textContent = String(filtered.length);
  grid.innerHTML = '';

  if (!filtered.length) {
    grid.innerHTML = '<p class="col-span-2 text-center text-[11px] text-muted py-4">Sin ubicaciones coincidentes.</p>';
    return;
  }

  filtered.forEach((item) => {
    const active = state.placement === item.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = `${item.name} — ${item.desc}`;
    btn.className = `p-1.5 rounded-xl border text-left transition flex items-center gap-2 ${
      active
        ? 'bg-indigoYarn/12 border-indigoYarn text-indigoYarn ring-2 ring-indigoYarn/20'
        : 'bg-white border-sand hover:border-indigoYarn/50 text-charcoal'
    }`;
    btn.innerHTML = `
      <span class="${active ? 'text-indigoYarn' : 'text-charcoal/70'}">${getPlacementIconSvg(item.id)}</span>
      <span class="min-w-0 flex flex-col">
        <span class="text-[10.5px] font-bold leading-tight truncate text-charcoal">${item.name}</span>
        <span class="text-[9px] text-muted truncate">${item.desc}</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      state.placement = item.id;
      updateSweaterMetaUI();
      buildPlacementUI(onUpdate);
      updateFreeMotifControlsUI();
      onUpdate();
    });
    grid.appendChild(btn);
  });
}

export function buildSizePresetsUI(onUpdate: () => void) {
  const row = document.getElementById('size-presets-row');
  if (!row) return;
  row.innerHTML = '';
  SIZE_PRESETS.forEach((sz) => {
    const active = state.sizePreset === sz.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = `${sz.label}: ${sz.widthCm}×${sz.lengthCm} cm · Manga ${sz.sleeveCm} cm · ${sz.fitNote}`;
    btn.className = `px-2.5 py-1.5 rounded-xl border transition flex flex-col items-center min-w-[46px] ${
      active
        ? 'bg-indigoYarn text-white border-indigoYarn shadow-sm'
        : 'bg-white text-charcoal border-sand hover:border-indigoYarn/60'
    }`;
    btn.innerHTML = `
      <span class="text-[11px] font-bold leading-none">${sz.label}</span>
      <span class="text-[9px] mt-0.5 opacity-80 leading-none">${sz.widthCm}×${sz.lengthCm}</span>
    `;
    btn.addEventListener('click', () => {
      state.sizePreset = sz.id;
      state.measurements.widthCm = sz.widthCm;
      state.measurements.lengthCm = sz.lengthCm;
      invalidateRenderCaches(true, false);
      syncMeasuresInputs();
      buildSizePresetsUI(onUpdate);
      onUpdate();
    });
    row.appendChild(btn);
  });
}

export function syncMeasuresInputs() {
  const wEl = document.getElementById('measure-width-cm') as HTMLInputElement | null;
  const lEl = document.getElementById('measure-length-cm') as HTMLInputElement | null;
  const sEl = document.getElementById('measure-sts10') as HTMLInputElement | null;
  const rEl = document.getElementById('measure-rows10') as HTMLInputElement | null;
  if (wEl) wEl.value = String(state.measurements.widthCm);
  if (lEl) lEl.value = String(state.measurements.lengthCm);
  if (sEl) sEl.value = String(state.measurements.stsPer10);
  if (rEl) rEl.value = String(state.measurements.rowsPer10);

  const preset = SIZE_PRESETS.find((s) => s.id === state.sizePreset);
  const badge = document.getElementById('badge-measures-collapsed');
  if (badge) {
    badge.textContent = preset
      ? `${preset.label} · ${state.measurements.widthCm}×${state.measurements.lengthCm} cm`
      : `${state.measurements.widthCm}×${state.measurements.lengthCm} cm`;
  }

  const anatomy = document.getElementById('size-anatomy-summary');
  if (anatomy) {
    const shoulder = preset ? preset.shoulderCm : Math.round(state.measurements.widthCm * 0.82);
    const sleeve = preset ? preset.sleeveCm : Math.round(state.measurements.lengthCm * 0.94);
    const fitNote = preset ? preset.fitNote : 'Medidas personalizadas';
    anatomy.innerHTML = `<span>Hombros: <strong>${shoulder} cm</strong></span><span>Manga: <strong>${sleeve} cm</strong></span><span>${fitNote}</span>`;
  }
}

export function updateSweaterMetaUI() {
  const sw = ALL_GARMENT_TYPES.find((t) => t.id === state.sweaterType) || SWEATER_TYPES[0];
  const pl = PLACEMENTS.find((p) => p.id === state.placement) || PLACEMENTS[0];
  const titleEl = document.getElementById('sweater-title');
  const subEl = document.getElementById('sweater-subtitle');
  if (titleEl) titleEl.textContent = sw.name;
  if (subEl) subEl.textContent = pl.name;

  const swBadge = document.getElementById('badge-sweater-collapsed');
  if (swBadge) swBadge.textContent = sw.name;
  const plBadge = document.getElementById('badge-placement-collapsed');
  if (plBadge) plBadge.textContent = pl.name;

  const isAccessory = sw.category === 'accessories';
  const hasSleeves = !isAccessory && sw.id !== 'vest' && sw.id !== 'poncho';
  document.getElementById('zone-sleeves-wrapper')?.classList.toggle('hidden', !hasSleeves);
  document.getElementById('cuff-match-row')?.classList.toggle('hidden', !hasSleeves);

  const btnWrapper = document.getElementById('zone-buttons-wrapper');
  const btnLabel = document.getElementById('zone-buttons-label');
  const showAccent = ['cardigan', 'shawl', 'polo', 'bolero', 'halfzip', 'hoodie'].includes(sw.id);
  if (btnWrapper) btnWrapper.classList.toggle('hidden', !showAccent);
  if (btnLabel) {
    if (sw.id === 'halfzip') btnLabel.textContent = 'Cierre Metálico';
    else if (sw.id === 'hoodie') btnLabel.textContent = 'Cordones';
    else btnLabel.textContent = 'Botones';
  }
}

export function updateFreeMotifControlsUI() {
  const panel = document.getElementById('free-motif-controls');
  if (!panel) return;
  const isFree = state.placement === 'big_center';
  panel.classList.toggle('hidden', !isFree);
  if (!isFree) return;

  const sts10 = Math.max(8, state.measurements.stsPer10 || 22);
  const rows10 = Math.max(10, state.measurements.rowsPer10 || 28);
  const cols = state.patternCols || 16;
  const rows = state.patternRows || 16;

  const widthCm = state.motifPos.matchGauge ? (cols * 10) / sts10 : state.motifPos.widthCm;
  const heightCm = state.motifPos.matchGauge ? (rows * 10) / rows10 : widthCm * (rows / Math.max(1, cols)) * (sts10 / rows10);

  (document.getElementById('motif-x-slider') as HTMLInputElement).value = String(Math.round(state.motifPos.x * 100));
  (document.getElementById('motif-y-slider') as HTMLInputElement).value = String(Math.round(state.motifPos.y * 100));
  document.getElementById('motif-x-label')!.textContent = `${Math.round(state.motifPos.x * 100)}%`;
  document.getElementById('motif-y-label')!.textContent = `${Math.round(state.motifPos.y * 100)}%`;

  const clampedW = Math.max(5, Math.min(60, Math.round(widthCm * 2) / 2));
  (document.getElementById('motif-width-cm-slider') as HTMLInputElement).value = String(clampedW);
  document.getElementById('motif-width-cm-label')!.textContent = `${widthCm.toFixed(1)} cm`;
  document.getElementById('motif-size-info')!.textContent = `${widthCm.toFixed(1)} × ${heightCm.toFixed(1)} cm`;

  (document.getElementById('toggle-motif-match-gauge') as HTMLInputElement).checked = state.motifPos.matchGauge;
  (document.getElementById('toggle-motif-sleeves') as HTMLInputElement).checked = state.motifPos.allowOnSleeves;
  (document.getElementById('toggle-motif-transparent') as HTMLInputElement).checked = state.motifPos.transparentBg;

  const resampleBtn = document.getElementById('btn-resample-to-measure');
  if (resampleBtn) {
    if (state.uploadedImage && !state.motifPos.matchGauge) {
      const neededPts = Math.max(12, Math.min(96, Math.round(state.motifPos.widthCm * (sts10 / 10))));
      resampleBtn.textContent = `Adaptar foto a ${neededPts} pts reales`;
      resampleBtn.classList.remove('hidden');
    } else {
      resampleBtn.classList.add('hidden');
    }
  }
}

export function updateMeasuresAndFitUI() {
  const widthCm = Math.max(30, state.measurements.widthCm || 52);
  const lengthCm = Math.max(32, state.measurements.lengthCm || 65);
  const sts10 = Math.max(8, state.measurements.stsPer10 || 22);
  const rows10 = Math.max(10, state.measurements.rowsPer10 || 28);

  const totalSts = Math.round(widthCm * (sts10 / 10));
  const totalRows = Math.round(lengthCm * (rows10 / 10));

  const stsEl = document.getElementById('measure-total-stitches');
  if (stsEl) stsEl.textContent = `${totalSts} pts × ${totalRows} filas`;

  const piecesDims = document.getElementById('pattern-pieces-dims');
  if (piecesDims) {
    const pLabel = SIZE_PRESETS.find((s) => s.id === state.sizePreset)?.label || 'A medida';
    piecesDims.textContent = `Talla ${pLabel} (${widthCm}×${lengthCm} cm) · ${totalSts} pts × ${totalRows} filas`;
  }

  const fitEl = document.getElementById('measure-jacquard-fit');
  const snapBtn = document.getElementById('btn-snap-width-multiple');
  if (!fitEl || !snapBtn) return;

  const cols = state.patternCols || 16;
  const preset = SIZE_PRESETS.find((s) => s.id === state.sizePreset);
  const badge = document.getElementById('badge-measures-collapsed');
  if (badge) {
    badge.textContent = preset ? `${preset.label} · ${widthCm}×${lengthCm} cm` : `${widthCm}×${lengthCm} cm`;
  }

  if (state.placement === 'none') {
    fitEl.textContent = 'Prenda lisa: solo necesitas calcular los puntos del frente y largo.';
    snapBtn.classList.add('hidden');
    return;
  }

  if (state.placement === 'big_center') {
    const mw = state.lastMotifRect ? state.lastMotifRect.widthCm : (cols * 10) / sts10;
    const mh = state.lastMotifRect ? state.lastMotifRect.heightCm : (state.patternRows * 10) / rows10;
    const fits = mw <= widthCm;
    fitEl.innerHTML = fits
      ? `Motivo libre de <strong>${mw.toFixed(1)} × ${mh.toFixed(1)} cm</strong> (${cols} × ${state.patternRows} pts). Cabe completo en el frente de ${widthCm} cm.`
      : `El motivo mide <strong>${mw.toFixed(1)} cm</strong> y supera el ancho del frente (${widthCm} cm). Reduce el ancho o activa "Permitir sobre mangas".`;
    snapBtn.classList.add('hidden');
    return;
  }

  const reps = Math.floor(totalSts / cols);
  const rem = totalSts % cols;
  if (rem === 0) {
    fitEl.innerHTML = `Encaje exacto: <strong>${reps} repeticiones</strong> completas de ${cols} pts en el frente.`;
    snapBtn.classList.add('hidden');
  } else {
    const bestReps = rem >= cols * 0.5 ? reps + 1 : Math.max(1, reps);
    const exactSts = bestReps * cols;
    const targetWidthCm = Math.round((exactSts / (sts10 / 10)) * 2) / 2;
    fitEl.innerHTML = `Caben <strong>${reps} repeticiones</strong> de ${cols} pts y sobran <strong>${rem} pts</strong> (ideal repartir en bordes).`;
    if (targetWidthCm >= 30 && targetWidthCm <= 85 && Math.abs(targetWidthCm - widthCm) >= 0.5) {
      snapBtn.textContent = `Ajustar ancho a ${targetWidthCm} cm (${bestReps} × ${cols} = ${exactSts} pts)`;
      snapBtn.dataset.targetWidthCm = String(targetWidthCm);
      snapBtn.classList.remove('hidden');
    } else {
      snapBtn.classList.add('hidden');
    }
  }
}

export function buildJacquardSlotsUI(onUpdate: () => void) {
  const container = document.getElementById('jacquard-slots');
  const noteEl = document.getElementById('jacquard-slots-note');
  if (!container) return;

  const total = state.jqColors.length;
  const maxVisibleSlots = 36;
  container.innerHTML = '';

  let displayIndices: number[] = [];
  if (total <= maxVisibleSlots) {
    displayIndices = state.jqColors.map((_, idx) => idx);
  } else {
    const freq = new Map<number, number>();
    for (let r = 0; r < state.patternRows; r++) {
      const row = state.patternGrid[r];
      if (!row) continue;
      for (let c = 0; c < state.patternCols; c++) {
        const idx = row[c] ?? 0;
        if (idx !== 0) freq.set(idx, (freq.get(idx) || 0) + 1);
      }
    }
    const topOthers = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxVisibleSlots - 1)
      .map(([idx]) => idx);
    displayIndices = [0, ...topOthers];
    if (state.activeJqSlot > 0 && !displayIndices.includes(state.activeJqSlot) && state.activeJqSlot < total) {
      displayIndices[displayIndices.length - 1] = state.activeJqSlot;
    }
  }

  container.className =
    total > 5 ? 'grid grid-cols-5 gap-1.5 mb-2 max-h-[150px] overflow-y-auto pr-1' : 'grid grid-cols-5 gap-1.5 mb-2.5';

  displayIndices.forEach((idx) => {
    const hex = state.jqColors[idx];
    const active = state.activeJqSlot === idx;
    const labelText = idx === 0 ? (state.hasCutoutBg ? 'Vacío' : 'Fondo') : total <= 5 ? `Col ${idx}` : `C${idx}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = `${labelText}: ${hex}`;
    btn.className = `flex flex-col items-center gap-0.5 p-1.5 rounded-xl border transition ${
      active ? 'bg-terracotta/15 border-terracotta ring-2 ring-terracotta/30' : 'bg-linen/70 border-sand hover:border-terracotta/50'
    }`;
    btn.innerHTML = `
      <span class="block leading-none">${getYarnSpoolSvg(hex)}</span>
      <span class="text-[9px] font-bold text-charcoal leading-none truncate max-w-full">${labelText}</span>
      <span class="text-[8px] font-mono text-muted leading-none">${hex.toUpperCase()}</span>
    `;
    btn.addEventListener('click', () => {
      state.activeJqSlot = idx;
      state.activeBrushHex = state.jqColors[idx];
      const picker = document.getElementById('custom-yarn-picker') as HTMLInputElement | null;
      if (picker) picker.value = state.activeBrushHex;
      updateActiveBrushUI();
      buildJacquardSlotsUI(onUpdate);
      updateCommercialYarnMatches();
    });
    container.appendChild(btn);
  });

  if (noteEl) {
    if (total > maxVisibleSlots) {
      noteEl.textContent = `Mostrando los ${displayIndices.length} tonos principales de ${total} colores reales (todos se conservan intactos en el chaleco).`;
      noteEl.classList.remove('hidden');
    } else if (total > 5) {
      noteEl.textContent = `${total} ovillos / tonos activos en este diseño. Haz clic en cualquiera para retocarlo.`;
      noteEl.classList.remove('hidden');
    } else {
      noteEl.classList.add('hidden');
    }
  }

  updateCommercialYarnMatches();
}

export function updateCommercialYarnMatches() {
  const box = document.getElementById('commercial-yarn-matches');
  if (!box) return;
  const activeHex = state.jqColors[state.activeJqSlot] || state.activeBrushHex;
  const match = matchCommercialYarn(activeHex);
  const quality = match.deltaE < 6 ? 'Exacto' : match.deltaE < 14 ? 'Muy cercano' : 'Aproximado';

  box.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <span class="w-5 h-5 rounded-full border border-black/20 shrink-0" style="background:${match.shade.hex}"></span>
        <div class="min-w-0">
          <div class="text-[10px] font-bold text-charcoal truncate">${match.shade.brand} ${match.shade.line} · #${match.shade.code}</div>
          <div class="text-[9.5px] text-muted truncate">${match.shade.name} (ΔE ${match.deltaE} · ${quality})</div>
        </div>
      </div>
      <button type="button" id="btn-snap-commercial-yarn" class="px-2 py-1 rounded-lg bg-white border border-sand hover:border-terracotta text-[9.5px] font-bold text-charcoal shrink-0">Usar tono</button>
    </div>
  `;

  document.getElementById('btn-snap-commercial-yarn')?.addEventListener('click', () => {
    const evt = new CustomEvent('atelier:applyColor', { detail: match.shade.hex });
    window.dispatchEvent(evt);
    showToast(`Ovillo comercial aplicado: ${match.shade.brand} #${match.shade.code}`);
  });
}

export function buildSwatchUI(applyColorToActiveSlot: (hex: string) => void) {
  const tabs = document.getElementById('swatch-family-tabs');
  const grid = document.getElementById('swatch-grid');
  if (!tabs || !grid) return;
  tabs.innerHTML = '';
  grid.innerHTML = '';

  YARN_FAMILIES.forEach((fam) => {
    const active = state.activeSwatchFamily === fam.id;
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.textContent = fam.name;
    tab.className = `px-2 py-0.5 rounded-lg text-[10px] font-semibold border transition ${
      active ? 'bg-charcoal text-white border-charcoal' : 'bg-white text-muted border-sand hover:border-charcoal/40'
    }`;
    tab.addEventListener('click', () => {
      state.activeSwatchFamily = fam.id;
      buildSwatchUI(applyColorToActiveSlot);
    });
    tabs.appendChild(tab);
  });

  const currentFam = YARN_FAMILIES.find((f) => f.id === state.activeSwatchFamily) || YARN_FAMILIES[0];
  currentFam.colors.forEach((hex) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = hex;
    btn.className =
      'w-full aspect-square rounded-full border-2 border-white shadow-sm ring-1 ring-black/15 hover:scale-110 transition';
    btn.style.backgroundColor = hex;
    btn.addEventListener('click', () => applyColorToActiveSlot(hex));
    grid.appendChild(btn);
  });
}

export function syncYarnPhysicsInputs() {
  const fuzzEl = document.getElementById('slider-yarn-fuzz') as HTMLInputElement | null;
  const twistEl = document.getElementById('slider-yarn-twist') as HTMLInputElement | null;
  const tensEl = document.getElementById('slider-yarn-tension') as HTMLInputElement | null;
  if (fuzzEl) fuzzEl.value = String(state.yarnFuzz);
  if (twistEl) twistEl.value = String(state.yarnTwist);
  if (tensEl) tensEl.value = String(state.yarnTension);

  const fLbl = document.getElementById('yarn-fuzz-label');
  const tLbl = document.getElementById('yarn-twist-label');
  const tenLbl = document.getElementById('yarn-tension-label');
  if (fLbl) fLbl.textContent = `${state.yarnFuzz}%`;
  if (tLbl) tLbl.textContent = `${state.yarnTwist}%`;
  if (tenLbl) tenLbl.textContent = `${state.yarnTension.toFixed(1)} N`;

  const yp = YARN_TYPE_PROFILES[state.yarnType] || YARN_TYPE_PROFILES.merino_7gg;
  const gBadge = document.getElementById('garment-yarn-badge');
  if (gBadge) gBadge.textContent = `${yp.name} (${yp.gaugeLabel})`;
  const hudSpec = document.getElementById('hud-3d-spec-badge');
  if (hudSpec) hudSpec.textContent = `SIMULADOR 3D · ${yp.name.toUpperCase()} (${yp.gaugeLabel.toUpperCase()})`;

  document.querySelectorAll<HTMLInputElement>('input[name="jacquard-backing"]').forEach((r) => {
    r.checked = r.value === state.jacquardBacking;
  });
}

export function buildYarnTypesUI(onUpdate: () => void) {
  const grid = document.getElementById('yarn-type-grid');
  if (!grid) return;
  grid.innerHTML = '';

  Object.values(YARN_TYPE_PROFILES).forEach((yp) => {
    const active = state.yarnType === yp.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = `${yp.name} — ${yp.desc} (${yp.plyLabel})`;
    btn.className = `p-2 rounded-xl border text-left transition flex flex-col gap-0.5 ${
      active
        ? 'bg-terracotta/15 border-terracotta ring-2 ring-terracotta/25'
        : 'bg-white border-sand hover:border-terracotta/50'
    }`;
    btn.innerHTML = `
      <div class="flex items-center justify-between gap-1">
        <span class="text-[10.5px] font-bold text-charcoal truncate">${yp.name}</span>
        <span class="text-[9px] font-bold px-1.5 py-0.2 rounded bg-linen text-terracotta border border-sand shrink-0">${yp.needleMm}</span>
      </div>
      <div class="text-[9px] text-muted truncate">${yp.gaugeLabel} · ${yp.plyLabel}</div>
    `;
    btn.addEventListener('click', () => {
      state.yarnType = yp.id;
      state.yarnFuzz = yp.fuzz;
      state.yarnTwist = yp.twist;
      state.gauge = yp.gauge;
      const spec = GAUGE_SPECS[yp.gauge];
      state.measurements.stsPer10 = yp.stsPer10;
      state.measurements.rowsPer10 = yp.rowsPer10;

      const gLbl = document.getElementById('gauge-label');
      if (gLbl) gLbl.textContent = `${yp.gaugeLabel} (${spec.needleMm})`;
      document.querySelectorAll<HTMLButtonElement>('.gauge-btn').forEach((b) => {
        const gAct = b.dataset.gauge === yp.gauge;
        b.classList.toggle('bg-terracotta', gAct);
        b.classList.toggle('text-white', gAct);
        b.classList.toggle('border-terracotta', gAct);
        b.classList.toggle('bg-white', !gAct);
        b.classList.toggle('text-charcoal', !gAct);
        b.classList.toggle('border-sand', !gAct);
      });

      invalidateRenderCaches(true, true);
      syncMeasuresInputs();
      syncYarnPhysicsInputs();
      buildYarnTypesUI(onUpdate);
      onUpdate();
      showToast(`Hilado seleccionado: ${yp.name} (${yp.gaugeLabel})`);
    });
    grid.appendChild(btn);
  });
  syncYarnPhysicsInputs();
}

export function buildColorwaysUI(onUpdate: () => void) {
  const grid = document.getElementById('colorways-grid');
  if (!grid) return;
  grid.innerHTML = '';

  const letters = ['A', 'B', 'C', 'D'];
  PRESET_PALETTES.slice(0, 4).forEach((pal, i) => {
    const active = pal.body.toLowerCase() === state.zones.body.toLowerCase() && pal.jq[1]?.toLowerCase() === state.jqColors[1]?.toLowerCase();
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `p-2 rounded-xl border transition text-left flex items-center gap-2 ${
      active ? 'bg-indigoYarn/15 border-indigoYarn ring-2 ring-indigoYarn/25' : 'bg-white border-sand hover:border-indigoYarn/50'
    }`;
    const c0 = pal.body;
    const c1 = pal.jq[1] || '#2B3F5C';
    const c2 = pal.jq[2] || '#C2593F';
    const cRib = pal.rib || pal.body;
    btn.innerHTML = `
      <svg viewBox="0 0 36 36" class="w-9 h-9 shrink-0 rounded-lg border border-black/15 bg-black/20 p-0.5">
        <path d="M11 6l3 2a4 4 0 008 0l3-2 7 4-3 7-2-1v14H9V16l-2 1-3-7 7-4z" fill="${c0}" stroke="rgba(255,255,255,0.28)" stroke-width="1.1"/>
        <rect x="10" y="13" width="16" height="4.5" rx="1" fill="${c1}"/>
        <rect x="12" y="18.5" width="12" height="2.8" rx="1" fill="${c2}"/>
        <rect x="9" y="27.5" width="18" height="2.5" rx="0.8" fill="${cRib}"/>
      </svg>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1">
          <span class="px-1.5 py-0.2 rounded bg-linen border border-sand text-[9px] font-bold text-charcoal">${letters[i]}</span>
          <span class="text-[10px] font-bold text-charcoal truncate">${pal.name}</span>
        </div>
        <div class="flex items-center gap-1 mt-1">
          ${pal.jq.slice(0, 4).map((h) => `<span class="w-2.5 h-2.5 rounded-full border border-black/20" style="background:${h}"></span>`).join('')}
        </div>
      </div>
    `;
    btn.addEventListener('click', () => {
      state.zones.body = pal.body;
      if (state.sleevesSameAsBody) state.zones.sleeves = pal.body;
      state.zones.rib = pal.rib;
      state.jqColors = [...pal.jq];
      if (state.activeJqSlot >= state.jqColors.length) state.activeJqSlot = 1;
      state.activeBrushHex = state.jqColors[state.activeJqSlot];
      const picker = document.getElementById('custom-yarn-picker') as HTMLInputElement | null;
      if (picker) picker.value = state.activeBrushHex;
      invalidateRenderCaches(false, true);
      syncActiveVariantSnapshot();
      syncZoneInputs();
      updateActiveBrushUI();
      buildJacquardSlotsUI(onUpdate);
      buildColorwaysUI(onUpdate);
      buildTemplateGallery(onUpdate);
      onUpdate();
      showToast(`Colorway ${letters[i]} aplicado: ${pal.name}`);
    });
    grid.appendChild(btn);
  });
}

export function buildPresetPalettesUI(onUpdate: () => void) {
  const grid = document.getElementById('preset-palettes-grid');
  if (!grid) return;
  grid.innerHTML = '';

  PRESET_PALETTES.forEach((pal) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'p-2 rounded-xl bg-white border border-sand hover:border-terracotta transition text-left';
    const dots = pal.jq
      .slice(0, 4)
      .map((c) => `<span class="w-3.5 h-3.5 rounded-full border border-black/15" style="background:${c}"></span>`)
      .join('');
    btn.innerHTML = `
      <div class="flex items-center gap-1 mb-1">${dots}</div>
      <div class="text-[10px] font-bold text-charcoal truncate">${pal.name}</div>
    `;
    btn.addEventListener('click', () => {
      state.zones.body = pal.body;
      if (state.sleevesSameAsBody) state.zones.sleeves = pal.body;
      state.zones.rib = pal.rib;
      state.jqColors = [...pal.jq];
      if (state.activeJqSlot >= state.jqColors.length) state.activeJqSlot = 1;
      state.activeBrushHex = state.jqColors[state.activeJqSlot];
      const picker = document.getElementById('custom-yarn-picker') as HTMLInputElement | null;
      if (picker) picker.value = state.activeBrushHex;
      invalidateRenderCaches(false, true);
      syncActiveVariantSnapshot();
      syncZoneInputs();
      updateActiveBrushUI();
      buildJacquardSlotsUI(onUpdate);
      buildTemplateGallery(onUpdate);
      onUpdate();
      showToast(`Paleta aplicada: ${pal.name}`);
    });
    grid.appendChild(btn);
  });
}

export function loadTemplateById(id: string, onUpdate: () => void) {
  const tpl = TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
  state.activeTemplateId = tpl.id;
  state.hasCutoutBg = false;
  state.patternRows = tpl.rows.length;
  state.patternCols = tpl.rows[0].length;
  state.patternGrid = tpl.rows.map((rowStr) => rowStr.split('').map((ch) => parseInt(ch, 10) || 0));
  state.symbolGrid = Array.from({ length: state.patternRows }, () => Array<string | null>(state.patternCols).fill(null));
  state.selectionRect = null;

  if (state.jqColors.length > 5) {
    state.jqColors = state.jqColors.slice(0, 5);
  }
  const fallbackPalette = ['#F3EFE6', '#2B3F5C', '#B83B3B', '#6E8CA6', '#1B283D'];
  while (state.jqColors.length < 5) {
    state.jqColors.push(fallbackPalette[state.jqColors.length]);
  }
  if (state.syncJacquardBg) {
    state.jqColors[0] = state.zones.body;
  }
  if (state.activeJqSlot >= state.jqColors.length) state.activeJqSlot = 1;
  state.activeBrushHex = state.jqColors[state.activeJqSlot];

  const picker = document.getElementById('custom-yarn-picker') as HTMLInputElement | null;
  if (picker) picker.value = state.activeBrushHex;

  state.editorHistory = [];
  state.editorRedo = [];
  pushEditorHistory();

  const tplBadge = document.getElementById('badge-template-collapsed');
  if (tplBadge) tplBadge.textContent = tpl.name;

  updateActiveBrushUI();
  buildJacquardSlotsUI(onUpdate);
  buildTemplateGallery(onUpdate);
  highlightActiveTemplate();
  onUpdate();
}

function drawMiniTemplate(canvas: HTMLCanvasElement, tpl: (typeof TEMPLATES)[number]) {
  const rows = tpl.rows.length;
  const cols = tpl.rows[0].length;
  const w = 112;
  const h = 64;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const cw = w / cols;
  const ch = h / rows;

  // Corrección Bug 5: separa las miniaturas de la paleta de una foto cargada ('exact' / custom_image)
  const useCustom = state.useActivePaletteInGallery && state.jqColors.length <= 12 && state.activeTemplateId !== 'custom_image';
  const pal = useCustom ? state.jqColors : TEMPLATE_THUMB_PALETTE;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = parseInt(tpl.rows[r][c], 10) || 0;
      ctx.fillStyle = pal[idx] || pal[0] || '#F3EFE6';
      ctx.fillRect(c * cw, r * ch, Math.ceil(cw), Math.ceil(ch));
    }
  }
}

export function buildTemplateGallery(onUpdate: () => void) {
  const gallery = document.getElementById('template-gallery');
  if (!gallery) return;

  const q = state.searchTemplate.trim().toLowerCase();
  const filtered = TEMPLATES.filter((tpl) => {
    const matchCat = state.activeCategory === 'all' || tpl.cat === state.activeCategory;
    const matchText = !q || tpl.name.toLowerCase().includes(q) || tpl.cat.toLowerCase().includes(q);
    return matchCat && matchText;
  });

  const cntEl = document.getElementById('template-count');
  if (cntEl) cntEl.textContent = String(filtered.length);
  gallery.innerHTML = '';

  if (filtered.length === 0) {
    gallery.innerHTML = '<p class="col-span-2 text-center text-[11px] text-muted py-5">Sin plantillas que coincidan.</p>';
    return;
  }

  filtered.forEach((tpl) => {
    const card = document.createElement('div');
    card.dataset.tplId = tpl.id;
    const active = state.activeTemplateId === tpl.id;
    const isTrim = state.trimTemplateId === tpl.id;
    card.className = `tpl-card p-1.5 rounded-xl border text-left transition flex flex-col gap-1 cursor-pointer ${
      active ? 'bg-terracotta/10 border-terracotta ring-2 ring-terracotta/20' : 'bg-white border-sand hover:border-terracotta/60'
    }`;

    const miniCanvas = document.createElement('canvas');
    miniCanvas.className = 'w-full h-14 rounded-lg border border-black/10 block';
    drawMiniTemplate(miniCanvas, tpl);

    const footer = document.createElement('div');
    footer.className = 'flex items-center justify-between gap-1 px-0.5';

    const label = document.createElement('span');
    label.className = 'text-[10px] font-bold text-charcoal truncate';
    label.textContent = tpl.name;

    const trimBtn = document.createElement('button');
    trimBtn.type = 'button';
    trimBtn.title = 'Asignar como guarda secundaria en puños/pretina';
    trimBtn.textContent = isTrim ? '★ Puños' : '+ Puños';
    trimBtn.className = `text-[8.5px] font-bold px-1.5 py-0.5 rounded border shrink-0 transition ${
      isTrim ? 'bg-indigoYarn text-white border-indigoYarn' : 'bg-linen text-muted border-sand hover:border-indigoYarn'
    }`;
    trimBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.trimTemplateId = state.trimTemplateId === tpl.id ? null : tpl.id;
      buildTemplateGallery(onUpdate);
      onUpdate();
      showToast(state.trimTemplateId ? `Guarda secundaria en puños/base: ${tpl.name}` : 'Guarda secundaria desactivada');
    });

    footer.appendChild(label);
    footer.appendChild(trimBtn);

    card.appendChild(miniCanvas);
    card.appendChild(footer);
    card.addEventListener('click', () => {
      loadTemplateById(tpl.id, onUpdate);
      showToast(`Diseño cargado: ${tpl.name}`);
    });
    gallery.appendChild(card);
  });
}

export function highlightActiveTemplate() {
  document.querySelectorAll<HTMLElement>('.tpl-card').forEach((el) => {
    const isActive = el.dataset.tplId === state.activeTemplateId;
    el.classList.toggle('bg-terracotta/10', isActive);
    el.classList.toggle('border-terracotta', isActive);
    el.classList.toggle('ring-2', isActive);
    el.classList.toggle('ring-terracotta/20', isActive);
    el.classList.toggle('bg-white', !isActive);
    el.classList.toggle('border-sand', !isActive);
  });
}

export function syncZoneInputs() {
  (document.getElementById('zone-body-color') as HTMLInputElement).value = state.zones.body;
  (document.getElementById('zone-sleeves-color') as HTMLInputElement).value = state.sleevesSameAsBody
    ? state.zones.body
    : state.zones.sleeves;
  (document.getElementById('zone-rib-color') as HTMLInputElement).value = state.zones.rib;
  (document.getElementById('zone-buttons-color') as HTMLInputElement).value = state.zones.buttons;
}

export function updateActiveBrushUI() {
  const dot = document.getElementById('active-brush-dot');
  const label = document.getElementById('active-brush-label');
  if (dot) dot.style.backgroundColor = state.activeBrushHex;
  if (label) label.textContent = state.activeBrushHex.toUpperCase();
}

export function updateYarnProportionsUI() {
  const stats = computeYarnProportionsAndWeights();
  const bar = document.getElementById('yarn-proportion-bar');
  const legend = document.getElementById('yarn-proportion-legend');
  const totalSummary = document.getElementById('yarn-total-summary');
  const techBadge = document.getElementById('technique-suggestion-badge');
  if (!bar || !legend) return;

  bar.innerHTML = '';
  legend.innerHTML = '';

  const maxVisible = 10;
  const mainEntries = stats.entries.slice(0, maxVisible);
  const restEntries = stats.entries.slice(maxVisible);
  const restPct = restEntries.reduce((acc, e) => acc + e.percent, 0);

  mainEntries.forEach((entry) => {
    const pctLabel = entry.percent < 1 ? '<1' : Math.round(entry.percent);
    const seg = document.createElement('div');
    seg.style.width = `${entry.percent}%`;
    seg.style.backgroundColor = entry.hex;
    seg.title = `${entry.hex}: ${entry.percent.toFixed(1)}% (~${entry.grams}g / ${entry.meters}m)`;
    bar.appendChild(seg);

    const item = document.createElement('div');
    item.className = 'flex items-center gap-1.5';
    item.innerHTML = `<span class="w-3 h-3 rounded-full border border-black/15 shrink-0" style="background:${entry.hex}"></span><span class="font-semibold text-charcoal">${pctLabel}%</span><span class="text-[10.5px] text-muted">~${entry.grams}g</span><span class="text-[10px] text-muted font-mono">${entry.hex}</span>`;
    legend.appendChild(item);
  });

  if (restEntries.length > 0 && restPct > 0) {
    const seg = document.createElement('div');
    seg.style.width = `${restPct}%`;
    seg.style.background = 'linear-gradient(90deg, #9A8C98, #C9ADA7, #6D6861)';
    bar.appendChild(seg);

    const item = document.createElement('div');
    item.className = 'flex items-center gap-1.5';
    item.innerHTML = `<span class="w-3 h-3 rounded-full border border-black/15 shrink-0 bg-gradient-to-tr from-[#9A8C98] to-[#C9ADA7]"></span><span class="font-semibold text-charcoal">${Math.round(restPct)}%</span><span class="text-[11px] text-muted">Otros (${restEntries.length} tonos)</span>`;
    legend.appendChild(item);
  }

  if (totalSummary) {
    totalSummary.textContent = `Total est.: ~${stats.totalGrams} g · ${stats.totalMeters} m`;
  }
  const yarnWeightEl = document.getElementById('yarn-weight-summary');
  if (yarnWeightEl) {
    const yp = YARN_TYPE_PROFILES[state.yarnType] || YARN_TYPE_PROFILES.merino_7gg;
    yarnWeightEl.textContent = `~${stats.totalGrams}g · ${yp.gaugeLabel}`;
  }
  if (techBadge) {
    const sug = suggestKnittingTechnique();
    techBadge.textContent = `Sugerido: ${sug.technique}`;
    techBadge.title = sug.reason;
  }
}
