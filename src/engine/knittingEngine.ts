import { GAUGE_SPECS } from '../data/sweaters';
import { state } from '../state/store';
import type { KnitDirection } from '../types/atelier';

export interface FloatSpan {
  startCol: number;
  endCol: number;
  length: number;
  colorIdx: number;
}

export interface RowSegment {
  colorIdx: number;
  hex: string;
  count: number;
}

export interface RowInstruction {
  rowNumber: number; // 1 = bottom row
  gridRowIndex: number;
  sideLabel: 'LD' | 'LR'; // Lado Derecho / Lado Revés
  directionLabel: 'Der→Izq' | 'Izq→Der';
  segments: RowSegment[];
  floats: FloatSpan[];
  distinctColors: number;
}

export function findRowFloats(row: number[], threshold = 5): FloatSpan[] {
  const spans: FloatSpan[] = [];
  if (!row.length) return spans;
  let runStart = 0;
  let runVal = row[0] ?? 0;

  for (let c = 1; c <= row.length; c++) {
    const val = c < row.length ? row[c] ?? 0 : -999;
    if (val === runVal) continue;
    const len = c - runStart;
    // Ignora huecos transparentes del recorte y filas lisas de un solo color
    const isTransparentCutout = state.hasCutoutBg && runVal === 0;
    if (len > threshold && !isTransparentCutout && !(runStart === 0 && c === row.length)) {
      spans.push({ startCol: runStart, endCol: c - 1, length: len, colorIdx: runVal });
    }
    runStart = c;
    runVal = val;
  }
  return spans;
}

export function analyzeRowInstruction(rowNumber: number, direction: KnitDirection): RowInstruction {
  const totalRows = state.patternRows || 16;
  const cols = state.patternCols || 16;
  const gridRowIndex = Math.max(0, Math.min(totalRows - 1, totalRows - rowNumber));
  const row = state.patternGrid[gridRowIndex] || new Array<number>(cols).fill(0);

  const isOdd = rowNumber % 2 === 1;
  const readRightToLeft = direction === 'circular' ? true : isOdd;
  const sideLabel: 'LD' | 'LR' = direction === 'circular' ? 'LD' : isOdd ? 'LD' : 'LR';
  const directionLabel: 'Der→Izq' | 'Izq→Der' = readRightToLeft ? 'Der→Izq' : 'Izq→Der';

  const orderedCols = readRightToLeft
    ? Array.from({ length: cols }, (_, i) => cols - 1 - i)
    : Array.from({ length: cols }, (_, i) => i);

  const segments: RowSegment[] = [];
  const used = new Set<number>();

  for (const c of orderedCols) {
    const idx = row[c] ?? 0;
    used.add(idx);
    const hex = state.jqColors[idx] || state.jqColors[0] || state.zones.body;
    const prev = segments[segments.length - 1];
    if (prev && prev.colorIdx === idx) {
      prev.count++;
    } else {
      segments.push({ colorIdx: idx, hex, count: 1 });
    }
  }

  return {
    rowNumber,
    gridRowIndex,
    sideLabel,
    directionLabel,
    segments,
    floats: findRowFloats(row, 5),
    distinctColors: used.size,
  };
}

export function analyzeAllRows(direction: KnitDirection): RowInstruction[] {
  const totalRows = state.patternRows || 16;
  const list: RowInstruction[] = [];
  for (let rowNum = 1; rowNum <= totalRows; rowNum++) {
    list.push(analyzeRowInstruction(rowNum, direction));
  }
  return list;
}

