import { hexToRgb, labDist, rgbToHex, rgbToLabValues } from './color';
import { state } from '../state/store';
import type { ImageAnalysisData } from '../types/atelier';

interface LabSample {
  L: number;
  A: number;
  B: number;
  r: number;
  g: number;
  b: number;
  w: number;
}

export function buildAnalysisCanvas(img: HTMLImageElement, maxSide = 400): HTMLCanvasElement {
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  const scale = Math.min(1, maxSide / Math.max(1, nw, nh));
  const tw = Math.max(1, Math.round(nw * scale));
  const th = Math.max(1, Math.round(nh * scale));

  let src: CanvasImageSource = img;
  let curW = nw;
  let curH = nh;
  while (curW * 0.5 > tw && curH * 0.5 > th) {
    const nextW = Math.max(tw, Math.round(curW * 0.5));
    const nextH = Math.max(th, Math.round(curH * 0.5));
    const step = document.createElement('canvas');
    step.width = nextW;
    step.height = nextH;
    const sctx = step.getContext('2d')!;
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(src, 0, 0, nextW, nextH);
    src = step;
    curW = nextW;
    curH = nextH;
  }

  const out = document.createElement('canvas');
  out.width = tw;
  out.height = th;
  const octx = out.getContext('2d')!;
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.clearRect(0, 0, tw, th);
  octx.drawImage(src, 0, 0, tw, th);
  return out;
}

export function buildImageAnalysis(baseCanvas: HTMLCanvasElement): ImageAnalysisData {
  const w = baseCanvas.width;
  const h = baseCanvas.height;
  const total = w * h;
  const ctx = baseCanvas.getContext('2d')!;
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = new Uint8ClampedArray(imgData.data);

  const L = new Float32Array(total);
  const A = new Float32Array(total);
  const B = new Float32Array(total);
  const baseAlpha = new Uint8Array(total);

  for (let i = 0; i < total; i++) {
    const off = i * 4;
    if (data[off + 3] < 128) {
      baseAlpha[i] = 1;
      continue;
    }
    const lab = rgbToLabValues(data[off], data[off + 1], data[off + 2]);
    L[i] = lab[0];
    A[i] = lab[1];
    B[i] = lab[2];
  }

  const edgeMag = new Float32Array(total);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (baseAlpha[i]) continue;
      const i00 = i - w - 1;
      const i01 = i - w;
      const i02 = i - w + 1;
      const i10 = i - 1;
      const i12 = i + 1;
      const i20 = i + w - 1;
      const i21 = i + w;
      const i22 = i + w + 1;

      const gxL = -L[i00] + L[i02] - 2 * L[i10] + 2 * L[i12] - L[i20] + L[i22];
      const gyL = -L[i00] - 2 * L[i01] - L[i02] + L[i20] + 2 * L[i21] + L[i22];
      const gxA = -A[i00] + A[i02] - 2 * A[i10] + 2 * A[i12] - A[i20] + A[i22];
      const gyA = -A[i00] - 2 * A[i01] - A[i02] + A[i20] + 2 * A[i21] + A[i22];
      const gxB = -B[i00] + B[i02] - 2 * B[i10] + 2 * B[i12] - B[i20] + B[i22];
      const gyB = -B[i00] - 2 * B[i01] - B[i02] + B[i20] + 2 * B[i21] + B[i22];

      const gL = Math.sqrt(gxL * gxL + gyL * gyL) * 0.25;
      const gA = Math.sqrt(gxA * gxA + gyA * gyA) * 0.25;
      const gB = Math.sqrt(gxB * gxB + gyB * gyB) * 0.25;
      edgeMag[i] = Math.sqrt(gL * gL * 0.85 + gA * gA * 1.15 + gB * gB * 1.15);
    }
  }

  return { canvas: baseCanvas, w, h, total, data, L, A, B, baseAlpha, edgeMag };
}

function clusterLabSamples(samples: LabSample[], maxClusters: number, minDist: number) {
  if (!samples.length) return [];
  const binMap = new Map<
    number,
    { LSum: number; ASum: number; BSum: number; rSum: number; gSum: number; bSum: number; w: number }
  >();
  let totalWeight = 0;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const ql = Math.max(0, Math.min(16, Math.round(s.L / 6.5)));
    const qa = Math.max(0, Math.min(32, Math.round((s.A + 128) / 8)));
    const qb = Math.max(0, Math.min(32, Math.round((s.B + 128) / 8)));
    const key = (ql << 12) | (qa << 6) | qb;
    const bin = binMap.get(key);
    if (bin) {
      bin.LSum += s.L * s.w;
      bin.ASum += s.A * s.w;
      bin.BSum += s.B * s.w;
      bin.rSum += s.r * s.w;
      bin.gSum += s.g * s.w;
      bin.bSum += s.b * s.w;
      bin.w += s.w;
    } else {
      binMap.set(key, {
        LSum: s.L * s.w,
        ASum: s.A * s.w,
        BSum: s.B * s.w,
        rSum: s.r * s.w,
        gSum: s.g * s.w,
        bSum: s.b * s.w,
        w: s.w,
      });
    }
    totalWeight += s.w;
  }

  const sorted = Array.from(binMap.values())
    .map((b) => ({
      L: b.LSum / b.w,
      A: b.ASum / b.w,
      B: b.BSum / b.w,
      r: b.rSum / b.w,
      g: b.gSum / b.w,
      b: b.bSum / b.w,
      w: b.w,
      ratio: b.w / Math.max(1, totalWeight),
    }))
    .sort((a, b) => b.w - a.w);

  const clusters = [sorted[0]];
  for (let i = 1; i < sorted.length && clusters.length < maxClusters; i++) {
    const cand = sorted[i];
    if (cand.ratio < 0.06 && clusters.length >= 2) break;
    const distinct = clusters.every((c) => labDist(cand.L, cand.A, cand.B, c.L, c.A, c.B) >= minDist);
    if (distinct) clusters.push(cand);
  }
  return clusters;
}

