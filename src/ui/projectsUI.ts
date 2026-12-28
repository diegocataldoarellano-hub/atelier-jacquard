import {
  applyProjectToState,
  buildProjectFromState,
  deleteProjectFromDb,
  listProjectsFromDb,
  saveProjectToDb,
} from '../state/storage';
import { invalidateRenderCaches, state, syncActiveVariantSnapshot } from '../state/store';
import type { ColorVariant, SavedProject } from '../types/atelier';
import {
  buildGarmentTypesUI,
  buildJacquardSlotsUI,
  buildPlacementUI,
  syncMeasuresInputs,
  syncZoneInputs,
  updateActiveBrushUI,
  updateSweaterMetaUI,
} from './panels';
import { showToast } from './toast';

export function setupProjectsAndVariantsUI(onUpdate: () => void) {
  const modal = document.getElementById('projects-modal');
  const projectsList = document.getElementById('projects-list');
  const variantsBar = document.getElementById('variants-bar');
  const projectNameInput = document.getElementById('project-name-input') as HTMLInputElement | null;

  const renderVariantsBar = () => {
    if (!variantsBar) return;
    variantsBar.innerHTML = '';
    state.variants.forEach((v) => {
      const active = v.id === state.activeVariantId;
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-semibold transition ${
        active ? 'bg-terracotta text-white border-terracotta shadow-sm' : 'bg-white text-charcoal border-sand hover:border-terracotta'
      }`;
      const dots = v.jqColors
        .slice(0, 3)
        .map((c) => `<span class="w-2.5 h-2.5 rounded-full border border-white/40" style="background:${c}"></span>`)
        .join('');
      pill.innerHTML = `<span class="flex items-center gap-0.5">${dots}</span><span>${v.name}</span><span class="text-[9.5px] opacity-75">F${v.knittingRow || 1}</span>`;
      pill.addEventListener('click', () => {
        syncActiveVariantSnapshot();
        state.activeVariantId = v.id;
        state.zones = { ...v.zones };
        state.jqColors = [...v.jqColors];
        state.knittingRow = v.knittingRow || 1;
        state.activeJqSlot = Math.min(state.activeJqSlot, state.jqColors.length - 1);
        state.activeBrushHex = state.jqColors[state.activeJqSlot] || state.zones.body;
        invalidateRenderCaches(false, true);
        syncZoneInputs();
        updateActiveBrushUI();
        buildJacquardSlotsUI(onUpdate);
        renderVariantsBar();
        onUpdate();
        showToast(`Variante activa: ${v.name}`);
      });
      variantsBar.appendChild(pill);
    });
  };

  const refreshProjectsList = async () => {
    if (!projectsList) return;
    const list = await listProjectsFromDb();
    if (!list.length) {
      projectsList.innerHTML = '<p class="text-xs text-muted text-center py-4">Sin proyectos guardados en IndexedDB todavía.</p>';
      return;
    }

    projectsList.innerHTML = '';
    list.forEach((p) => {
      const card = document.createElement('div');
      card.className = 'flex items-center justify-between gap-2 p-2.5 rounded-xl bg-linen/70 border border-sand';
      const dateStr = new Date(p.updatedAt || Date.now()).toLocaleDateString('es-CL', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      card.innerHTML = `
        <div class="min-w-0">
          <div class="text-xs font-bold text-charcoal truncate">${p.name}</div>
          <div class="text-[10px] text-muted">${p.patternCols}×${p.patternRows} pts · ${p.variants?.length || 1} variante(s) · ${dateStr}</div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" data-open-proj="${p.id}" class="px-2.5 py-1 rounded-lg bg-terracotta text-white text-[11px] font-semibold">Abrir</button>
          <button type="button" data-del-proj="${p.id}" class="px-2 py-1 rounded-lg bg-white border border-sand text-red-700 text-[11px] font-semibold">✕</button>
        </div>
      `;
      card.querySelector('[data-open-proj]')?.addEventListener('click', () => {
        applyProjectToState(p);
        if (projectNameInput) projectNameInput.value = state.projectName;
        syncMeasuresInputs();
        syncZoneInputs();
        updateSweaterMetaUI();
        buildGarmentTypesUI(onUpdate);
        buildPlacementUI(onUpdate);
        buildJacquardSlotsUI(onUpdate);
        updateActiveBrushUI();
        renderVariantsBar();
        onUpdate();
        modal?.classList.add('hidden');
        showToast(`Proyecto cargado: ${p.name}`);
      });
      card.querySelector('[data-del-proj]')?.addEventListener('click', async () => {
        await deleteProjectFromDb(p.id);
        void refreshProjectsList();
        showToast('Proyecto eliminado');
      });
      projectsList.appendChild(card);
    });
  };

  document.getElementById('btn-new-variant')?.addEventListener('click', () => {
    syncActiveVariantSnapshot();
    const num = state.variants.length + 1;
    const clone: ColorVariant = {
      id: 'var-' + Date.now(),
      name: `Variante ${num}`,
      zones: { ...state.zones },
      jqColors: [...state.jqColors],
      knittingRow: 1,
    };
    state.variants.push(clone);
    state.activeVariantId = clone.id;
    state.knittingRow = 1;
    renderVariantsBar();
    void saveProjectToDb();
    showToast(`Variante "${clone.name}" creada (ilimitadas y gratis)`);
  });

  document.getElementById('btn-save-project')?.addEventListener('click', async () => {
    if (projectNameInput?.value.trim()) state.projectName = projectNameInput.value.trim();
    await saveProjectToDb();
    await refreshProjectsList();
    showToast('Proyecto guardado localmente en IndexedDB');
  });

  document.getElementById('btn-export-json')?.addEventListener('click', () => {
    const data = buildProjectFromState();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${data.name.replace(/\s+/g, '_').toLowerCase()}_atelier.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Archivo .json exportado');
  });

  const jsonInput = document.getElementById('import-json-input') as HTMLInputElement | null;
  document.getElementById('btn-import-json')?.addEventListener('click', () => jsonInput?.click());
  jsonInput?.addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}')) as SavedProject;
        if (!Array.isArray(parsed.patternGrid)) throw new Error('Formato inválido');
        applyProjectToState(parsed);
        await saveProjectToDb();
        if (projectNameInput) projectNameInput.value = state.projectName;
        syncMeasuresInputs();
        syncZoneInputs();
        updateSweaterMetaUI();
        buildGarmentTypesUI(onUpdate);
        buildPlacementUI(onUpdate);
        buildJacquardSlotsUI(onUpdate);
        updateActiveBrushUI();
        renderVariantsBar();
        onUpdate();
        modal?.classList.add('hidden');
        showToast(`Proyecto importado: ${state.projectName}`);
      } catch {
        showToast('El archivo JSON no es un proyecto válido de Atelier');
      }
    };
    reader.readAsText(file);
    (e.target as HTMLInputElement).value = '';
  });

  document.getElementById('btn-open-projects')?.addEventListener('click', () => {
    if (projectNameInput) projectNameInput.value = state.projectName;
    modal?.classList.remove('hidden');
    void refreshProjectsList();
  });
  document.getElementById('btn-close-projects')?.addEventListener('click', () => modal?.classList.add('hidden'));

  renderVariantsBar();
}
