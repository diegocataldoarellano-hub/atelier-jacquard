import { hexToRgb, labDist, rgbToHex, rgbToLabValues, type RGB } from './color';
import { prepareImageCanvasWithBgRemoval, renderBgPreviewCanvas } from './bgRemoval';
import { invalidateRenderCaches, pushEditorHistory, state } from '../state/store';
import type { DetailBoost, DitherMode, SamplingMode } from '../types/atelier';

const SRGB_TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const v = i / 255;
  SRGB_TO_LIN[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgbByte(lin: number): number {
  const clamped = Math.max(0, Math.min(1, lin));
  const s = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(s * 255)));
}

interface LabRGB extends RGB {
  L: number;
  a: number;
  bVal: number;
}

function toLabRGB(r: number, g: number, b: number): LabRGB {
  const [L, a, bVal] = rgbToLabValues(r, g, b);
  return { r, g, b, L, a, bVal };
}

export function downsampleImageProgressive(
  img: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number },
  targetW: number,
  targetH: number,
  samplingMode: SamplingMode = 'photo'
): Uint8ClampedArray {
  const rawW = Math.max(1, img.naturalWidth || img.width);
  const rawH = Math.max(1, img.naturalHeight || img.height);
  const maxWork = 960;
  const workScale = samplingMode === 'pixel_art' ? 1 : Math.min(1, maxWork / Math.max(rawW, rawH));
  const srcW = Math.max(1, Math.round(rawW * workScale));
  const srcH = Math.max(1, Math.round(rawH * workScale));

  const tmp = document.createElement('canvas');
  tmp.width = srcW;
  tmp.height = srcH;
  const tctx = tmp.getContext('2d')!;
  tctx.imageSmoothingEnabled = samplingMode !== 'pixel_art';
  tctx.imageSmoothingQuality = 'high';
  tctx.drawImage(img, 0, 0, srcW, srcH);
  const srcData = tctx.getImageData(0, 0, srcW, srcH).data;
  const out = new Uint8ClampedArray(targetW * targetH * 4);

  if (samplingMode === 'pixel_art') {
    for (let r = 0; r < targetH; r++) {
      const sy = Math.min(srcH - 1, Math.floor(((r + 0.5) / targetH) * srcH));
      for (let c = 0; c < targetW; c++) {
        const sx = Math.min(srcW - 1, Math.floor(((c + 0.5) / targetW) * srcW));
        const sIdx = (sy * srcW + sx) * 4;
        const dIdx = (r * targetW + c) * 4;
        out[dIdx] = srcData[sIdx];
        out[dIdx + 1] = srcData[sIdx + 1];
        out[dIdx + 2] = srcData[sIdx + 2];
        out[dIdx + 3] = srcData[sIdx + 3];
      }
    }
    return out;
  }

  // Integración exacta por área en luz lineal (sRGB premultiplicado por alfa):
  // conserva tonos piel/rojos vivos y evita halos oscuros en recortes PNG.
  const scaleX = srcW / targetW;
  const scaleY = srcH / targetH;

  for (let r = 0; r < targetH; r++) {
    const y0 = r * scaleY;
    const y1 = Math.min(srcH, (r + 1) * scaleY);
    const pyStart = Math.max(0, Math.floor(y0));
    const pyEnd = Math.min(srcH - 1, Math.ceil(y1) - 1);

    for (let c = 0; c < targetW; c++) {
      const x0 = c * scaleX;
      const x1 = Math.min(srcW, (c + 1) * scaleX);
      const pxStart = Math.max(0, Math.floor(x0));
      const pxEnd = Math.min(srcW - 1, Math.ceil(x1) - 1);

      let linR = 0;
      let linG = 0;
      let linB = 0;
      let alphaW = 0;
      let totalArea = 0;

      for (let py = pyStart; py <= pyEnd; py++) {
        const wy = Math.min(y1, py + 1) - Math.max(y0, py);
        if (wy <= 0) continue;
        for (let px = pxStart; px <= pxEnd; px++) {
          const wx = Math.min(x1, px + 1) - Math.max(x0, px);
          if (wx <= 0) continue;
          const area = wx * wy;
          const sIdx = (py * srcW + px) * 4;
          const af = srcData[sIdx + 3] / 255;
          totalArea += area;
          if (af > 0.02) {
            const w = area * af;
            linR += SRGB_TO_LIN[srcData[sIdx]] * w;
            linG += SRGB_TO_LIN[srcData[sIdx + 1]] * w;
            linB += SRGB_TO_LIN[srcData[sIdx + 2]] * w;
            alphaW += w;
          }
        }
      }

      const dIdx = (r * targetW + c) * 4;
      const coverage = totalArea > 0 ? alphaW / totalArea : 0;
      if (alphaW <= 0 || coverage < 0.42) {
        out[dIdx] = 0;
        out[dIdx + 1] = 0;
        out[dIdx + 2] = 0;
        out[dIdx + 3] = 0;
      } else {
        out[dIdx] = linearToSrgbByte(linR / alphaW);
        out[dIdx + 1] = linearToSrgbByte(linG / alphaW);
        out[dIdx + 2] = linearToSrgbByte(linB / alphaW);
        out[dIdx + 3] = 255;
      }
    }
  }
  return out;
}