export function suggestKnittingTechnique(): {
  technique: 'Fair Isle / Jacquard' | 'Intarsia' | 'Punto sobre Punto (Duplicate Stitch)';
  reason: string;
  maxColorsPerRow: number;
  floatRowsCount: number;
} {
  let maxColors = 1;
  let floatRows = 0;

  for (let r = 0; r < state.patternRows; r++) {
    const row = state.patternGrid[r] || [];
    const set = new Set<number>();
    row.forEach((v) => set.add(v ?? 0));
    if (set.size > maxColors) maxColors = set.size;
    if (findRowFloats(row, 5).length > 0) floatRows++;
  }

  if (state.placement === 'big_center' && maxColors >= 5) {
    return {
      technique: 'Intarsia',
      reason: `Hasta ${maxColors} colores por fila en motivo localizado: usar ovillos/mariposas independientes evita hebras largas por detrás.`,
      maxColorsPerRow: maxColors,
      floatRowsCount: floatRows,
    };
  }
  if (state.placement === 'big_center' && state.patternCols <= 20) {
    return {
      technique: 'Punto sobre Punto (Duplicate Stitch)',
      reason: 'Motivo compacto ideal para tejer el frente liso y bordar encima con aguja lanera sin alterar la tensión.',
      maxColorsPerRow: maxColors,
      floatRowsCount: floatRows,
    };
  }
  return {
    technique: 'Fair Isle / Jacquard',
    reason:
      maxColors <= 3
        ? `Máximo ${maxColors} colores por fila: ideal para Jacquard fluido atrapando hebras en ${floatRows} filas.`
        : `Hasta ${maxColors} colores por fila: combina Fair Isle con técnica Ladderback Jacquard o atrapa hebras cada 4-5 puntos.`,
    maxColorsPerRow: maxColors,
    floatRowsCount: floatRows,
  };
}

export interface YarnConsumptionEntry {
  hex: string;
  percent: number;
  grams: number;
  meters: number;
  balls: number;
}