function detectBorderBackgroundSeeds(analysis: ImageAnalysisData, manualMask: Int8Array | null) {
  const { w, h, data, L, A, B, baseAlpha } = analysis;
  const samples: LabSample[] = [];
  const addSample = (x: number, y: number, weight: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const i = y * w + x;
    if (baseAlpha[i] || (manualMask && manualMask[i] === 1)) return;
    const off = i * 4;
    samples.push({ L: L[i], A: A[i], B: B[i], r: data[off], g: data[off + 1], b: data[off + 2], w: weight });
  };

  const ring = Math.min(2, w, h);
  for (let y = 0; y < ring; y++) {
    for (let x = 0; x < w; x++) addSample(x, y, 1);
  }
  for (let y = ring; y < h; y++) {
    for (let x = 0; x < ring; x++) addSample(x, y, 1);
    for (let x = Math.max(0, w - ring); x < w; x++) addSample(x, y, 1);
  }
  const sideBottomW = Math.max(1, Math.floor(w * 0.22));
  for (let y = Math.max(0, h - ring); y < h; y++) {
    for (let x = 0; x < sideBottomW; x++) addSample(x, y, 1);
    for (let x = Math.max(0, w - sideBottomW); x < w; x++) addSample(x, y, 1);
  }
  const corner = Math.min(6, Math.floor(w * 0.2), Math.floor(h * 0.2));
  for (let dy = 0; dy < corner; dy++) {
    for (let dx = 0; dx < corner; dx++) {
      addSample(dx, dy, 2);
      addSample(w - 1 - dx, dy, 2);
      addSample(dx, h - 1 - dy, 2);
      addSample(w - 1 - dx, h - 1 - dy, 2);
    }
  }

  if (samples.length === 0) return [];
  return clusterLabSamples(samples, 5, 11);
}

function minDistToLabSeeds(
  LVal: number,
  AVal: number,
  BVal: number,
  seeds: { L: number; A: number; B: number }[]
): number {
  let best = Infinity;
  for (let s = 0; s < seeds.length; s++) {
    const sd = seeds[s];
    const d = labDist(LVal, AVal, BVal, sd.L, sd.A, sd.B);
    if (d < best) best = d;
  }
  return best;
}

function detectForegroundSeeds(
  analysis: ImageAnalysisData,
  bgSeeds: { L: number; A: number; B: number }[],
  tolDeltaE: number,
  manualMask: Int8Array | null
) {
  const { w, h, data, L, A, B, baseAlpha, edgeMag } = analysis;
  const manualSamples: LabSample[] = [];
  const autoSamples: LabSample[] = [];
  const cx = w * 0.5;
  const cy = h * 0.5;
  const rx = Math.max(1, w * 0.38);
  const ry = Math.max(1, h * 0.4);
  const stride = Math.max(1, Math.floor(Math.min(w, h) / 72));

  for (let y = 0; y < h; y += stride) {
    for (let x = 0; x < w; x += stride) {
      const i = y * w + x;
      if (baseAlpha[i]) continue;
      const mm = manualMask ? manualMask[i] : 0;
      if (mm === -1) continue;
      const off = i * 4;
      if (mm === 1) {
        manualSamples.push({ L: L[i], A: A[i], B: B[i], r: data[off], g: data[off + 1], b: data[off + 2], w: 3 });
        continue;
      }
      const ex = (x - cx) / rx;
      const ey = (y - cy) / ry;
      if (ex * ex + ey * ey > 1.0) continue;
      const dBg = minDistToLabSeeds(L[i], A[i], B[i], bgSeeds);
      if (dBg > tolDeltaE * 1.15 || (dBg > tolDeltaE * 0.72 && edgeMag[i] > 12)) {
        autoSamples.push({
          L: L[i],
          A: A[i],
          B: B[i],
          r: data[off],
          g: data[off + 1],
          b: data[off + 2],
          w: edgeMag[i] > 12 ? 1.5 : 1,
        });
      }
    }
  }

  if (autoSamples.length < 12 && manualSamples.length === 0) {
    const padX = Math.max(2, Math.floor(w * 0.08));
    const padY = Math.max(2, Math.floor(h * 0.08));
    for (let y = padY; y < h - padY; y += stride) {
      for (let x = padX; x < w - padX; x += stride) {
        const i = y * w + x;
        if (baseAlpha[i] || (manualMask && manualMask[i] === -1)) continue;
        const dBg = minDistToLabSeeds(L[i], A[i], B[i], bgSeeds);
        if (dBg > tolDeltaE * 1.35) {
          const off = i * 4;
          autoSamples.push({ L: L[i], A: A[i], B: B[i], r: data[off], g: data[off + 1], b: data[off + 2], w: 1 });
        }
      }
    }
  }

  const manualClusters = clusterLabSamples(manualSamples, 5, 9);
  const autoClusters = clusterLabSamples(autoSamples, 6, 12);
  const merged = manualClusters.slice();
  for (let i = 0; i < autoClusters.length && merged.length < 8; i++) {
    const cand = autoClusters[i];
    if (merged.every((c) => labDist(cand.L, cand.A, cand.B, c.L, c.A, c.B) >= 10)) {
      merged.push(cand);
    }
  }
  return merged;
}