// Filtro bilateral preservador de bordes: suaviza ruido de cámara sin borrar ojos ni contornos
function applyBilateralGridSmooth(data: Uint8ClampedArray, cols: number, rows: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  const sigmaColorSq = 36 * 36;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = (r * cols + c) * 4;
      if (data[idx + 3] < 128) continue;
      const cr = data[idx];
      const cg = data[idx + 1];
      const cb = data[idx + 2];

      let wr = 0;
      let wg = 0;
      let wb = 0;
      let wSum = 0;

      for (let dr = -1; dr <= 1; dr++) {
        const nr = r + dr;
        if (nr < 0 || nr >= rows) continue;
        for (let dc = -1; dc <= 1; dc++) {
          const nc = c + dc;
          if (nc < 0 || nc >= cols) continue;
          const nIdx = (nr * cols + nc) * 4;
          if (data[nIdx + 3] < 128) continue;
          const dR = data[nIdx] - cr;
          const dG = data[nIdx + 1] - cg;
          const dB = data[nIdx + 2] - cb;
          const colorDistSq = dR * dR * 0.3 + dG * dG * 0.55 + dB * dB * 0.15;
          const spatialW = dr === 0 && dc === 0 ? 1.0 : dr === 0 || dc === 0 ? 0.65 : 0.4;
          const w = spatialW * Math.exp(-colorDistSq / sigmaColorSq);
          wr += data[nIdx] * w;
          wg += data[nIdx + 1] * w;
          wb += data[nIdx + 2] * w;
          wSum += w;
        }
      }

      if (wSum > 0) {
        out[idx] = Math.round(wr / wSum);
        out[idx + 1] = Math.round(wg / wSum);
        out[idx + 2] = Math.round(wb / wSum);
      }
    }
  }
  return out;
}

