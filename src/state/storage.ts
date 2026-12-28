import { state, syncActiveVariantSnapshot, invalidateRenderCaches } from './store';
import type { SavedProject, SwatchEntry } from '../types/atelier';

const DB_NAME = 'atelier_jacquard_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_SWATCHES = 'swatches';
const RULER_KEY = 'atelier_ruler_px_per_cm_v1';
const LAST_PROJECT_KEY = 'atelier_last_project_id_v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SWATCHES)) {
        db.createObjectStore(STORE_SWATCHES, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function buildProjectFromState(): SavedProject {
  syncActiveVariantSnapshot();
  return {
    id: state.projectId,
    name: state.projectName,
    updatedAt: Date.now(),
    sweaterType: state.sweaterType,
    garmentCategory: state.garmentCategory,
    placement: state.placement,
    gauge: state.gauge,
    patternRows: state.patternRows,
    patternCols: state.patternCols,
    patternGrid: state.patternGrid.map((r) => r.slice()),
    symbolGrid: state.symbolGrid.map((r) => r.slice()),
    trimTemplateId: state.trimTemplateId,
    hasCutoutBg: state.hasCutoutBg,
    measurements: { ...state.measurements },
    motifPos: { ...state.motifPos },
    variants: state.variants.map((v) => ({
      ...v,
      zones: { ...v.zones },
      jqColors: [...v.jqColors],
    })),
    activeVariantId: state.activeVariantId,
  };
}

export function applyProjectToState(proj: SavedProject) {
  state.projectId = proj.id || 'proj-' + Date.now();
  state.projectName = proj.name || 'Proyecto sin título';
  state.sweaterType = proj.sweaterType || 'crewneck';
  state.garmentCategory = proj.garmentCategory || 'sweaters';
  state.placement = proj.placement || 'yoke';
  state.gauge = proj.gauge || 'medium';
  state.patternRows = proj.patternRows || 16;
  state.patternCols = proj.patternCols || 16;
  state.patternGrid = proj.patternGrid.map((r) => r.slice());
  state.symbolGrid =
    proj.symbolGrid?.length === state.patternRows
      ? proj.symbolGrid.map((r) => r.slice())
      : Array.from({ length: state.patternRows }, () => Array<string | null>(state.patternCols).fill(null));
  state.trimTemplateId = proj.trimTemplateId ?? null;
  state.hasCutoutBg = Boolean(proj.hasCutoutBg);
  state.measurements = { ...proj.measurements };
  state.motifPos = { ...proj.motifPos };
  state.variants = proj.variants?.length ? proj.variants : state.variants;
  state.activeVariantId = proj.activeVariantId || state.variants[0].id;

  const activeVar = state.variants.find((v) => v.id === state.activeVariantId) || state.variants[0];
  state.zones = { ...activeVar.zones };
  state.jqColors = [...activeVar.jqColors];
  state.knittingRow = activeVar.knittingRow || 1;
  state.activeJqSlot = Math.min(state.activeJqSlot, state.jqColors.length - 1);
  state.activeBrushHex = state.jqColors[state.activeJqSlot] || state.zones.body;
  state.activeTemplateId = 'custom_project';
  state.selectionRect = null;
  invalidateRenderCaches(true, true);
}

export async function saveProjectToDb(proj?: SavedProject): Promise<void> {
  const data = proj || buildProjectFromState();
  try {
    localStorage.setItem(LAST_PROJECT_KEY, data.id);
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(data);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      localStorage.setItem(`atelier_proj_${data.id}`, JSON.stringify(data));
    } catch {
      // ignore quota errors
    }
  }
}

export async function listProjectsFromDb(): Promise<SavedProject[]> {
  try {
    const db = await openDb();
    const list = await new Promise<SavedProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => resolve((req.result as SavedProject[]) || []);
      req.onerror = () => reject(req.error);
    });
    return list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.removeItem(`atelier_proj_${id}`);
  }
}

export async function saveSwatchToDb(swatch: SwatchEntry): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SWATCHES, 'readwrite');
      tx.objectStore(STORE_SWATCHES).put(swatch);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function listSwatchesFromDb(): Promise<SwatchEntry[]> {
  try {
    const db = await openDb();
    const list = await new Promise<SwatchEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SWATCHES, 'readonly');
      const req = tx.objectStore(STORE_SWATCHES).getAll();
      req.onsuccess = () => resolve((req.result as SwatchEntry[]) || []);
      req.onerror = () => reject(req.error);
    });
    return list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  } catch {
    return [];
  }
}

export async function deleteSwatchFromDb(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SWATCHES, 'readwrite');
      tx.objectStore(STORE_SWATCHES).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export function loadRulerCalibration(): number {
  const raw = localStorage.getItem(RULER_KEY);
  const parsed = raw ? parseFloat(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 15 && parsed < 180 ? parsed : 37.8;
}

export function saveRulerCalibration(pxPerCm: number) {
  state.rulerPxPerCm = pxPerCm;
  localStorage.setItem(RULER_KEY, String(pxPerCm));
}

export async function restoreLastProjectIfAny(): Promise<boolean> {
  const lastId = localStorage.getItem(LAST_PROJECT_KEY);
  if (!lastId) return false;
  const projects = await listProjectsFromDb();
  const found = projects.find((p) => p.id === lastId);
  if (found && found.patternGrid?.length) {
    applyProjectToState(found);
    return true;
  }
  return false;
}