function computeGeodesicCost(
  seedsMask: Uint8Array,
  barrierMask: Uint8Array,
  extraCost: Float32Array,
  analysis: ImageAnalysisData,
  colorPenaltyScale: number,
  edgePenaltyScale: number
): Float32Array {
  const { w, h, total, L, A, B, baseAlpha, edgeMag } = analysis;
  const cost = new Float32Array(total);
  const INF = 1e8;
  const edgeThresh = 5.5;

  for (let i = 0; i < total; i++) {
    cost[i] = seedsMask[i] ? 0 : INF;
  }

  const relax = (i: number, ni: number, diag: number) => {
    if (baseAlpha[ni] || barrierMask[ni]) return;
    const c0 = cost[ni];
    if (c0 >= INF) return;
    const stepLab = Math.abs(L[i] - L[ni]) * 0.85 + Math.abs(A[i] - A[ni]) + Math.abs(B[i] - B[ni]);
    const smoothStep = stepLab > 3.2 ? (stepLab - 3.2) * colorPenaltyScale : 0;
    const localEdge = Math.max(edgeMag[i], edgeMag[ni]);
    const edgeWall = localEdge > edgeThresh ? (localEdge - edgeThresh) * edgePenaltyScale : 0;
    const extra = extraCost[i] || 0;
    const cand = c0 + (smoothStep + edgeWall + extra) * diag + 0.08;
    if (cand < cost[i]) cost[i] = cand;
  };

  for (let iter = 0; iter < 3; iter++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        if (baseAlpha[i] || seedsMask[i] || barrierMask[i]) continue;
        if (x > 0) relax(i, i - 1, 1.0);
        if (y > 0) {
          relax(i, i - w, 1.0);
          if (x > 0) relax(i, i - w - 1, 1.414);
          if (x < w - 1) relax(i, i - w + 1, 1.414);
        }
      }
    }
    for (let y = h - 1; y >= 0; y--) {
      const row = y * w;
      for (let x = w - 1; x >= 0; x--) {
        const i = row + x;
        if (baseAlpha[i] || seedsMask[i] || barrierMask[i]) continue;
        if (x < w - 1) relax(i, i + 1, 1.0);
        if (y < h - 1) {
          relax(i, i + w, 1.0);
          if (x < w - 1) relax(i, i + w + 1, 1.414);
          if (x > 0) relax(i, i + w - 1, 1.414);
        }
      }
    }
  }
  return cost;
}

export function ensureManualMask(analysis: ImageAnalysisData): Int8Array {
  if (!state.imgBgManualMask || state.imgBgManualMask.length !== analysis.total) {
    state.imgBgManualMask = new Int8Array(analysis.total);
    state.bgMaskHistory = [new Int8Array(analysis.total)];
    state.bgMaskRedo = [];
  }
  return state.imgBgManualMask;
}

export function pushBgMaskHistory() {
  if (!state.imgBgManualMask) return;
  state.bgMaskHistory.push(new Int8Array(state.imgBgManualMask));
  if (state.bgMaskHistory.length > 30) state.bgMaskHistory.shift();
  state.bgMaskRedo = [];
}

export function undoBgMask(): boolean {
  if (state.bgMaskHistory.length <= 1 || !state.imgBgManualMask) return false;
  const popped = state.bgMaskHistory.pop()!;
  state.bgMaskRedo.push(popped);
  const prev = state.bgMaskHistory[state.bgMaskHistory.length - 1];
  state.imgBgManualMask = new Int8Array(prev);
  return true;
}

export function redoBgMask(): boolean {
  if (!state.bgMaskRedo.length) return false;
  const next = state.bgMaskRedo.pop()!;
  state.bgMaskHistory.push(new Int8Array(next));
  state.imgBgManualMask = new Int8Array(next);
  return true;
}