export function applyToneAndDetailBoost(
  rawData: Uint8ClampedArray,
  cols: number,
  rows: number,
  level: DetailBoost,
  brightness = 0,
  contrast = 0,
  saturation = 0
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rawData);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

  const brightOffset = (brightness / 100) * 110;
  const contrastMult = Math.max(0.4, 1 + contrast / 100);
  const satMult = Math.max(0, 1 + saturation / 100);

  // 1. Ajuste previo de brillo, contraste y saturación para resaltar el motivo sobre el tejido
  if (brightness !== 0 || contrast !== 0 || saturation !== 0) {
    for (let i = 0; i < out.length; i += 4) {
      if (out[i + 3] < 128) continue;
      let r = (out[i] + brightOffset - 128) * contrastMult + 128;
      let g = (out[i + 1] + brightOffset - 128) * contrastMult + 128;
      let b = (out[i + 2] + brightOffset - 128) * contrastMult + 128;
      if (satMult !== 1) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        r = lum + (r - lum) * satMult;
        g = lum + (g - lum) * satMult;
        b = lum + (b - lum) * satMult;
      }
      out[i] = clamp(r);
      out[i + 1] = clamp(g);
      out[i + 2] = clamp(b);
    }
  }

  if (level === 'off') return out;

  // 2. Realce de nitidez / bordes para que no se pierdan detalles en pocos puntos
  const params = level === 'high' ? { sharp: 0.72, contrast: 1.15 } : { sharp: 0.38, contrast: 1.07 };
  const baseCopy = new Uint8ClampedArray(out);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = (r * cols + c) * 4;
      if (baseCopy[idx + 3] < 128) continue;

      let sr = 0;
      let sg = 0;
      let sb = 0;
      let n = 0;
      const neighbors = [
        [r - 1, c],
        [r + 1, c],
        [r, c - 1],
        [r, c + 1],
      ];
      for (const [nr, nc] of neighbors) {
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
          const nIdx = (nr * cols + nc) * 4;
          if (baseCopy[nIdx + 3] >= 128) {
            sr += baseCopy[nIdx];
            sg += baseCopy[nIdx + 1];
            sb += baseCopy[nIdx + 2];
            n++;
          }
        }
      }

      const baseR = baseCopy[idx];
      const baseG = baseCopy[idx + 1];
      const baseB = baseCopy[idx + 2];
      const ar = n > 0 ? sr / n : baseR;
      const ag = n > 0 ? sg / n : baseG;
      const ab = n > 0 ? sb / n : baseB;

      out[idx] = clamp(128 + (baseR + params.sharp * (baseR - ar) - 128) * params.contrast);
      out[idx + 1] = clamp(128 + (baseG + params.sharp * (baseG - ag) - 128) * params.contrast);
      out[idx + 2] = clamp(128 + (baseB + params.sharp * (baseB - ab) - 128) * params.contrast);
    }
  }
  return out;
}

export function extractDominantColorsLab(pixels: RGB[], k: number): RGB[] {
  if (!pixels.length || k <= 0) return [];

  const binMap = new Map<number, { rSum: number; gSum: number; bSum: number; count: number }>();
  for (let i = 0; i < pixels.length; i++) {
    const p = pixels[i];
    const key = ((p.r >> 2) << 12) | ((p.g >> 2) << 6) | (p.b >> 2);
    const bin = binMap.get(key);
    if (bin) {
      bin.rSum += p.r;
      bin.gSum += p.g;
      bin.bSum += p.b;
      bin.count++;
    } else {
      binMap.set(key, { rSum: p.r, gSum: p.g, bSum: p.b, count: 1 });
    }
  }

  const bins = Array.from(binMap.values()).map((b) => {
    const rr = b.rSum / b.count;
    const gg = b.gSum / b.count;
    const bb = b.bSum / b.count;
    const [L, a, bVal] = rgbToLabValues(rr, gg, bb);
    return { r: rr, g: gg, b: bb, L, a, bVal, count: b.count };
  });

  if (bins.length <= k) {
    return bins.sort((a, b) => b.count - a.count).map((b) => ({ r: b.r, g: b.g, b: b.b }));
  }

  // Sembrado K-Means++ perceptual en espacio CIE Lab
  const centroids: LabRGB[] = [];
  let firstBin = bins[0];
  for (let i = 1; i < bins.length; i++) {
    if (bins[i].count > firstBin.count) firstBin = bins[i];
  }
  const used = new Set([firstBin]);
  centroids.push({ r: firstBin.r, g: firstBin.g, b: firstBin.b, L: firstBin.L, a: firstBin.a, bVal: firstBin.bVal });

  while (centroids.length < k) {
    let bestBin: (typeof bins)[number] | null = null;
    let bestScore = -1;
    for (let i = 0; i < bins.length; i++) {
      const bin = bins[i];
      if (used.has(bin)) continue;
      let minDist = Infinity;
      for (let j = 0; j < centroids.length; j++) {
        const d = labDist(bin.L, bin.a, bin.bVal, centroids[j].L, centroids[j].a, centroids[j].bVal);
        if (d < minDist) minDist = d;
      }
      const score = minDist * minDist * Math.pow(bin.count, 0.25);
      if (score > bestScore) {
        bestScore = score;
        bestBin = bin;
      }
    }
    if (!bestBin || bestScore <= 0) break;
    used.add(bestBin);
    centroids.push({ r: bestBin.r, g: bestBin.g, b: bestBin.b, L: bestBin.L, a: bestBin.a, bVal: bestBin.bVal });
  }

  for (let iter = 0; iter < 12; iter++) {
    const sums = Array.from({ length: centroids.length }, () => ({ r: 0, g: 0, b: 0, w: 0 }));
    for (let i = 0; i < bins.length; i++) {
      const bin = bins[i];
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let j = 0; j < centroids.length; j++) {
        const d = labDist(bin.L, bin.a, bin.bVal, centroids[j].L, centroids[j].a, centroids[j].bVal);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = j;
        }
      }
      sums[bestIdx].r += bin.r * bin.count;
      sums[bestIdx].g += bin.g * bin.count;
      sums[bestIdx].b += bin.b * bin.count;
      sums[bestIdx].w += bin.count;
    }
    for (let j = 0; j < centroids.length; j++) {
      if (sums[j].w > 0) {
        const rr = sums[j].r / sums[j].w;
        const gg = sums[j].g / sums[j].w;
        const bb = sums[j].b / sums[j].w;
        centroids[j] = toLabRGB(rr, gg, bb);
      }
    }
  }
  return centroids.map((c) => ({ r: c.r, g: c.g, b: c.b }));
}