export function computeYarnProportionsAndWeights(): {
  totalGrams: number;
  totalMeters: number;
  entries: YarnConsumptionEntry[];
} {
  const weights = new Map<string, number>();
  const addWeight = (hex: string | undefined, amt: number) => {
    if (!hex || amt <= 0) return;
    const key = hex.toUpperCase();
    weights.set(key, (weights.get(key) || 0) + amt);
  };

  const isAccessory = ['beanie', 'mittens', 'socks'].includes(state.sweaterType);
  const hasSleeves = !isAccessory && state.sweaterType !== 'vest' && state.sweaterType !== 'poncho';
  const sleeveHex = state.sleevesSameAsBody ? state.zones.body : state.zones.sleeves;
  const p = state.placement;

  let jqShare = 0;
  if (p === 'none') jqShare = 0;
  else if (p === 'allover') jqShare = 0.88;
  else if (p === 'argyle_front') jqShare = hasSleeves ? 0.56 : 0.86;
  else if (p === 'upper_half' || p === 'lower_half') jqShare = 0.44;
  else if (p === 'yoke' || p === 'triple_band') jqShare = 0.34;
  else if (p === 'combo') jqShare = 0.38;
  else if (p === 'double_band' || p === 'sleeves_only') jqShare = 0.28;
  else if (p === 'chest_band' || p === 'shoulders_cap' || p === 'vertical_panels' || p === 'diagonal_sash') jqShare = 0.22;
  else if (p === 'hem_cuffs' || p === 'center_stripe') jqShare = 0.18;
  else if (p === 'big_center') {
    const swArea = Math.max(100, state.measurements.widthCm * state.measurements.lengthCm * 2);
    const mw = state.lastMotifRect ? state.lastMotifRect.widthCm : 14;
    const mh = state.lastMotifRect ? state.lastMotifRect.heightCm : 14;
    let fillRatio = 1;
    if (state.hasCutoutBg && state.motifPos.transparentBg && state.patternGrid.length > 0) {
      let fg = 0;
      let tot = 0;
      for (let r = 0; r < state.patternRows; r++) {
        const row = state.patternGrid[r];
        if (!row) continue;
        for (let c = 0; c < state.patternCols; c++) {
          tot++;
          if ((row[c] ?? 0) !== 0) fg++;
        }
      }
      if (tot > 0) fillRatio = fg / tot;
    }
    jqShare = Math.min(0.45, Math.max(0.02, (mw * mh * fillRatio) / swArea));
  }

  const ribShare = state.sweaterType === 'poncho' ? 0.06 : 0.12;
  const remaining = Math.max(0, 1 - jqShare - ribShare);
  const bodyShare = hasSleeves ? remaining * 0.62 : remaining;
  const sleeveShare = hasSleeves ? remaining * 0.38 : 0;

  addWeight(state.zones.body, bodyShare);
  if (hasSleeves) addWeight(sleeveHex, sleeveShare);
  addWeight(state.zones.rib, ribShare);

  if (jqShare > 0 && state.patternGrid.length > 0) {
    const counts = new Map<number, number>();
    let total = 0;
    for (let r = 0; r < state.patternRows; r++) {
      const row = state.patternGrid[r];
      if (!row) continue;
      for (let c = 0; c < state.patternCols; c++) {
        const idx = row[c] ?? 0;
        if (p === 'big_center' && state.hasCutoutBg && state.motifPos.transparentBg && idx === 0) continue;
        counts.set(idx, (counts.get(idx) || 0) + 1);
        total++;
      }
    }
    if (total > 0) {
      counts.forEach((cnt, idx) => {
        if (cnt > 0 && state.jqColors[idx]) {
          addWeight(state.jqColors[idx], jqShare * (cnt / total));
        }
      });
    }
  }

  // Estimación realista en gramos según superficie, modelo y grosor de lana
  const spec = GAUGE_SPECS[state.gauge] || GAUGE_SPECS.medium;
  const areaRef = 52 * 65;
  const areaScale = (state.measurements.widthCm * state.measurements.lengthCm) / areaRef;
  let baseGrams = 520;
  if (state.sweaterType === 'beanie') baseGrams = 85;
  else if (state.sweaterType === 'mittens') baseGrams = 95;
  else if (state.sweaterType === 'socks') baseGrams = 110;
  else if (state.sweaterType === 'vest') baseGrams = 340 * areaScale;
  else if (state.sweaterType === 'bolero' || state.sweaterType === 'cropped') baseGrams = 360 * areaScale;
  else if (state.sweaterType === 'tunic' || state.sweaterType === 'poncho') baseGrams = 680 * areaScale;
  else baseGrams = 540 * areaScale;

  const gaugeMultiplier = state.gauge === 'fine' ? 0.78 : state.gauge === 'chunky' ? 1.32 : 1.0;
  const totalGrams = Math.max(50, Math.round(baseGrams * gaugeMultiplier));
  const totalMeters = Math.round((totalGrams / 100) * spec.metersPer100g);
  const ballW = Math.max(25, state.ballWeightGrams || 100);

  const sorted = Array.from(weights.entries())
    .filter(([, w]) => w > 0.0005)
    .sort((a, b) => b[1] - a[1]);
  const sum = sorted.reduce((acc, [, w]) => acc + w, 0) || 1;

  const entries: YarnConsumptionEntry[] = sorted.map(([hex, w]) => {
    const ratio = w / sum;
    const grams = Math.max(5, Math.round(totalGrams * ratio));
    const meters = Math.round((grams / 100) * spec.metersPer100g);
    const balls = Math.max(1, Math.ceil(grams / ballW));
    return {
      hex,
      percent: ratio * 100,
      grams,
      meters,
      balls,
    };
  });

  return { totalGrams, totalMeters, entries };
}

let wakeLockSentinel: WakeLockSentinel | null = null;

export async function toggleScreenWakeLock(enable: boolean): Promise<boolean> {
  try {
    if (!enable) {
      if (wakeLockSentinel) {
        await wakeLockSentinel.release();
        wakeLockSentinel = null;
      }
      state.wakeLockActive = false;
      return false;
    }
    if ('wakeLock' in navigator && (navigator as any).wakeLock?.request) {
      wakeLockSentinel = await (navigator as any).wakeLock.request('screen');
      state.wakeLockActive = true;
      wakeLockSentinel?.addEventListener('release', () => {
        state.wakeLockActive = false;
      });
      return true;
    }
  } catch {
    // Ignora si el navegador bloquea WakeLock sin interacción
  }
  state.wakeLockActive = false;
  return false;
}