export function detectAutoBackdropProfile(analysis: ImageAnalysisData): {
  hasNativeAlpha: boolean;
  hasUniformBackdrop: boolean;
  borderUniformity: number;
  centerContrast: number;
} {
  const { w, h, total, L, A, B, baseAlpha } = analysis;
  let alphaCount = 0;
  for (let i = 0; i < total; i++) {
    if (baseAlpha[i]) alphaCount++;
  }
  const hasNativeAlpha = alphaCount / Math.max(1, total) >= 0.03;
  if (hasNativeAlpha) {
    return { hasNativeAlpha: true, hasUniformBackdrop: false, borderUniformity: 1, centerContrast: 100 };
  }

  const borderPts: number[] = [];
  for (let x = 0; x < w; x += 2) {
    borderPts.push(x, (h - 1) * w + x);
  }
  for (let y = 2; y < h - 2; y += 2) {
    borderPts.push(y * w, y * w + w - 1);
  }
  if (!borderPts.length) {
    return { hasNativeAlpha: false, hasUniformBackdrop: false, borderUniformity: 0, centerContrast: 0 };
  }

  // Usar la mediana aproximada por clusters del borde para detectar fondo uniforme de estudio
  const borderSeeds = detectBorderBackgroundSeeds(analysis, null);
  const topSeeds = borderSeeds.slice(0, 2);
  let uniformHits = 0;
  for (const idx of borderPts) {
    const d = minDistToLabSeeds(L[idx], A[idx], B[idx], topSeeds);
    if (d <= 12) uniformHits++;
  }
  const borderUniformity = uniformHits / borderPts.length;

  let contrastHits = 0;
  let coreTotal = 0;
  const x0 = Math.floor(w * 0.25);
  const x1 = Math.ceil(w * 0.75);
  const y0 = Math.floor(h * 0.22);
  const y1 = Math.ceil(h * 0.78);
  for (let y = y0; y < y1; y += 3) {
    for (let x = x0; x < x1; x += 3) {
      const idx = y * w + x;
      coreTotal++;
      if (minDistToLabSeeds(L[idx], A[idx], B[idx], topSeeds) > 18) contrastHits++;
    }
  }
  const centerContrast = contrastHits / Math.max(1, coreTotal);
  const hasUniformBackdrop = borderUniformity >= 0.84 && centerContrast >= 0.22;
  return { hasNativeAlpha: false, hasUniformBackdrop, borderUniformity, centerContrast };
}