export function buildQuantizedGridLab(
  pixels: RGB[],
  alphaMask: boolean[],
  cols: number,
  rows: number,
  paletteRgb: RGB[],
  ditherMode: DitherMode,
  skipSlotZero: boolean
): number[][] {
  const startIdx = skipSlotZero && paletteRgb.length > 1 ? 1 : 0;
  const strength = ditherMode === 'dither_full' ? 0.92 : ditherMode === 'dither_soft' ? 0.5 : 0;
  const work = pixels.map((p) => ({ r: p.r, g: p.g, b: p.b }));
  const paletteLab = paletteRgb.map((p) => toLabRGB(p.r, p.g, p.b));
  const grid = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

  const clampCh = (v: number) => Math.max(0, Math.min(255, v));
  const diffuse = (nr: number, nc: number, er: number, eg: number, eb: number, weight: number) => {
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) return;
    const nIdx = nr * cols + nc;
    if (alphaMask[nIdx]) return;
    work[nIdx].r = clampCh(work[nIdx].r + er * weight);
    work[nIdx].g = clampCh(work[nIdx].g + eg * weight);
    work[nIdx].b = clampCh(work[nIdx].b + eb * weight);
  };

  for (let r = 0; r < rows; r++) {
    const leftToRight = r % 2 === 0;
    const dir = leftToRight ? 1 : -1;
    const startC = leftToRight ? 0 : cols - 1;
    const endC = leftToRight ? cols : -1;

    for (let c = startC; c !== endC; c += dir) {
      const idx = r * cols + c;
      if (alphaMask[idx]) {
        grid[r][c] = 0;
        continue;
      }
      const p = work[idx];
      const [L, a, bVal] = rgbToLabValues(p.r, p.g, p.b);
      let bestIdx = startIdx;
      let bestDist = Infinity;
      for (let j = startIdx; j < paletteLab.length; j++) {
        const d = labDist(L, a, bVal, paletteLab[j].L, paletteLab[j].a, paletteLab[j].bVal);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = j;
        }
      }
      grid[r][c] = bestIdx;

      if (strength > 0) {
        const chosen = paletteRgb[bestIdx];
        const maxE = 46;
        const er = Math.max(-maxE, Math.min(maxE, (p.r - chosen.r) * strength));
        const eg = Math.max(-maxE, Math.min(maxE, (p.g - chosen.g) * strength));
        const eb = Math.max(-maxE, Math.min(maxE, (p.b - chosen.b) * strength));
        diffuse(r, c + dir, er, eg, eb, 7 / 16);
        diffuse(r + 1, c - dir, er, eg, eb, 3 / 16);
        diffuse(r + 1, c, er, eg, eb, 5 / 16);
        diffuse(r + 1, c + dir, er, eg, eb, 1 / 16);
      }
    }
  }
  return grid;
}

