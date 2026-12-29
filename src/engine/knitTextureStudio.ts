import { YARN_TYPE_PROFILES } from '../data/sweaters';
import { TEMPLATES } from '../data/templates';
import { state } from '../state/store';
import { shadeColor } from './color';

export interface KnitPbrTextureSet {
  torsoAlbedo: HTMLCanvasElement;
  torsoBump: HTMLCanvasElement;
  torsoNormal: HTMLCanvasElement;
  torsoRoughness: HTMLCanvasElement;
  torsoAo: HTMLCanvasElement;
  sleeveAlbedo: HTMLCanvasElement;
  sleeveBump: HTMLCanvasElement;
  sleeveNormal: HTMLCanvasElement;
  sleeveAo: HTMLCanvasElement;
  ribAlbedo: HTMLCanvasElement;
  ribBump: HTMLCanvasElement;
  ribNormal: HTMLCanvasElement;
  ribAo: HTMLCanvasElement;
  key: string;
}

let cachedPbrKey = '';
let cachedPbrSet: KnitPbrTextureSet | null = null;

interface LoopSprite {
  albedo: HTMLCanvasElement;
  height: HTMLCanvasElement;
}

function drawVLeg(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  cx1: number,
  cy1: number,
  cx2: number,
  cy2: number,
  x1: number,
  y1: number
) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
}