export function prepareImageCanvasWithBgRemoval(img: HTMLImageElement) {
  if (!state.uploadedAnalysis) {
    const baseCanvas = state.uploadedPreviewCanvas || buildAnalysisCanvas(img, 400);
    state.uploadedPreviewCanvas = baseCanvas;
    state.uploadedAnalysis = buildImageAnalysis(baseCanvas);
  }
  const analysis = state.uploadedAnalysis;
  const { w, h, total, L, A, B, baseAlpha, edgeMag } = analysis;
  const mode = state.imgBgRemoveMode;

  if (mode === 'off') {
    state.lastBgPreviewData = null;
    const hiCanvas = buildAnalysisCanvas(img, 960);
    // Si la imagen original ya tiene fondo transparente PNG, recorta márgenes vacíos para no encoger el motivo
    const hw = hiCanvas.width;
    const hh = hiCanvas.height;
    const hd = hiCanvas.getContext('2d')!.getImageData(0, 0, hw, hh).data;
    let minX = hw;
    let minY = hh;
    let maxX = -1;
    let maxY = -1;
    let transCount = 0;
    for (let y = 0; y < hh; y++) {
      for (let x = 0; x < hw; x++) {
        if (hd[(y * hw + x) * 4 + 3] < 128) {
          transCount++;
        } else {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (transCount > 0 && state.imgBgAutoTrim && maxX >= minX && maxY >= minY) {
      const sx = Math.max(0, minX - 1);
      const sy = Math.max(0, minY - 1);
      const sw = Math.min(hw - sx, maxX - minX + 3);
      const sh = Math.min(hh - sy, maxY - minY + 3);
      if (sw < hw - 2 || sh < hh - 2) {
        const croppedCanvas = document.createElement('canvas');
        croppedCanvas.width = sw;
        croppedCanvas.height = sh;
        croppedCanvas.getContext('2d')!.drawImage(hiCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
        return { canvas: croppedCanvas, removedPct: 0, detectedHex: null as string | null, cropped: true, emptyError: false };
      }
    }
    return { canvas: hiCanvas, removedPct: 0, detectedHex: null as string | null, cropped: false, emptyError: false };
  }

  const manualMask = ensureManualMask(analysis);
  const data = new Uint8ClampedArray(analysis.data);

  const borderSeeds = detectBorderBackgroundSeeds(analysis, manualMask);
  const eraseSamples: LabSample[] = [];
  for (let i = 0; i < total; i++) {
    if (manualMask[i] === -1 && !baseAlpha[i]) {
      const off = i * 4;
      eraseSamples.push({ L: L[i], A: A[i], B: B[i], r: data[off], g: data[off + 1], b: data[off + 2], w: 2 });
    }
  }
  const eraseSeeds = clusterLabSamples(eraseSamples, 4, 9);
  let seeds: { L: number; A: number; B: number; r: number; g: number; b: number; w: number }[] = [];
  if (state.imgBgCustomColor) {
    const cRgb = hexToRgb(state.imgBgCustomColor);
    const cLab = rgbToLabValues(cRgb.r, cRgb.g, cRgb.b);
    seeds = [{ L: cLab[0], A: cLab[1], B: cLab[2], r: cRgb.r, g: cRgb.g, b: cRgb.b, w: 10 }, ...eraseSeeds];
  } else {
    seeds =
      mode === 'color_key'
        ? borderSeeds.length
          ? [borderSeeds[0], ...eraseSeeds]
          : eraseSeeds
        : [...borderSeeds, ...eraseSeeds];
  }

  if (seeds.length === 0) {
    state.lastBgPreviewData = { w, h, mask: new Uint8Array(baseAlpha), cleanData: data };
    return { canvas: analysis.canvas, removedPct: 0, detectedHex: null as string | null, cropped: false, emptyError: false };
  }

  const detectedHex = rgbToHex(seeds[0].r, seeds[0].g, seeds[0].b);
  const tol = Math.max(5, Math.min(75, state.imgBgTolerance || 26));
  const tolDeltaE = tol * 0.95;
  const protect = Math.max(0, Math.min(1, (state.imgBgObjectProtect ?? 60) / 100));

  const mask = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (baseAlpha[i]) mask[i] = 1;
  }

  const dBgArr = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    if (baseAlpha[i]) continue;
    dBgArr[i] = minDistToLabSeeds(L[i], A[i], B[i], seeds);
  }

  if (mode === 'smart_subject') {
    const fgSeeds = detectForegroundSeeds(analysis, seeds, tolDeltaE, manualMask);
    const dFgArr = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      if (baseAlpha[i]) continue;
      dFgArr[i] = fgSeeds.length ? minDistToLabSeeds(L[i], A[i], B[i], fgSeeds) : 999;
    }

    const bgSeedMask = new Uint8Array(total);
    const fgSeedMask = new Uint8Array(total);
    const bgBarrier = new Uint8Array(total);
    const fgBarrier = new Uint8Array(total);
    const bgExtra = new Float32Array(total);
    const fgExtra = new Float32Array(total);

    const seedTol = tolDeltaE * (state.imgBgCustomColor ? 0.95 : 1.15);
    for (let x = 0; x < w; x++) {
      const topI = x;
      const botI = (h - 1) * w + x;
      if (!baseAlpha[topI] && manualMask[topI] !== 1 && dBgArr[topI] <= seedTol) bgSeedMask[topI] = 1;
      if (!baseAlpha[botI] && manualMask[botI] !== 1 && dBgArr[botI] <= seedTol * 0.92) bgSeedMask[botI] = 1;
    }
    for (let y = 1; y < h - 1; y++) {
      const lI = y * w;
      const rI = y * w + (w - 1);
      if (!baseAlpha[lI] && manualMask[lI] !== 1 && dBgArr[lI] <= seedTol) bgSeedMask[lI] = 1;
      if (!baseAlpha[rI] && manualMask[rI] !== 1 && dBgArr[rI] <= seedTol) bgSeedMask[rI] = 1;
    }

    const cx = w * 0.5;
    const cy = h * 0.5;
    const rx = Math.max(1, w * 0.36);
    const ry = Math.max(1, h * 0.38);

    for (let i = 0; i < total; i++) {
      if (baseAlpha[i]) continue;
      const mm = manualMask[i];
      if (mm === -1) {
        bgSeedMask[i] = 1;
        fgBarrier[i] = 1;
        continue;
      }
      if (mm === 1) {
        fgSeedMask[i] = 1;
        bgBarrier[i] = 1;
        continue;
      }

      const x = i % w;
      const y = (i - x) / w;
      const ex = (x - cx) / rx;
      const ey = (y - cy) / ry;
      const inCore = ex * ex + ey * ey <= 1.0;

      if (inCore && (dBgArr[i] > tolDeltaE * 1.18 || (dBgArr[i] > tolDeltaE * 0.78 && edgeMag[i] > 14))) {
        fgSeedMask[i] = 1;
      }

      if (fgSeeds.length && dFgArr[i] < dBgArr[i] * 0.85 && dBgArr[i] > tolDeltaE * 0.45) {
        bgExtra[i] = Math.min(80, (dBgArr[i] - dFgArr[i]) * (0.7 + protect * 1.6));
      }
      if (dBgArr[i] < dFgArr[i] * 0.8 && dBgArr[i] <= tolDeltaE * 0.85) {
        fgExtra[i] = Math.min(80, (dFgArr[i] - dBgArr[i]) * 0.9);
      }
    }

    const edgePenalty = 0.65 + protect * 2.9;
    const bgCost = computeGeodesicCost(bgSeedMask, bgBarrier, bgExtra, analysis, 1.0, edgePenalty);
    const fgCost = computeGeodesicCost(fgSeedMask, fgBarrier, fgExtra, analysis, 1.0, edgePenalty * 0.92);

    const maxBgCost = 18 + tolDeltaE * (1.85 + (1 - protect) * 2.2);
    const bgBias = 1.16 - protect * 0.48;

    for (let i = 0; i < total; i++) {
      if (baseAlpha[i]) continue;
      const mm = manualMask[i];
      if (mm === 1) {
        mask[i] = 0;
        continue;
      }
      if (mm === -1) {
        mask[i] = 1;
        continue;
      }

      const bc = bgCost[i];
      const fc = fgCost[i];
      const dBg = dBgArr[i];
      const dFg = dFgArr[i];

      if (fgSeeds.length && dFg < tolDeltaE * 0.45 && dFg * 1.25 < dBg && bc > 18) {
        mask[i] = 0;
        continue;
      }

      const reachable = bc <= maxBgCost;
      const colorCompatible = dBg <= tolDeltaE * (1.75 - protect * 0.35);
      if (reachable && colorCompatible && (bc < fc * bgBias || (fc >= 1e7 && dBg <= tolDeltaE * 1.12))) {
        mask[i] = 1;
      }
    }
  } else if (mode === 'auto_edges') {
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;
    const edgeStop = 10 + (1 - protect) * 32;
    const stepCap = tolDeltaE * (0.65 - protect * 0.25);

    const trySeed = (i: number) => {
      if (visited[i] || manualMask[i] === 1) return;
      if (mask[i] === 1 || manualMask[i] === -1 || dBgArr[i] <= tolDeltaE * 1.05) {
        visited[i] = 1;
        mask[i] = 1;
        queue[tail++] = i;
      }
    };

    for (let x = 0; x < w; x++) {
      trySeed(x);
      trySeed((h - 1) * w + x);
    }
    for (let y = 1; y < h - 1; y++) {
      trySeed(y * w);
      trySeed(y * w + w - 1);
    }
    for (let i = 0; i < total; i++) {
      if (manualMask[i] === -1) trySeed(i);
    }

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % w;
      const cy = (cur - cx) / w;
      const neighbors = [cx > 0 ? cur - 1 : -1, cx < w - 1 ? cur + 1 : -1, cy > 0 ? cur - w : -1, cy < h - 1 ? cur + w : -1];
      for (let k = 0; k < 4; k++) {
        const ni = neighbors[k];
        if (ni < 0 || visited[ni] || manualMask[ni] === 1) continue;
        if (mask[ni] === 1 || manualMask[ni] === -1) {
          visited[ni] = 1;
          mask[ni] = 1;
          queue[tail++] = ni;
          continue;
        }
        const dStep = labDist(L[cur], A[cur], B[cur], L[ni], A[ni], B[ni]);
        const edgeBlock = Math.max(edgeMag[cur], edgeMag[ni]) > edgeStop;
        if (dBgArr[ni] <= tolDeltaE * 1.02 && (!edgeBlock || dBgArr[ni] <= tolDeltaE * 0.52)) {
          visited[ni] = 1;
          mask[ni] = 1;
          queue[tail++] = ni;
        } else if (!edgeBlock && dStep <= stepCap && dBgArr[ni] <= tolDeltaE * 1.4) {
          visited[ni] = 1;
          mask[ni] = 1;
          queue[tail++] = ni;
        }
      }
    }
  } else if (mode === 'color_key') {
    const edgeGuard = 14 + (1 - protect) * 28;
    for (let i = 0; i < total; i++) {
      if (baseAlpha[i]) continue;
      if (manualMask[i] === 1) {
        mask[i] = 0;
        continue;
      }
      if (manualMask[i] === -1) {
        mask[i] = 1;
        continue;
      }
      const tightFactor = edgeMag[i] > edgeGuard ? 0.68 - protect * 0.25 : 1.0;
      if (dBgArr[i] <= tolDeltaE * tightFactor) {
        mask[i] = 1;
      }
    }
  }

  for (let i = 0; i < total; i++) {
    if (manualMask[i] === 1) mask[i] = 0;
    else if (manualMask[i] === -1) mask[i] = 1;
  }

  const labels = new Int32Array(total);
  const compArea = [0];
  const compProtect = [0];
  const bfsQ = new Int32Array(total);
  let maxArea = 0;
  let maxLabel = 0;

  for (let i = 0; i < total; i++) {
    if (mask[i] === 1 || labels[i] !== 0) continue;
    const label = compArea.length;
    compArea.push(0);
    compProtect.push(0);
    let head = 0;
    let tail = 0;
    labels[i] = label;
    bfsQ[tail++] = i;

    while (head < tail) {
      const cur = bfsQ[head++];
      compArea[label]++;
      if (manualMask[cur] === 1) compProtect[label] = 1;
      const cx = cur % w;
      const cy = (cur - cx) / w;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= w) continue;
          const ni = ny * w + nx;
          if (mask[ni] === 0 && labels[ni] === 0) {
            labels[ni] = label;
            bfsQ[tail++] = ni;
          }
        }
      }
    }
    if (compArea[label] > maxArea) {
      maxArea = compArea[label];
      maxLabel = label;
    }
  }

  if (maxLabel > 0) {
    const minKeep = state.imgBgKeepMainOnly ? Math.max(24, Math.floor(maxArea * 0.055)) : 5;
    for (let i = 0; i < total; i++) {
      const lb = labels[i];
      if (lb === 0 || lb === maxLabel || compProtect[lb]) continue;
      if (compArea[lb] < minKeep) mask[i] = 1;
    }
  }

  let removedCount = 0;
  for (let i = 0; i < total; i++) if (mask[i] === 1) removedCount++;

  if (state.imgBgCleanHalo && removedCount > 0) {
    const rimCopy = new Uint8ClampedArray(data);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (mask[i] === 1 || manualMask[i] === 1) continue;
        const touchesBg =
          (x > 0 && mask[i - 1] === 1) ||
          (x < w - 1 && mask[i + 1] === 1) ||
          (y > 0 && mask[i - w] === 1) ||
          (y < h - 1 && mask[i + w] === 1);
        if (!touchesBg) continue;

        let irSum = 0;
        let igSum = 0;
        let ibSum = 0;
        let iCnt = 0;
        for (let dy = -3; dy <= 3; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -3; dx <= 3; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w || (dx === 0 && dy === 0)) continue;
            const ni = ny * w + nx;
            if (mask[ni] === 1) continue;
            const nTouches =
              (nx > 0 && mask[ni - 1] === 1) ||
              (nx < w - 1 && mask[ni + 1] === 1) ||
              (ny > 0 && mask[ni - w] === 1) ||
              (ny < h - 1 && mask[ni + w] === 1);
            if (!nTouches) {
              const nOff = ni * 4;
              irSum += rimCopy[nOff];
              igSum += rimCopy[nOff + 1];
              ibSum += rimCopy[nOff + 2];
              iCnt++;
            }
          }
        }
        if (iCnt === 0) continue;

        const ir = irSum / iCnt;
        const ig = igSum / iCnt;
        const ib = ibSum / iCnt;
        const off = i * 4;
        const pr = rimCopy[off];
        const pg = rimCopy[off + 1];
        const pb = rimCopy[off + 2];

        let bestBg = seeds[0];
        let bestBgD = Infinity;
        for (let s = 0; s < seeds.length; s++) {
          const d = (pr - seeds[s].r) ** 2 + (pg - seeds[s].g) ** 2 + (pb - seeds[s].b) ** 2;
          if (d < bestBgD) {
            bestBgD = d;
            bestBg = seeds[s];
          }
        }

        const br = bestBg.r;
        const bg = bestBg.g;
        const bb = bestBg.b;
        const vx = ir - br;
        const vy = ig - bg;
        const vz = ib - bb;
        const vLenSq = vx * vx + vy * vy + vz * vz;
        if (vLenSq < 900) continue;

        const px = pr - br;
        const py = pg - bg;
        const pz = pb - bb;
        const t = (px * vx + py * vy + pz * vz) / vLenSq;
        if (t > 0.06 && t < 0.84) {
          const projX = br + t * vx;
          const projY = bg + t * vy;
          const projZ = bb + t * vz;
          const perpSq = (pr - projX) ** 2 + (pg - projY) ** 2 + (pb - projZ) ** 2;
          if (perpSq < vLenSq * 0.14) {
            const pull = Math.min(0.9, (1 - t) * 0.92);
            data[off] = Math.round(pr + (ir - pr) * pull);
            data[off + 1] = Math.round(pg + (ig - pg) * pull);
            data[off + 2] = Math.round(pb + (ib - pb) * pull);
          }
        }
      }
    }
  }

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wctx = work.getContext('2d')!;
  const outImgData = wctx.createImageData(w, h);
  const outData = outImgData.data;

  removedCount = 0;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const off = i * 4;
      if (mask[i] === 1) {
        outData[off] = 0;
        outData[off + 1] = 0;
        outData[off + 2] = 0;
        outData[off + 3] = 0;
        removedCount++;
      } else {
        outData[off] = data[off];
        outData[off + 1] = data[off + 1];
        outData[off + 2] = data[off + 2];
        outData[off + 3] = 255;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  state.lastBgPreviewData = { w, h, mask, cleanData: new Uint8ClampedArray(outData) };

  if (maxX < minX || maxY < minY) {
    return { canvas: analysis.canvas, removedPct: 100, detectedHex, cropped: false, emptyError: true };
  }

  wctx.putImageData(outImgData, 0, 0);
  const removedPct = Math.round((removedCount / total) * 100);

  let outCanvas = work;
  let cropped = false;
  if (state.imgBgAutoTrim && removedCount > 0) {
    const sx = Math.max(0, minX - 1);
    const sy = Math.max(0, minY - 1);
    const sw = Math.min(w - sx, maxX - minX + 1 + 2);
    const sh = Math.min(h - sy, maxY - minY + 1 + 2);
    if (sw < w - 2 || sh < h - 2) {
      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = sw;
      cropCanvas.height = sh;
      cropCanvas.getContext('2d')!.drawImage(work, sx, sy, sw, sh, 0, 0, sw, sh);
      outCanvas = cropCanvas;
      cropped = true;
    }
  }

  return { canvas: outCanvas, removedPct, detectedHex, cropped, emptyError: false };
}