// Absorbe motas aisladas de 1 punto para lograr un tejido limpio sin hebras imposibles
function despeckleGrid(grid: number[][], rows: number, cols: number, protectZero: boolean) {
  const copy = grid.map((r) => r.slice());
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cur = copy[r][c];
      if (protectZero && cur === 0) continue;
      const nb: number[] = [];
      if (r > 0) nb.push(copy[r - 1][c]);
      if (r < rows - 1) nb.push(copy[r + 1][c]);
      if (c > 0) nb.push(copy[r][c - 1]);
      if (c < cols - 1) nb.push(copy[r][c + 1]);
      if (nb.includes(cur)) continue;
      const counts = new Map<number, number>();
      for (const n of nb) {
        if (protectZero && n === 0) continue;
        counts.set(n, (counts.get(n) || 0) + 1);
      }
      let bestVal = cur;
      let bestCnt = 0;
      counts.forEach((cnt, val) => {
        if (cnt > bestCnt) {
          bestCnt = cnt;
          bestVal = val;
        }
      });
      if (bestCnt >= 2) grid[r][c] = bestVal;
    }
  }
}

// Limita a un máximo de N colores por fila (ej. 2 o 3 colores para Fair Isle real)
function enforceMaxColorsPerRow(
  grid: number[][],
  rows: number,
  cols: number,
  maxColorsPerRow: number,
  paletteRgb: RGB[],
  hasTransparency: boolean
) {
  if (maxColorsPerRow <= 0 || paletteRgb.length <= maxColorsPerRow) return;
  const palLab = paletteRgb.map((p) => toLabRGB(p.r, p.g, p.b));

  for (let r = 0; r < rows; r++) {
    const freq = new Map<number, number>();
    for (let c = 0; c < cols; c++) {
      const v = grid[r][c];
      if (hasTransparency && v === 0) continue;
      freq.set(v, (freq.get(v) || 0) + 1);
    }
    if (freq.size <= maxColorsPerRow) continue;

    const kept = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxColorsPerRow)
      .map(([idx]) => idx);

    for (let c = 0; c < cols; c++) {
      const v = grid[r][c];
      if (hasTransparency && v === 0) continue;
      if (kept.includes(v)) continue;
      const src = palLab[v];
      let bestSlot = kept[0];
      let bestD = Infinity;
      for (const k of kept) {
        const dst = palLab[k];
        const d = labDist(src.L, src.a, src.bVal, dst.L, dst.a, dst.bVal);
        if (d < bestD) {
          bestD = d;
          bestSlot = k;
        }
      }
      grid[r][c] = bestSlot;
    }
  }
}

export interface ProcessImageOutcome {
  ok: boolean;
  emptyError?: boolean;
  errorMsg?: string;
  detectedHex: string | null;
  removedPct: number;
  cropped: boolean;
  usedColors: number;
  cols: number;
  rows: number;
  modeLabel: string;
  hasTransparency: boolean;
  syncedBodyHex?: string;
  sourceCanvas?: HTMLCanvasElement;
}