// Construye un punto "V" escultural (albedo + relieve) único por color de lana para tejer puntada por puntada
function createLoopSpriteForColor(
  hex: string,
  sw: number,
  sh: number,
  twistPct: number,
  fuzzPct: number,
  yarnFactor: number
): LoopSprite {
  const overlap = Math.ceil(sh * 0.28);
  const w = Math.max(10, Math.ceil(sw));
  const h = Math.max(12, Math.ceil(sh + overlap));

  const albedo = document.createElement('canvas');
  albedo.width = w;
  albedo.height = h;
  const ctx = albedo.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = w;
  height.height = h;
  const hctx = height.getContext('2d')!;

  const legW = Math.max(2.5, sw * (0.33 + yarnFactor * 0.065));
  const shadowCol = shadeColor(hex, -28);
  const midDark = shadeColor(hex, -16);
  const hiCol = shadeColor(hex, 22);
  const tipY = sh * 1.08;
  const topY = sh * 0.08;

  const paintArm = (isRight: boolean) => {
    const xStart = isRight ? w * 0.83 : w * 0.17;
    const xCtrl1 = isRight ? w * 0.86 : w * 0.14;
    const xCtrl2 = isRight ? w * 0.62 : w * 0.38;
    const xEnd = isRight ? w * 0.515 : w * 0.485;

    ctx.lineCap = 'round';
    hctx.lineCap = 'round';

    ctx.strokeStyle = 'rgba(42, 32, 22, 0.17)';
    ctx.lineWidth = legW * 1.32;
    drawVLeg(ctx, xStart, topY, xCtrl1, sh * 0.46, xCtrl2, sh * 0.82, xEnd, tipY);
    ctx.stroke();

    hctx.strokeStyle = '#3B3B3B';
    hctx.lineWidth = legW * 1.38;
    drawVLeg(hctx, xStart, topY, xCtrl1, sh * 0.46, xCtrl2, sh * 0.82, xEnd, tipY);
    hctx.stroke();

    ctx.strokeStyle = shadowCol;
    ctx.lineWidth = legW * 1.12;
    drawVLeg(ctx, xStart, topY, xCtrl1, sh * 0.46, xCtrl2, sh * 0.82, xEnd, tipY);
    ctx.stroke();

    hctx.strokeStyle = '#8F8F8F';
    hctx.lineWidth = legW * 1.06;
    drawVLeg(hctx, xStart, topY, xCtrl1, sh * 0.46, xCtrl2, sh * 0.82, xEnd, tipY);
    hctx.stroke();

    ctx.strokeStyle = hex;
    ctx.lineWidth = legW * 0.9;
    drawVLeg(ctx, xStart, topY + 0.4, xCtrl1, sh * 0.46, xCtrl2, sh * 0.8, xEnd, tipY - 0.5);
    ctx.stroke();

    hctx.strokeStyle = '#D4D4D4';
    hctx.lineWidth = legW * 0.68;
    drawVLeg(ctx, xStart, topY + 0.4, xCtrl1, sh * 0.46, xCtrl2, sh * 0.8, xEnd, tipY - 0.5);
    hctx.stroke();

    const specOffset = isRight ? -legW * 0.14 : legW * 0.14;
    ctx.strokeStyle = hiCol;
    ctx.globalAlpha = 0.16 + yarnFactor * 0.12;
    ctx.lineWidth = Math.max(0.7, legW * 0.25);
    drawVLeg(ctx, xStart + specOffset, topY + 1, xCtrl1 + specOffset, sh * 0.45, xCtrl2 + specOffset * 0.5, sh * 0.78, xEnd, tipY - 1.2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    hctx.strokeStyle = '#FFFFFF';
    hctx.lineWidth = Math.max(0.8, legW * 0.28);
    drawVLeg(hctx, xStart + specOffset, topY + 1, xCtrl1 + specOffset, sh * 0.45, xCtrl2 + specOffset * 0.5, sh * 0.78, xEnd, tipY - 1.2);
    hctx.stroke();

    const numCuts = twistPct > 68 ? 3 : twistPct > 28 ? 2 : 1;
    for (let k = 0; k < numCuts; k++) {
      const f = (k + 0.55) / (numCuts + 0.15);
      const px = xStart + (xEnd - xStart) * f;
      const py = topY + (tipY - topY) * f;
      const dir = isRight ? -1 : 1;
      hctx.strokeStyle = '#6A6A6A';
      hctx.lineWidth = Math.max(0.7, legW * 0.22);
      hctx.beginPath();
      hctx.moveTo(px - dir * legW * 0.34, py - sh * 0.07);
      hctx.lineTo(px + dir * legW * 0.34, py + sh * 0.07);
      hctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  paintArm(false);
  paintArm(true);
  void fuzzPct;
  void midDark;

  return { albedo, height };
}

function bumpToAoCanvas(bumpCanvas: HTMLCanvasElement, outW: number, outH: number): HTMLCanvasElement {
  const ao = document.createElement('canvas');
  ao.width = outW;
  ao.height = outH;
  const ctx = ao.getContext('2d')!;
  ctx.drawImage(bumpCanvas, 0, 0, outW, outH);
  const img = ctx.getImageData(0, 0, outW, outH);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const h = d[i] / 255;
    // Remapeo no lineal: resalta cavidades profundas entre V-loops sin oscurecer crestas de lana
    const occ = Math.round(Math.max(58, Math.min(255, (0.26 + Math.pow(h, 0.72) * 0.74) * 255)));
    d[i] = occ;
    d[i + 1] = occ;
    d[i + 2] = occ;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return ao;
}

function bumpToNormalCanvas(
  bumpCanvas: HTMLCanvasElement,
  outW: number,
  outH: number,
  strength: number
): HTMLCanvasElement {
  const work = document.createElement('canvas');
  work.width = outW;
  work.height = outH;
  const wctx = work.getContext('2d')!;
  wctx.drawImage(bumpCanvas, 0, 0, outW, outH);

  const src = wctx.getImageData(0, 0, outW, outH).data;
  const outImg = wctx.createImageData(outW, outH);
  const dst = outImg.data;
  const invStr = 1 / Math.max(0.25, strength);

  for (let y = 0; y < outH; y++) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y < outH - 1 ? y + 1 : outH - 1;
    for (let x = 0; x < outW; x++) {
      const xm1 = x > 0 ? x - 1 : outW - 1;
      const xp1 = x < outW - 1 ? x + 1 : 0;

      const tl = src[(ym1 * outW + xm1) * 4] / 255;
      const t = src[(ym1 * outW + x) * 4] / 255;
      const tr = src[(ym1 * outW + xp1) * 4] / 255;
      const l = src[(y * outW + xm1) * 4] / 255;
      const r = src[(y * outW + xp1) * 4] / 255;
      const bl = src[(yp1 * outW + xm1) * 4] / 255;
      const b = src[(yp1 * outW + x) * 4] / 255;
      const br = src[(yp1 * outW + xp1) * 4] / 255;

      const dx = tr + 2 * r + br - (tl + 2 * l + bl);
      const dy = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dx;
      let ny = -dy;
      let nz = invStr;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const p = (y * outW + x) * 4;
      dst[p] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[p + 3] = 255;
    }
  }
  wctx.putImageData(outImg, 0, 0);
  return work;
}

function drawRibSheet(
  albedoCtx: CanvasRenderingContext2D,
  bumpCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ribColor: string,
  pitchPx: number
) {
  const colTmp = ribColor.replace('#', '');
  const r0 = parseInt(colTmp.slice(0, 2), 16) || 92;
  const g0 = parseInt(colTmp.slice(2, 4), 16) || 58;
  const b0 = parseInt(colTmp.slice(4, 6), 16) || 40;
  const luma = (0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0) / 255;
  const isDarkRib = luma < 0.35;

  const baseRib = isDarkRib ? shadeColor(ribColor, 4) : ribColor;
  const hiColor = isDarkRib ? shadeColor(ribColor, 13) : shadeColor(ribColor, 9);
  const darkColor = isDarkRib ? shadeColor(ribColor, -4) : shadeColor(ribColor, -8);

  albedoCtx.fillStyle = darkColor;
  albedoCtx.fillRect(0, 0, w, h);
  bumpCtx.fillStyle = '#6c6c6c';
  bumpCtx.fillRect(0, 0, w, h);

  const pitch = Math.max(10, Math.min(13, Math.round(pitchPx * 0.8)));

  for (let x = 0; x < w; x += pitch) {
    // Gradiente cilíndrico suave por cada columna de punto elástico visible sin barras duras en tapetas estrechas
    const colGrad = albedoCtx.createLinearGradient(x, 0, x + pitch, 0);
    colGrad.addColorStop(0.0, darkColor);
    colGrad.addColorStop(0.18, baseRib);
    colGrad.addColorStop(0.38, hiColor);
    colGrad.addColorStop(0.58, baseRib);
    colGrad.addColorStop(0.84, darkColor);
    colGrad.addColorStop(1.0, darkColor);
    albedoCtx.fillStyle = colGrad;
    albedoCtx.fillRect(x, 0, pitch, h);

    // Mini puntadas en V definidas sobre cada cresta del ribete
    albedoCtx.globalAlpha = isDarkRib ? 0.25 : 0.18;
    albedoCtx.strokeStyle = hiColor;
    albedoCtx.lineWidth = 1.05;
    for (let y = 0; y < h; y += pitch * 0.9) {
      albedoCtx.beginPath();
      albedoCtx.moveTo(x + pitch * 0.16, y);
      albedoCtx.lineTo(x + pitch * 0.36, y + pitch * 0.48);
      albedoCtx.lineTo(x + pitch * 0.56, y);
      albedoCtx.stroke();
    }
    albedoCtx.globalAlpha = 1;

    const bumpGrad = bumpCtx.createLinearGradient(x, 0, x + pitch, 0);
    bumpGrad.addColorStop(0.0, '#6a6a6a');
    bumpGrad.addColorStop(0.18, '#b6b6b6');
    bumpGrad.addColorStop(0.38, '#dcdcdc');
    bumpGrad.addColorStop(0.58, '#b4b4b4');
    bumpGrad.addColorStop(0.84, '#6a6a6a');
    bumpGrad.addColorStop(1.0, '#6a6a6a');
    bumpCtx.fillStyle = bumpGrad;
    bumpCtx.fillRect(x, 0, pitch, h);
  }
}

function getPatternColorAt(grid: number[][], palette: string[], fallbackHex: string, r: number, c: number, transparentZero: boolean): string {
  const rows = grid.length || 1;
  const cols = grid[0]?.length || 1;
  const rr = ((r % rows) + rows) % rows;
  const cc = ((c % cols) + cols) % cols;
  const idx = grid[rr]?.[cc] ?? 0;
  if (transparentZero && idx === 0) return fallbackHex;
  return palette[idx] || palette[0] || fallbackHex;
}

function sampleTileColor(
  srcGrid: number[][],
  palette: string[],
  fallbackHex: string,
  rInBlock: number,
  cInBlock: number,
  blockRows: number,
  blockCols: number,
  tilesY: number,
  tilesX: number,
  transparentZero = false
): string {
  const sRows = srcGrid.length || 1;
  const sCols = srcGrid[0]?.length || 1;
  const gr = Math.floor((rInBlock / Math.max(1, blockRows)) * (tilesY * sRows)) % sRows;
  const gcRaw = Math.floor((cInBlock / Math.max(1, blockCols)) * (tilesX * sCols));
  const gc = ((gcRaw % sCols) + sCols) % sCols;
  const idx = srcGrid[gr]?.[gc] ?? 0;
  if (transparentZero && idx === 0) return fallbackHex;
  return palette[idx] || palette[0] || fallbackHex;
}

// Genera mapas PBR completos puntada-por-puntada (Albedo + Bump + Normal + Roughness) adaptados a cada prenda
export function build3dGarmentTextures(): KnitPbrTextureSet {
  const yarnProf = YARN_TYPE_PROFILES[state.yarnType] || YARN_TYPE_PROFILES.merino_7gg;
  const bodyHex = state.zones.body;
  const sleeveHex = state.sleevesSameAsBody ? state.zones.body : state.zones.sleeves;
  const ribHex = state.zones.rib;
  const trimTpl = state.trimTemplateId ? TEMPLATES.find((t) => t.id === state.trimTemplateId) : null;
  const trimGrid = trimTpl ? trimTpl.rows.map((row) => row.split('').map((ch) => parseInt(ch, 10) || 0)) : null;

  const key = [
    state.sweaterType,
    state.placement,
    state.yarnType,
    state.yarnLook,
    state.yarnTwist,
    state.yarnFuzz,
    state.realisticTexture,
    state.cuffBandMatch,
    state.measurements.widthCm,
    state.measurements.lengthCm,
    state.measurements.stsPer10,
    state.measurements.rowsPer10,
    state.motifPos.x.toFixed(2),
    state.motifPos.y.toFixed(2),
    state.motifPos.widthCm.toFixed(1),
    state.motifPos.matchGauge,
    state.motifPos.transparentBg,
    state.motifPos.allowOnSleeves,
    bodyHex,
    sleeveHex,
    ribHex,
    state.activeTemplateId,
    state.trimTemplateId || '',
    state.patternCols,
    state.patternRows,
    state.jqColors.slice(0, 12).join(','),
    state.tileDirty,
  ].join('|');

  if (!state.tileDirty && cachedPbrSet && cachedPbrKey === key) {
    return cachedPbrSet;
  }

  const W = 2048;
  const H = 1280;
  const halfW = W * 0.5;

  const torsoAlbedo = document.createElement('canvas');
  torsoAlbedo.width = W;
  torsoAlbedo.height = H;
  const tCtx = torsoAlbedo.getContext('2d')!;

  const torsoBump = document.createElement('canvas');
  torsoBump.width = W;
  torsoBump.height = H;
  const tbCtx = torsoBump.getContext('2d')!;

  const torsoRoughness = document.createElement('canvas');
  torsoRoughness.width = W;
  torsoRoughness.height = H;
  const trCtx = torsoRoughness.getContext('2d')!;

  const SW = 768;
  const SH = 896;
  const sleeveAlbedo = document.createElement('canvas');
  sleeveAlbedo.width = SW;
  sleeveAlbedo.height = SH;
  const sCtx = sleeveAlbedo.getContext('2d')!;

  const sleeveBump = document.createElement('canvas');
  sleeveBump.width = SW;
  sleeveBump.height = SH;
  const sbCtx = sleeveBump.getContext('2d')!;

  const ribAlbedo = document.createElement('canvas');
  ribAlbedo.width = 512;
  ribAlbedo.height = 512;
  const rCtx = ribAlbedo.getContext('2d')!;

  const ribBump = document.createElement('canvas');
  ribBump.width = 512;
  ribBump.height = 512;
  const rbCtx = ribBump.getContext('2d')!;

  const p = state.placement;
  const pGrid = state.patternGrid.length ? state.patternGrid : [[0]];
  const pRows = pGrid.length;
  const pCols = pGrid[0]?.length || 1;
  const pal = state.jqColors;
  const isOpenCardigan = state.sweaterType === 'cardigan' || state.sweaterType === 'shawl' || state.sweaterType === 'bolero';

  // Escala 7-Gauge legible por defecto (puntos V bien definidos y con volumen real)
  const baseColsByGauge = state.gauge === 'chunky' ? 30 : state.gauge === 'fine' ? 54 : 40;
  let visFrontCols = baseColsByGauge;
  if (p === 'big_center') {
    const sts10 = Math.max(8, state.measurements.stsPer10 || 22);
    const motifWcm = state.motifPos.matchGauge ? (pCols * 10) / sts10 : state.motifPos.widthCm;
    const uFracW = Math.min(0.92, Math.max(0.16, motifWcm / Math.max(24, state.measurements.widthCm)));
    visFrontCols = Math.min(104, Math.max(baseColsByGauge, Math.round(pCols / uFracW)));
  }
  const aspectRatio = (state.measurements.lengthCm || 65) / Math.max(30, state.measurements.widthCm || 52);
  const visRows = Math.max(40, Math.min(120, Math.round(visFrontCols * aspectRatio * 1.15)));

  const sw = halfW / visFrontCols;
  const sh = H / visRows;

  const twist = state.yarnTwist ?? yarnProf.twist;
  const fuzz = state.yarnFuzz ?? yarnProf.fuzz;
  const yarnFactor = state.realisticTexture ? Math.max(0.25, state.yarnLook / 100) : 0.15;

  const spriteCache = new Map<string, LoopSprite>();
  const getSprite = (hex: string, colW: number, rowH: number): LoopSprite => {
    const k = `${hex}_${colW.toFixed(1)}_${rowH.toFixed(1)}`;
    let sp = spriteCache.get(k);
    if (!sp) {
      sp = createLoopSpriteForColor(hex, colW, rowH, twist, fuzz, yarnFactor);
      spriteCache.set(k, sp);
    }
    return sp;
  };

  tCtx.fillStyle = shadeColor(bodyHex, -34);
  tCtx.fillRect(0, 0, W, H);
  tbCtx.fillStyle = '#141414';
  tbCtx.fillRect(0, 0, W, H);
  trCtx.fillStyle = '#ECECEC';
  trCtx.fillRect(0, 0, W, H);

  sCtx.fillStyle = shadeColor(sleeveHex, -34);
  sCtx.fillRect(0, 0, SW, SH);
  sbCtx.fillStyle = '#141414';
  sbCtx.fillRect(0, 0, SW, SH);

  const tilesHorizontalFront = Math.max(2, Math.round(visFrontCols / Math.max(10, pCols)));
  const bandRows = Math.max(Math.round(visRows * 0.2), Math.min(Math.round(visRows * 0.34), Math.round(pRows * 1.35)));

  const resolveTorsoStitchHex = (c: number, r: number, isFront: boolean): string => {
    if (p === 'none') return bodyHex;

    const mid = visFrontCols * 0.5;
    let cAligned = c - Math.floor(mid);
    if (isFront && isOpenCardigan) {
      cAligned = Math.abs(c - mid);
    }

    if (p === 'big_center') {
      if (!isFront) return bodyHex;
      const sts10 = Math.max(8, state.measurements.stsPer10 || 22);
      const rows10 = Math.max(10, state.measurements.rowsPer10 || 28);
      const motifWcm = state.motifPos.matchGauge ? (pCols * 10) / sts10 : state.motifPos.widthCm;
      const motifHcm = state.motifPos.matchGauge
        ? (pRows * 10) / rows10
        : motifWcm * (pRows / Math.max(1, pCols)) * (sts10 / rows10);
      const uFracW = Math.min(0.92, Math.max(0.16, motifWcm / Math.max(24, state.measurements.widthCm)));
      const vFracH = Math.min(0.88, Math.max(0.16, motifHcm / Math.max(24, state.measurements.lengthCm)));
      const spanC = uFracW * visFrontCols;
      const spanR = vFracH * visRows;
      const c0 = state.motifPos.x * visFrontCols - spanC * 0.5;
      const r0 = state.motifPos.y * visRows - spanR * 0.5;
      if (c >= c0 && c < c0 + spanC && r >= r0 && r < r0 + spanR) {
        const mc = Math.floor(((c - c0) / spanC) * pCols);
        const mr = Math.floor(((r - r0) / spanR) * pRows);
        const idx = pGrid[mr]?.[mc] ?? 0;
        if (state.motifPos.transparentBg && idx === 0) return bodyHex;
        return pal[idx] || bodyHex;
      }
      return bodyHex;
    }

    if (p === 'yoke') {
      const rStart = Math.round(visRows * 0.08);
      const rEnd = Math.round(visRows * 0.46);
      if (r >= rStart && r < rEnd) {
        return sampleTileColor(pGrid, pal, bodyHex, r - rStart, Math.floor(cAligned + visFrontCols), rEnd - rStart, visFrontCols, 1.35, tilesHorizontalFront);
      }
      return bodyHex;
    }

    if (p === 'chest_band') {
      const rStart = Math.round(visRows * 0.25);
      if (r >= rStart && r < rStart + bandRows) {
        return sampleTileColor(pGrid, pal, bodyHex, r - rStart, Math.floor(cAligned + visFrontCols), bandRows, visFrontCols, 1, tilesHorizontalFront);
      }
      return bodyHex;
    }

    if (p === 'double_band') {
      const r1 = Math.round(visRows * 0.16);
      const r2 = Math.round(visRows * 0.63);
      if (r >= r1 && r < r1 + bandRows * 0.85) {
        return sampleTileColor(pGrid, pal, bodyHex, r - r1, Math.floor(cAligned + visFrontCols), bandRows * 0.85, visFrontCols, 1, tilesHorizontalFront);
      }
      if (r >= r2 && r < r2 + bandRows * 0.85) {
        return sampleTileColor(trimGrid || pGrid, pal, bodyHex, r - r2, Math.floor(cAligned + visFrontCols), bandRows * 0.85, visFrontCols, 1, tilesHorizontalFront);
      }
      return bodyHex;
    }

    if (p === 'triple_band') {
      const bs = [0.11, 0.41, 0.7].map((f) => Math.round(visRows * f));
      const bh = bandRows * 0.78;
      for (let i = 0; i < bs.length; i++) {
        if (r >= bs[i] && r < bs[i] + bh) {
          const g = i === 2 && trimGrid ? trimGrid : pGrid;
          return sampleTileColor(g, pal, bodyHex, r - bs[i], Math.floor(cAligned + visFrontCols), bh, visFrontCols, 1, tilesHorizontalFront);
        }
      }
      return bodyHex;
    }

    if (p === 'shoulders_cap' && r < visRows * 0.25) {
      return sampleTileColor(pGrid, pal, bodyHex, r, Math.floor(cAligned + visFrontCols), visRows * 0.25, visFrontCols, 1.15, tilesHorizontalFront);
    }
    if (p === 'upper_half' && r < visRows * 0.5) {
      return sampleTileColor(pGrid, pal, bodyHex, r, Math.floor(cAligned + visFrontCols), visRows * 0.5, visFrontCols, 2.2, tilesHorizontalFront);
    }
    if (p === 'lower_half' && r >= visRows * 0.5) {
      return sampleTileColor(pGrid, pal, bodyHex, r - visRows * 0.5, Math.floor(cAligned + visFrontCols), visRows * 0.5, visFrontCols, 2.2, tilesHorizontalFront);
    }
    if (p === 'allover' || (p === 'argyle_front' && isFront)) {
      const tilesY = Math.max(3, Math.round(visRows / Math.max(12, pRows)));
      return sampleTileColor(pGrid, pal, bodyHex, r, Math.floor(cAligned + visFrontCols), visRows, visFrontCols, tilesY, tilesHorizontalFront);
    }
    if (p === 'vertical_panels' && isFront) {
      const u = c / visFrontCols;
      if ((u >= 0.14 && u <= 0.34) || (u >= 0.66 && u <= 0.86)) {
        const tilesY = Math.max(3, Math.round(visRows / Math.max(12, pRows)));
        return sampleTileColor(pGrid, pal, bodyHex, r, Math.floor(cAligned + visFrontCols), visRows, visFrontCols * 0.25, tilesY, 1);
      }
      return bodyHex;
    }
    if (p === 'center_stripe' && isFront) {
      const u = c / visFrontCols;
      if (u >= 0.36 && u <= 0.64) {
        const tilesY = Math.max(3, Math.round(visRows / Math.max(12, pRows)));
        return sampleTileColor(pGrid, pal, bodyHex, r, Math.floor(cAligned + visFrontCols), visRows, visFrontCols * 0.3, tilesY, 1);
      }
      return bodyHex;
    }
    if (p === 'diagonal_sash' && isFront) {
      const diag = r / visRows - (1 - c / visFrontCols) * 0.72;
      if (diag > -0.14 && diag < 0.2) {
        return sampleTileColor(pGrid, pal, bodyHex, r, c + r, visRows * 0.35, visFrontCols * 0.7, 1, tilesHorizontalFront);
      }
      return bodyHex;
    }
    if (p === 'hem_cuffs' && r >= visRows * 0.74 && r < visRows * 0.94) {
      return sampleTileColor(trimGrid || pGrid, pal, bodyHex, r - visRows * 0.74, Math.floor(cAligned + visFrontCols), visRows * 0.2, visFrontCols, 1, tilesHorizontalFront);
    }
    if (p === 'combo') {
      const rY1 = Math.round(visRows * 0.08);
      const rY2 = Math.round(visRows * 0.35);
      const rH1 = Math.round(visRows * 0.75);
      const rH2 = Math.round(visRows * 0.93);
      if (r >= rY1 && r < rY2) {
        return sampleTileColor(pGrid, pal, bodyHex, r - rY1, Math.floor(cAligned + visFrontCols), rY2 - rY1, visFrontCols, 1.15, tilesHorizontalFront);
      }
      if (r >= rH1 && r < rH2) {
        return sampleTileColor(trimGrid || pGrid, pal, bodyHex, r - rH1, Math.floor(cAligned + visFrontCols), rH2 - rH1, visFrontCols, 1, tilesHorizontalFront);
      }
      return bodyHex;
    }
    return bodyHex;
  };

  for (let r = 0; r < visRows; r++) {
    const py = r * sh;
    for (let c = 0; c < visFrontCols; c++) {
      const pxF = c * sw;
      const hexF = resolveTorsoStitchHex(c, r, true);
      const spF = getSprite(hexF, sw, sh);
      tCtx.drawImage(spF.albedo, pxF, py);
      tbCtx.drawImage(spF.height, pxF, py);

      const pxB = halfW + c * sw;
      const hexB = resolveTorsoStitchHex(c, r, false);
      const spB = getSprite(hexB, sw, sh);
      tCtx.drawImage(spB.albedo, pxB, py);
      tbCtx.drawImage(spB.height, pxB, py);
    }
  }

  trCtx.globalAlpha = 0.25;
  trCtx.drawImage(torsoBump, 0, 0);
  trCtx.globalAlpha = 1;

  const sleeveCols = Math.max(32, Math.round(visFrontCols * 0.88));
  const sleeveRows = Math.max(46, Math.round(visRows * 1.02));
  const sSw = SW / sleeveCols;
  const sSh = SH / sleeveRows;
  const slTilesX = Math.max(2, Math.round(sleeveCols / Math.max(10, pCols)));

  const resolveSleeveHex = (c: number, r: number): string => {
    if (p === 'none') return sleeveHex;
    if (p === 'allover' || p === 'sleeves_only') {
      return sampleTileColor(pGrid, pal, sleeveHex, r, c, sleeveRows, sleeveCols, Math.max(3, Math.round(sleeveRows / pRows)), slTilesX);
    }
    if (p === 'upper_half' && r < sleeveRows * 0.45) {
      return sampleTileColor(pGrid, pal, sleeveHex, r, c, sleeveRows * 0.45, sleeveCols, 2, slTilesX);
    }
    if (p === 'lower_half' && r >= sleeveRows * 0.5) {
      return sampleTileColor(pGrid, pal, sleeveHex, r - sleeveRows * 0.5, c, sleeveRows * 0.5, sleeveCols, 2, slTilesX);
    }
    if (p === 'shoulders_cap' && r < sleeveRows * 0.28) {
      return sampleTileColor(pGrid, pal, sleeveHex, r, c, sleeveRows * 0.28, sleeveCols, 1.1, slTilesX);
    }
    const g = trimGrid || pGrid;
    if ((p === 'yoke' && state.cuffBandMatch) || p === 'combo') {
      if (r >= sleeveRows * 0.14 && r < sleeveRows * 0.34) {
        return sampleTileColor(g, pal, sleeveHex, r - sleeveRows * 0.14, c, sleeveRows * 0.2, sleeveCols, 1, slTilesX);
      }
      if (r >= sleeveRows * 0.72 && r < sleeveRows * 0.9) {
        return sampleTileColor(g, pal, sleeveHex, r - sleeveRows * 0.72, c, sleeveRows * 0.18, sleeveCols, 1, slTilesX);
      }
    }
    if ((p === 'chest_band' && state.cuffBandMatch) || p === 'hem_cuffs') {
      if (r >= sleeveRows * 0.74 && r < sleeveRows * 0.92) {
        return sampleTileColor(g, pal, sleeveHex, r - sleeveRows * 0.74, c, sleeveRows * 0.18, sleeveCols, 1, slTilesX);
      }
    }
    return sleeveHex;
  };

  for (let r = 0; r < sleeveRows; r++) {
    const py = r * sSh;
    for (let c = 0; c < sleeveCols; c++) {
      const hexS = resolveSleeveHex(c, r);
      const spS = getSprite(hexS, sSw, sSh);
      sCtx.drawImage(spS.albedo, c * sSw, py);
      sbCtx.drawImage(spS.height, c * sSw, py);
    }
  }

  drawRibSheet(rCtx, rbCtx, 512, 512, ribHex, Math.max(13, Math.min(18, Math.round(sw * 0.6))));

  const normStrength = 2.05 + yarnFactor * 1.35;
  const torsoNormal = bumpToNormalCanvas(torsoBump, 1024, 640, normStrength);
  const sleeveNormal = bumpToNormalCanvas(sleeveBump, 384, 448, normStrength);
  const ribNormal = bumpToNormalCanvas(ribBump, 256, 256, normStrength * 1.15);
  const torsoAo = bumpToAoCanvas(torsoBump, 1024, 640);
  const sleeveAo = bumpToAoCanvas(sleeveBump, 384, 448);
  const ribAo = bumpToAoCanvas(ribBump, 256, 256);

  cachedPbrSet = {
    torsoAlbedo,
    torsoBump,
    torsoNormal,
    torsoRoughness,
    torsoAo,
    sleeveAlbedo,
    sleeveBump,
    sleeveNormal,
    sleeveAo,
    ribAlbedo,
    ribBump,
    ribNormal,
    ribAo,
    key,
  };
  cachedPbrKey = key;
  return cachedPbrSet;
}

// =========================================================================
// VISTA MACRO 3D DEL PUNTO ("STITCH-LEVEL 3D PREVIEW")
// =========================================================================
export function renderMacroStitchCanvas(canvas: HTMLCanvasElement) {
  const size = 216;
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  const ctx = canvas.getContext('2d')!;
  const yarnProf = YARN_TYPE_PROFILES[state.yarnType] || YARN_TYPE_PROFILES.merino_7gg;
  const twist = (state.yarnTwist ?? yarnProf.twist) / 100;
  const fuzz = (state.yarnFuzz ?? yarnProf.fuzz) / 100;
  const yarnFactor = state.realisticTexture ? Math.max(0.25, state.yarnLook / 100) : 0.25;

  // Fondo cálido derivado del tejido base en sombra natural (nunca carbón negro)
  const baseShadowBg = shadeColor(state.zones.body || '#EBE3D5', -42);
  const subWeaveCol = shadeColor(state.zones.body || '#EBE3D5', -26);
  ctx.fillStyle = baseShadowBg;
  ctx.fillRect(0, 0, size, size);

  // Entramado desenfocado de hebras traseras internas
  ctx.save();
  ctx.strokeStyle = subWeaveCol;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.32;
  for (let y = -10; y < size + 20; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + 12);
    ctx.stroke();
  }
  ctx.restore();

  const cols = state.gauge === 'chunky' ? 4 : state.gauge === 'fine' ? 6 : 5;
  const rows = state.gauge === 'chunky' ? 3 : 4;
  const pad = 6;
  const cellW = (size - pad * 2) / cols;
  const cellH = (size - pad * 2) / rows;
  const grid = state.patternGrid.length ? state.patternGrid : [[1, 2, 1], [0, 1, 2]];
  const centerR = Math.max(0, Math.floor((grid.length - rows) * 0.5));
  const centerC = Math.max(0, Math.floor(((grid[0]?.length || 1) - cols) * 0.5));

  // Generador pseudoaleatorio determinista para textura fibrosa natural
  let fibSeed = 9173;
  const fRand = () => {
    fibSeed = (fibSeed * 48271) % 2147483647;
    return (fibSeed - 1) / 2147483646;
  };

  // Dibuja cabos mates compuestos de múltiples filamentos retorcidos (sin brillos plásticos)
  for (let r = -1; r <= rows; r++) {
    for (let c = 0; c < cols; c++) {
      const color = getPatternColorAt(grid, state.jqColors, state.zones.body, centerR + r, centerC + c, state.hasCutoutBg);
      const x = pad + c * cellW;
      const y = pad + r * cellH;
      const deepShadow = shadeColor(color, -46);
      const midTone = shadeColor(color, -14);
      const softWoolLit = shadeColor(color, 10);
      const legW = cellW * (0.29 + yarnFactor * 0.05);

      const drawMatteFibrousStrand = (
        x0: number,
        y0: number,
        cx1: number,
        cy1: number,
        cx2: number,
        cy2: number,
        x1: number,
        y1: number
      ) => {
        ctx.save();
        ctx.lineCap = 'round';

        // 1. Sombra de contacto suave entre hebras vecinas
        ctx.strokeStyle = 'rgba(12, 9, 7, 0.54)';
        ctx.lineWidth = legW * 1.24;
        ctx.beginPath();
        ctx.moveTo(x0, y0 + 2);
        ctx.bezierCurveTo(cx1, cy1 + 2, cx2, cy2 + 2, x1, y1 + 2);
        ctx.stroke();

        // 2. Base mate suave de lana (halo del grosor principal)
        ctx.strokeStyle = deepShadow;
        ctx.lineWidth = legW * 0.88;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x1, y1);
        ctx.stroke();

        // 3. Haz de 7 filamentos mates retorcidos con relieve orgánico (aspecto fibra hilada real)
        const strandOffsets = [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36];
        const steps = 16;
        const plies = Math.max(2.5, 2.2 + twist * 2.8);
        for (let sIdx = 0; sIdx < strandOffsets.length; sIdx++) {
          const baseOff = strandOffsets[sIdx] * legW;
          const isOuterEdge = sIdx === 0 || sIdx === strandOffsets.length - 1;
          ctx.strokeStyle = isOuterEdge
            ? deepShadow
            : sIdx % 2 === 0
              ? softWoolLit
              : sIdx === 3
                ? color
                : midTone;
          ctx.globalAlpha = isOuterEdge ? 0.55 : 0.78;
          ctx.lineWidth = Math.max(0.9, legW * 0.22);
          ctx.beginPath();
          for (let st = 0; st <= steps; st++) {
            const t = st / steps;
            const mt = 1 - t;
            const px = mt * mt * mt * x0 + 3 * mt * mt * t * cx1 + 3 * mt * t * t * cx2 + t * t * t * x1;
            const py = mt * mt * mt * y0 + 3 * mt * mt * t * cy1 + 3 * mt * t * t * cy2 + t * t * t * y1;
            const spiral = Math.sin(t * Math.PI * plies + sIdx * 0.95) * (legW * 0.24);
            const sx = px + baseOff + spiral;
            const sy = py + Math.cos(t * Math.PI * plies + sIdx) * 0.8 + (fRand() - 0.5) * 0.7;
            if (st === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
        }

        // 4. Micro-sombreado sinusoidal suave entre cabos (sin rayas duras ni trazos geométricos)
        ctx.globalAlpha = 0.22;
        for (let p = 0; p < Math.floor(plies); p++) {
          const t = (p + 0.5) / plies;
          const mt = 1 - t;
          const px = mt * mt * mt * x0 + 3 * mt * mt * t * cx1 + 3 * mt * t * t * cx2 + t * t * t * x1;
          const py = mt * mt * mt * y0 + 3 * mt * mt * t * cy1 + 3 * mt * t * t * cy2 + t * t * t * y1;
          const plyAng = Math.atan2(y1 - y0, x1 - x0) + 0.92;
          const rx = Math.cos(plyAng) * (legW * 0.34);
          const ry = Math.sin(plyAng) * (legW * 0.34);

          ctx.strokeStyle = deepShadow;
          ctx.lineWidth = Math.max(0.8, legW * 0.12);
          ctx.beginPath();
          ctx.moveTo(px - rx, py - ry);
          ctx.quadraticCurveTo(px + ry * 0.2, py - rx * 0.2, px + rx, py + ry);
          ctx.stroke();
        }

        // 5. Micro-fibras salientes mates directamente ligadas al cabo
        if (fuzz > 0.1) {
          const microCount = Math.round(5 + fuzz * 14);
          ctx.strokeStyle = shadeColor(color, 14);
          ctx.lineWidth = 0.65;
          ctx.globalAlpha = 0.25 + fuzz * 0.28;
          for (let f = 0; f < microCount; f++) {
            const ft = fRand();
            const mt = 1 - ft;
            const fx = mt * mt * mt * x0 + 3 * mt * mt * ft * cx1 + 3 * mt * ft * ft * cx2 + ft * ft * ft * x1;
            const fy = mt * mt * mt * y0 + 3 * mt * mt * ft * cy1 + 3 * mt * ft * ft * cy2 + ft * ft * ft * y1;
            const ang = fRand() * Math.PI * 2;
            const flen = 2.5 + fRand() * (4.5 + fuzz * 6);
            ctx.beginPath();
            ctx.moveTo(fx + (fRand() - 0.5) * legW * 0.8, fy);
            ctx.quadraticCurveTo(
              fx + Math.cos(ang + 0.4) * flen * 0.6,
              fy + Math.sin(ang + 0.4) * flen * 0.6,
              fx + Math.cos(ang) * flen,
              fy + Math.sin(ang) * flen
            );
            ctx.stroke();
          }
        }
        ctx.restore();
      };

      drawMatteFibrousStrand(
        x + cellW * 0.19,
        y - cellH * 0.05,
        x + cellW * 0.18,
        y + cellH * 0.45,
        x + cellW * 0.34,
        y + cellH * 0.82,
        x + cellW * 0.49,
        y + cellH * 1.04
      );
      drawMatteFibrousStrand(
        x + cellW * 0.81,
        y - cellH * 0.05,
        x + cellW * 0.82,
        y + cellH * 0.45,
        x + cellW * 0.66,
        y + cellH * 0.82,
        x + cellW * 0.51,
        y + cellH * 1.04
      );
    }
  }
}

// =========================================================================
// SVG CONO / OVILLO DE LANA REALISTA 3D PARA CARTA ACTIVA
// =========================================================================
export function getYarnSpoolSvg(hex: string): string {
  const hi = shadeColor(hex, 26);
  const dark = shadeColor(hex, -34);
  const lineCol = shadeColor(hex, -22);
  return `<svg viewBox="0 0 40 44" class="w-9 h-10 shrink-0 drop-shadow-sm">
    <ellipse cx="20" cy="39" rx="14" ry="3.2" fill="#2A2622" opacity="0.45"/>
    <path d="M13 6 L27 6 L31 37 Q20 40.5 9 37 Z" fill="${hex}" stroke="${dark}" stroke-width="0.9"/>
    <path d="M13.5 6 L19 6 L19 38.2 Q13.5 38.2 9.4 37 Z" fill="${hi}" opacity="0.38"/>
    <path d="M23 6 L27 6 L31 37 Q27 38.2 24 38.4 Z" fill="${dark}" opacity="0.32"/>
    <ellipse cx="20" cy="6" rx="7" ry="2.2" fill="#C4B6A4" stroke="#6E6254" stroke-width="0.7"/>
    <ellipse cx="20" cy="6" rx="3.4" ry="1.1" fill="#3B332C"/>
    <path d="M12 12 L28 17 M11 19 L29 24 M10 26 L30 31 M28 11 L11 17 M29 18 L10 24 M30 25 L9.5 31" stroke="${lineCol}" stroke-width="0.85" stroke-linecap="round" opacity="0.55"/>
  </svg>`;
}

// =========================================================================
// MOLDE TÉCNICO DE PIEZAS 2D ("PATTERN PIECE LAYOUT": Delantero / Espalda / Manga)
// =========================================================================
export function renderPatternPiecesCanvas(canvas: HTMLCanvasElement) {
  const w = 640;
  const h = 210;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const textures = build3dGarmentTextures();
  const isOpen = ['cardigan', 'shawl', 'bolero'].includes(state.sweaterType);
  const isAccessory = ['beanie', 'mittens', 'socks'].includes(state.sweaterType);
  const hasSleeves = !isAccessory && !['vest', 'poncho'].includes(state.sweaterType);

  const totalSts = Math.round(state.measurements.widthCm * (state.measurements.stsPer10 / 10));
  const totalRows = Math.round(state.measurements.lengthCm * (state.measurements.rowsPer10 / 10));
  const textColor = state.studioDarkMode ? '#D8DCE3' : '#364966';
  const mutedColor = state.studioDarkMode ? '#8D95A5' : '#6D6861';

  const drawPiece = (
    label: string,
    sub: string,
    cx: number,
    pw: number,
    ph: number,
    buildPath: (p: Path2D, x: number, y: number, w: number, h: number) => void,
    srcImg: HTMLCanvasElement,
    sx: number,
    sw: number
  ) => {
    const x = cx - pw * 0.5;
    const y = 26;
    const path = new Path2D();
    buildPath(path, x, y, pw, ph);

    ctx.save();
    ctx.clip(path);
    ctx.drawImage(srcImg, sx, 0, sw, srcImg.height, x, y, pw, ph - 12);
    ctx.fillStyle = state.zones.rib;
    ctx.fillRect(x, y + ph - 12, pw, 12);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = state.studioDarkMode ? 'rgba(255,255,255,0.28)' : 'rgba(43,41,39,0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke(path);
    ctx.fillStyle = textColor;
    ctx.font = 'bold 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, y + ph + 16);
    ctx.fillStyle = mutedColor;
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText(sub, cx, y + ph + 30);
    ctx.restore();
  };

  const frontW = Math.round(textures.torsoAlbedo.width * 0.5);
  const halfFrontW = Math.round(frontW * 0.5);

  if (isAccessory) {
    drawPiece(
      'Pieza Principal',
      `${state.patternCols}×${state.patternRows} pts`,
      w * 0.5,
      140,
      140,
      (p, x, y, bw, bh) => {
        p.moveTo(x + 12, y + bh);
        p.quadraticCurveTo(x, y + bh * 0.35, x + bw * 0.5, y);
        p.quadraticCurveTo(x + bw, y + bh * 0.35, x + bw - 12, y + bh);
        p.closePath();
      },
      textures.torsoAlbedo,
      0,
      frontW
    );
    return;
  }

  // Delantero (o dos mitades si Cárdigan)
  if (isOpen) {
    drawPiece(
      'Delantero Izq.',
      `${Math.round(totalSts * 0.5)} pts × ${totalRows} f`,
      98,
      62,
      138,
      (p, x, y, bw, bh) => {
        p.moveTo(x + 8, y);
        p.lineTo(x + bw * 0.68, y);
        p.lineTo(x + bw, y + 34);
        p.lineTo(x + bw, y + bh);
        p.lineTo(x, y + bh);
        p.lineTo(x, y + 40);
        p.closePath();
      },
      textures.torsoAlbedo,
      0,
      halfFrontW
    );
    drawPiece(
      'Delantero Der.',
      `${Math.round(totalSts * 0.5)} pts × ${totalRows} f`,
      188,
      62,
      138,
      (p, x, y, bw, bh) => {
        p.moveTo(x + bw * 0.32, y);
        p.lineTo(x + bw - 8, y);
        p.lineTo(x + bw, y + 40);
        p.lineTo(x + bw, y + bh);
        p.lineTo(x, y + bh);
        p.lineTo(x, y + 34);
        p.closePath();
      },
      textures.torsoAlbedo,
      halfFrontW,
      halfFrontW
    );
  } else {
    drawPiece(
      'Delantero',
      `${totalSts} pts · ${state.measurements.widthCm} cm`,
      150,
      126,
      138,
      (p, x, y, bw, bh) => {
        p.moveTo(x + bw * 0.25, y);
        p.quadraticCurveTo(x + bw * 0.5, y + 22, x + bw * 0.75, y);
        p.lineTo(x + bw * 0.94, y + 12);
        p.quadraticCurveTo(x + bw * 0.88, y + 38, x + bw, y + 48);
        p.lineTo(x + bw - 2, y + bh);
        p.lineTo(x + 2, y + bh);
        p.lineTo(x, y + 48);
        p.quadraticCurveTo(x + bw * 0.12, y + 38, x + bw * 0.06, y + 12);
        p.closePath();
      },
      textures.torsoAlbedo,
      0,
      frontW
    );
  }

  // Espalda
  drawPiece(
    'Espalda',
    `${totalSts} pts · ${state.measurements.lengthCm} cm`,
    340,
    126,
    138,
    (p, x, y, bw, bh) => {
      p.moveTo(x + bw * 0.28, y);
      p.quadraticCurveTo(x + bw * 0.5, y + 8, x + bw * 0.72, y);
      p.lineTo(x + bw * 0.94, y + 12);
      p.quadraticCurveTo(x + bw * 0.88, y + 38, x + bw, y + 48);
      p.lineTo(x + bw - 2, y + bh);
      p.lineTo(x + 2, y + bh);
      p.lineTo(x, y + 48);
      p.quadraticCurveTo(x + bw * 0.12, y + 38, x + bw * 0.06, y + 12);
      p.closePath();
    },
    textures.torsoAlbedo,
    frontW,
    frontW
  );

  // Manga (x2)
  if (hasSleeves) {
    drawPiece(
      'Mangas (×2)',
      `~${Math.round(state.measurements.lengthCm * 0.9)} cm largo`,
      525,
      106,
      138,
      (p, x, y, bw, bh) => {
        p.moveTo(x + bw * 0.34, y);
        p.quadraticCurveTo(x + bw * 0.5, y - 6, x + bw * 0.66, y);
        p.quadraticCurveTo(x + bw, y + 26, x + bw - 8, y + bh * 0.45);
        p.lineTo(x + bw * 0.76, y + bh);
        p.lineTo(x + bw * 0.24, y + bh);
        p.lineTo(x + 8, y + bh * 0.45);
        p.quadraticCurveTo(x, y + 26, x + bw * 0.34, y);
        p.closePath();
      },
      textures.sleeveAlbedo,
      0,
      textures.sleeveAlbedo.width
    );
  }
}