export function renderBgPreviewCanvas() {
  const pCanvas = document.getElementById('img-bg-preview-canvas') as HTMLCanvasElement | null;
  const analysis = state.uploadedAnalysis;
  const prev = state.lastBgPreviewData;
  if (!pCanvas || !analysis || !prev || state.imgBgRemoveMode === 'off') return;

  const { w, h } = analysis;
  if (pCanvas.width !== w || pCanvas.height !== h) {
    pCanvas.width = w;
    pCanvas.height = h;
  }
  const ctx = pCanvas.getContext('2d')!;
  const imgData = ctx.createImageData(w, h);
  const dst = imgData.data;
  const src = analysis.data;
  const clean = prev.cleanData;
  const mask = prev.mask;
  const manualMask = state.imgBgManualMask;
  const isOverlay = state.imgBgPreviewView === 'overlay';
  const checkSize = 8;

  for (let y = 0; y < h; y++) {
    const cy = Math.floor(y / checkSize);
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const off = i * 4;
      if (isOverlay) {
        if (mask[i] === 1) {
          dst[off] = Math.round(src[off] * 0.42 + 194 * 0.58);
          dst[off + 1] = Math.round(src[off + 1] * 0.42 + 89 * 0.58);
          dst[off + 2] = Math.round(src[off + 2] * 0.42 + 63 * 0.58);
          dst[off + 3] = 255;
        } else {
          const touchesBg =
            (x > 0 && mask[i - 1] === 1) ||
            (x < w - 1 && mask[i + 1] === 1) ||
            (y > 0 && mask[i - w] === 1) ||
            (y < h - 1 && mask[i + w] === 1);
          if (touchesBg) {
            dst[off] = 16;
            dst[off + 1] = 185;
            dst[off + 2] = 129;
            dst[off + 3] = 255;
          } else {
            dst[off] = src[off];
            dst[off + 1] = src[off + 1];
            dst[off + 2] = src[off + 2];
            dst[off + 3] = 255;
          }
        }
      } else if (mask[i] === 1) {
        const light = ((Math.floor(x / checkSize) + cy) & 1) === 0;
        dst[off] = light ? 241 : 223;
        dst[off + 1] = light ? 236 : 215;
        dst[off + 2] = light ? 228 : 202;
        dst[off + 3] = 255;
      } else {
        dst[off] = clean[off];
        dst[off + 1] = clean[off + 1];
        dst[off + 2] = clean[off + 2];
        dst[off + 3] = 255;
      }

      if (manualMask && (isOverlay || state.isPaintingBgMask)) {
        const mm = manualMask[i];
        if (mm === 1) {
          dst[off] = Math.round(dst[off] * 0.55 + 16 * 0.45);
          dst[off + 1] = Math.round(dst[off + 1] * 0.55 + 185 * 0.45);
          dst[off + 2] = Math.round(dst[off + 2] * 0.55 + 129 * 0.45);
        } else if (mm === -1) {
          dst[off] = Math.round(dst[off] * 0.55 + 220 * 0.45);
          dst[off + 1] = Math.round(dst[off + 1] * 0.55 + 38 * 0.45);
          dst[off + 2] = Math.round(dst[off + 2] * 0.55 + 38 * 0.45);
        }
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // Aplicar transformación visual de zoom/paneo CSS en el preview
  pCanvas.style.transform = `translate(${state.bgPreviewPanX}px, ${state.bgPreviewPanY}px) scale(${state.bgPreviewZoom})`;
  pCanvas.style.transformOrigin = 'center center';
}

// Interpolación continua Bresenham para no dejar huecos al arrastrar rápido
export function paintBgStrokeSegment(x0: number, y0: number, x1: number, y1: number) {
  const analysis = state.uploadedAnalysis;
  if (!analysis) return;
  const manualMask = ensureManualMask(analysis);
  const rad = Math.max(2, state.imgBgBrushSize || 10);
  const radSq = rad * rad;
  const val = state.imgBgBrushMode === 'protect' ? 1 : -1;
  const { w, h } = analysis;

  let cx0 = Math.round(x0);
  let cy0 = Math.round(y0);
  const cx1 = Math.round(x1);
  const cy1 = Math.round(y1);

  const stampCircle = (cx: number, cy: number) => {
    const minY = Math.max(0, cy - rad);
    const maxY = Math.min(h - 1, cy + rad);
    const minX = Math.max(0, cx - rad);
    const maxX = Math.min(w - 1, cx + rad);
    for (let py = minY; py <= maxY; py++) {
      const dy = py - cy;
      for (let px = minX; px <= maxX; px++) {
        const dx = px - cx;
        if (dx * dx + dy * dy <= radSq) {
          manualMask[py * w + px] = val;
        }
      }
    }
  };

  const dx = Math.abs(cx1 - cx0);
  const dy = Math.abs(cy1 - cy0);
  const sx = cx0 < cx1 ? 1 : -1;
  const sy = cy0 < cy1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    stampCircle(cx0, cy0);
    if (cx0 === cx1 && cy0 === cy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy0 += sy;
    }
  }
  renderBgPreviewCanvas();
}

export function sampleBgAnalysisColorAt(x: number, y: number): string | null {
  const analysis = state.uploadedAnalysis;
  if (!analysis) return null;
  const px = Math.max(0, Math.min(analysis.w - 1, Math.round(x)));
  const py = Math.max(0, Math.min(analysis.h - 1, Math.round(y)));
  const off = (py * analysis.w + px) * 4;
  return rgbToHex(analysis.data[off], analysis.data[off + 1], analysis.data[off + 2]);
}