export function processUploadedImageToGrid(): ProcessImageOutcome {
  const img = state.uploadedImage;
  if (!img) {
    return {
      ok: false,
      errorMsg: 'No hay imagen cargada',
      detectedHex: null,
      removedPct: 0,
      cropped: false,
      usedColors: 0,
      cols: state.patternCols,
      rows: state.patternRows,
      modeLabel: '',
      hasTransparency: false,
    };
  }

  const prepared = prepareImageCanvasWithBgRemoval(img);
  renderBgPreviewCanvas();

  if (prepared.emptyError) {
    return {
      ok: false,
      emptyError: true,
      errorMsg: 'La tolerancia borró toda la imagen. Baja la tolerancia o sube Protección del objeto.',
      detectedHex: prepared.detectedHex,
      removedPct: prepared.removedPct,
      cropped: prepared.cropped,
      usedColors: 0,
      cols: state.patternCols,
      rows: state.patternRows,
      modeLabel: '',
      hasTransparency: false,
    };
  }

  const sourceCanvas = prepared.canvas;
  const cols = Math.max(8, Math.min(96, Number(state.imgTargetCols) || 48));
  const stitchRatio = Math.max(0.75, Math.min(1.6, state.measurements.rowsPer10 / Math.max(4, state.measurements.stsPer10)));
  const aspect = sourceCanvas.height / Math.max(1, sourceCanvas.width);
  const rows = Math.max(8, Math.min(112, Math.round(cols * aspect * stitchRatio)));
  const isExactMode = state.imgColorCount === 'exact';
  const k = isExactMode ? 0 : Math.max(2, Number(state.imgColorCount) || 16);

  const rawData = downsampleImageProgressive(sourceCanvas, cols, rows, state.imgSamplingMode);
  const smoothed =
    state.imgBilateralSmooth && state.imgSamplingMode !== 'pixel_art'
      ? applyBilateralGridSmooth(rawData, cols, rows)
      : rawData;
  const boosted = applyToneAndDetailBoost(
    smoothed,
    cols,
    rows,
    state.imgDetailBoost,
    state.imgBrightness,
    state.imgContrast,
    state.imgSaturation
  );

  const pixels: RGB[] = [];
  const alphaMask: boolean[] = [];
  const opaquePixels: RGB[] = [];
  let hasTransparency = false;

  for (let i = 0; i < boosted.length; i += 4) {
    const isTransparent = boosted[i + 3] < 128;
    alphaMask.push(isTransparent);
    const p: RGB = { r: boosted[i], g: boosted[i + 1], b: boosted[i + 2] };
    pixels.push(p);
    if (isTransparent) hasTransparency = true;
    else opaquePixels.push(p);
  }

  if (opaquePixels.length === 0) {
    return {
      ok: false,
      errorMsg: 'La imagen seleccionada está completamente vacía',
      detectedHex: prepared.detectedHex,
      removedPct: prepared.removedPct,
      cropped: prepared.cropped,
      usedColors: 0,
      cols,
      rows,
      modeLabel: '',
      hasTransparency: true,
    };
  }

  const cornerIndices = [0, cols - 1, (rows - 1) * cols, rows * cols - 1];
  const opaqueCorners = cornerIndices.filter((i) => !alphaMask[i]).map((i) => pixels[i]);
  const avgCorner: RGB =
    opaqueCorners.length > 0
      ? {
          r: opaqueCorners.reduce((a, p) => a + p.r, 0) / opaqueCorners.length,
          g: opaqueCorners.reduce((a, p) => a + p.g, 0) / opaqueCorners.length,
          b: opaqueCorners.reduce((a, p) => a + p.b, 0) / opaqueCorners.length,
        }
      : opaquePixels[0];
  const avgCornerLab = toLabRGB(avgCorner.r, avgCorner.g, avgCorner.b);

  let paletteRgb: RGB[] = [];
  let grid: number[][] = [];
  const bodyRgb = hexToRgb(state.zones.body);

  if (isExactMode && state.imgColorMode === 'extract') {
    const hexToSlot = new Map<string, number>();
    const bgHex = hasTransparency ? state.zones.body.toUpperCase() : rgbToHex(avgCorner.r, avgCorner.g, avgCorner.b);
    if (!hasTransparency) hexToSlot.set(bgHex, 0);
    paletteRgb.push(hexToRgb(bgHex));

    grid = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (alphaMask[i]) {
          grid[r][c] = 0;
          continue;
        }
        const p = pixels[i];
        const hex = rgbToHex(p.r, p.g, p.b);
        let slot = hexToSlot.get(hex);
        if (slot === undefined) {
          slot = paletteRgb.length;
          hexToSlot.set(hex, slot);
          paletteRgb.push({ r: p.r, g: p.g, b: p.b });
        }
        grid[r][c] = slot;
      }
    }
    state.jqColors = paletteRgb.map((c) => rgbToHex(c.r, c.g, c.b));
  } else if (state.imgColorMode === 'extract') {
    if (hasTransparency) {
      const artPalette = extractDominantColorsLab(opaquePixels, Math.max(1, k - 1));
      paletteRgb = [bodyRgb, ...artPalette];
    } else {
      paletteRgb = extractDominantColorsLab(opaquePixels, k);
      let bgIdx = 0;
      let bgDist = Infinity;
      paletteRgb.forEach((c, idx) => {
        const cl = toLabRGB(c.r, c.g, c.b);
        const d = labDist(cl.L, cl.a, cl.bVal, avgCornerLab.L, avgCornerLab.a, avgCornerLab.bVal);
        if (d < bgDist) {
          bgDist = d;
          bgIdx = idx;
        }
      });
      if (bgIdx !== 0) {
        const tmp = paletteRgb[0];
        paletteRgb[0] = paletteRgb[bgIdx];
        paletteRgb[bgIdx] = tmp;
      }
    }
    state.jqColors = paletteRgb.map((c) => rgbToHex(c.r, c.g, c.b));
    grid = buildQuantizedGridLab(pixels, alphaMask, cols, rows, paletteRgb, state.imgDitherMode, hasTransparency);
  } else {
    const limit = isExactMode ? state.jqColors.length : Math.min(k, state.jqColors.length);
    paletteRgb = state.jqColors.slice(0, Math.max(1, limit)).map(hexToRgb);
    grid = buildQuantizedGridLab(pixels, alphaMask, cols, rows, paletteRgb, state.imgDitherMode, hasTransparency);
  }

  // Opcional: limitar colores por fila para Fair Isle limpio + limpiar motas sueltas de 1 punto
  if (state.imgMaxColorsPerRow > 0) {
    enforceMaxColorsPerRow(grid, rows, cols, state.imgMaxColorsPerRow, paletteRgb, hasTransparency);
  }
  if (state.imgDespeckle && !isExactMode) {
    despeckleGrid(grid, rows, cols, hasTransparency);
  }

  let syncedBodyHex: string | undefined;
  if (state.imgColorMode === 'extract' && state.syncJacquardBg && !hasTransparency) {
    state.zones.body = state.jqColors[0];
    if (state.sleevesSameAsBody) state.zones.sleeves = state.zones.body;
    syncedBodyHex = state.zones.body;
  }

  // CRITICAL FIX: solo oculta el color 0 sobre la prenda cuando existe transparencia real!
  state.hasCutoutBg = hasTransparency;
  state.motifPos.transparentBg = hasTransparency;

  if (state.activeJqSlot >= state.jqColors.length) state.activeJqSlot = 0;
  state.activeBrushHex = state.jqColors[state.activeJqSlot] || state.zones.body;
  state.activeTemplateId = 'custom_image';
  state.patternRows = rows;
  state.patternCols = cols;
  state.patternGrid = grid;
  state.symbolGrid = Array.from({ length: rows }, () => Array<string | null>(cols).fill(null));
  state.selectionRect = null;
  state.editorHistory = [];
  state.editorRedo = [];
  invalidateRenderCaches(false, true);
  pushEditorHistory();

  const usedSet = new Set<number>();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (hasTransparency && grid[r][c] === 0) continue;
      usedSet.add(grid[r][c]);
    }
  }

  const modeLabel =
    isExactMode && state.imgColorMode === 'extract'
      ? 'Foto Real Exacta'
      : state.imgDitherMode === 'sharp'
        ? 'Bloques planos'
        : state.imgDitherMode === 'dither_soft'
          ? 'Difuminado suave'
          : 'Tramado máximo';

  return {
    ok: true,
    detectedHex: prepared.detectedHex,
    removedPct: prepared.removedPct,
    cropped: prepared.cropped,
    usedColors: usedSet.size,
    cols,
    rows,
    modeLabel,
    hasTransparency,
    syncedBodyHex,
    sourceCanvas,
  };
}
