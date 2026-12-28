import { TEMPLATES } from '../data/templates';
import { state } from '../state/store';
import { shadeColor } from './color';
import { buildGarmentGeometry, type GarmentGeometry } from './garmentGeometry';

let cachedTileCanvas: HTMLCanvasElement | null = null;
let cachedTileKey = '';
let cachedTrimTileCanvas: HTMLCanvasElement | null = null;
let cachedTrimTileKey = '';
let cachedOverlayTile: HTMLCanvasElement | null = null;
let cachedOverlayKey = '';
let cachedFiberTile: HTMLCanvasElement | null = null;

export function getGaugeMetrics() {
  const sts10 = Math.max(8, state.measurements.stsPer10 || 22);
  const rows10 = Math.max(10, state.measurements.rowsPer10 || 28);
  const gaugeBoost = state.gauge === 'chunky' ? 1.28 : state.gauge === 'fine' ? 0.84 : 1.0;
  const cellW = Math.max(2.8, Math.min(8.5, (22 / sts10) * 4.0 * gaugeBoost));
  const cellH = Math.max(2.8, Math.min(9.0, cellW * (sts10 / rows10) * 1.12));
  return { sts10, rows10, cellW, cellH };
}

function getWoolSurfacePitch(): { loopW: number; loopH: number } {
  const sts10 = Math.max(8, state.measurements.stsPer10 || 22);
  const gaugeBaseW = state.gauge === 'chunky' ? 12.0 : state.gauge === 'fine' ? 6.8 : 8.8;
  const loopW = Math.max(6.2, Math.min(13.5, gaugeBaseW * Math.pow(22 / sts10, 0.28)));
  const loopH = Math.round(loopW * 1.18 * 10) / 10;
  return { loopW, loopH };
}

function getEffectiveYarnAlpha(): number {
  if (!state.realisticTexture) return 0;
  return Math.max(0, Math.min(1, state.yarnLook / 100));
}

// Dibuja un punto de jersey en V real con volumen tridimensional de hebra, sombra de surco y brillo de torsión
export function drawVStitch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colorHex: string,
  alpha: number
) {
  if (alpha <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const lw = Math.max(0.75, Math.min(2.6, w * 0.24));

  // 1. Sombra de surco vertical entre columnas y hueco bajo la V
  ctx.strokeStyle = shadeColor(colorHex, -42);
  ctx.lineWidth = lw * 1.25;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.14, y + h * 0.12);
  ctx.quadraticCurveTo(x + w * 0.26, y + h * 0.62, x + w * 0.5, y + h * 0.94);
  ctx.quadraticCurveTo(x + w * 0.74, y + h * 0.62, x + w * 0.86, y + h * 0.12);
  ctx.stroke();

  // 2. Brillo superior de las patas izquierda y derecha de la hebra retorcida
  ctx.strokeStyle = shadeColor(colorHex, 34);
  ctx.lineWidth = lw * 0.76;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.2, y + h * 0.14);
  ctx.quadraticCurveTo(x + w * 0.3, y + h * 0.5, x + w * 0.44, y + h * 0.74);
  ctx.moveTo(x + w * 0.8, y + h * 0.14);
  ctx.quadraticCurveTo(x + w * 0.7, y + h * 0.5, x + w * 0.56, y + h * 0.74);
  ctx.stroke();

  ctx.restore();
}

// Micro-fibra orgánica de lana hilada para evitar superficies planas plásticas
function createWoolFiberNoiseTile(): HTMLCanvasElement {
  if (cachedFiberTile) return cachedFiberTile;
  const size = 84;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const ctx = tile.getContext('2d')!;

  // Semilla determinista suave (lana cardada con micro-hebras claras y oscuras)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 240; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 2.5 + rand() * 4.5;
    const light = rand() > 0.48;
    ctx.strokeStyle = light ? 'rgba(255,250,242,0.13)' : 'rgba(32,20,10,0.09)';
    ctx.lineWidth = 0.65 + rand() * 0.45;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(
      px + Math.cos(ang + 0.35) * len * 0.5,
      py + Math.sin(ang + 0.35) * len * 0.5,
      px + Math.cos(ang) * len,
      py + Math.sin(ang) * len
    );
    ctx.stroke();
  }

  cachedFiberTile = tile;
  return tile;
}

// Tile maestro de tejido en V 3D sobre la prenda (escala Fina / Media / Gruesa + Yarn-Look)
function createKnitOverlayPattern(loopW: number, loopH: number, yarnFactor: number): HTMLCanvasElement {
  const key = `wool2|${loopW.toFixed(1)}x${loopH.toFixed(1)}|${yarnFactor.toFixed(2)}`;
  if (cachedOverlayTile && cachedOverlayKey === key) return cachedOverlayTile;

  const cw = Math.max(6, Math.round(loopW));
  const ch = Math.max(7, Math.round(loopH));
  const tile = document.createElement('canvas');
  tile.width = cw * 2;
  tile.height = ch * 2;
  const ctx = tile.getContext('2d')!;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawPlumpLoop = (ox: number, oy: number, w: number, h: number, jitter: number) => {
    const f = yarnFactor;

    // Surco sombreado lateral entre columnas (wale shadow)
    ctx.strokeStyle = `rgba(22, 14, 7, ${(0.24 * f).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.8, w * 0.14);
    ctx.beginPath();
    ctx.moveTo(ox + 0.3, oy);
    ctx.lineTo(ox + 0.3, oy + h);
    ctx.stroke();

    // Sombra profunda del bucle encastrado en V
    ctx.strokeStyle = `rgba(18, 11, 5, ${(0.34 * f).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.1, w * 0.34);
    ctx.beginPath();
    ctx.moveTo(ox + w * (0.14 + jitter), oy + h * 0.08);
    ctx.bezierCurveTo(
      ox + w * 0.12,
      oy + h * 0.56,
      ox + w * 0.38,
      oy + h * 0.9,
      ox + w * 0.5,
      oy + h * 1.02
    );
    ctx.moveTo(ox + w * (0.86 - jitter), oy + h * 0.08);
    ctx.bezierCurveTo(
      ox + w * 0.88,
      oy + h * 0.56,
      ox + w * 0.62,
      oy + h * 0.9,
      ox + w * 0.5,
      oy + h * 1.02
    );
    ctx.stroke();

    // Volumen medio-tono lateral que redondea la hebra
    ctx.strokeStyle = `rgba(255, 250, 240, ${(0.22 * f).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.95, w * 0.28);
    ctx.beginPath();
    ctx.moveTo(ox + w * 0.22, oy + h * 0.08);
    ctx.quadraticCurveTo(ox + w * 0.25, oy + h * 0.52, ox + w * 0.46, oy + h * 0.84);
    ctx.moveTo(ox + w * 0.78, oy + h * 0.08);
    ctx.quadraticCurveTo(ox + w * 0.75, oy + h * 0.52, ox + w * 0.54, oy + h * 0.84);
    ctx.stroke();

    // Brillo especular controlado (evita lavar negros profundos)
    ctx.strokeStyle = `rgba(255, 255, 252, ${(0.24 * f).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.65, w * 0.14);
    ctx.beginPath();
    ctx.moveTo(ox + w * 0.21, oy + h * 0.13);
    ctx.quadraticCurveTo(ox + w * 0.24, oy + h * 0.45, ox + w * 0.39, oy + h * 0.68);
    ctx.moveTo(ox + w * 0.75, oy + h * 0.15);
    ctx.quadraticCurveTo(ox + w * 0.72, oy + h * 0.42, ox + w * 0.61, oy + h * 0.62);
    ctx.stroke();

    // Ticks sutiles de torsión de hebra (2 cabos hilados)
    if (w >= 7.5 && f > 0.3) {
      ctx.strokeStyle = `rgba(18, 12, 6, ${(0.22 * f).toFixed(3)})`;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(ox + w * 0.17, oy + h * 0.36);
      ctx.lineTo(ox + w * 0.32, oy + h * 0.46);
      ctx.moveTo(ox + w * 0.83, oy + h * 0.36);
      ctx.lineTo(ox + w * 0.68, oy + h * 0.46);
      ctx.stroke();
    }
  };

  for (let row = -1; row <= 2; row++) {
    for (let col = 0; col < 2; col++) {
      const jitter = ((row + col) & 1) === 0 ? 0.01 : -0.01;
      drawPlumpLoop(col * cw, row * ch, cw, ch, jitter);
    }
  }

  cachedOverlayTile = tile;
  cachedOverlayKey = key;
  return tile;
}

function createJacquardPattern(cellW: number, cellH: number): HTMLCanvasElement {
  const cols = state.patternCols || 16;
  const rows = state.patternRows || 16;
  const yarnAlpha = getEffectiveYarnAlpha() * 0.56;
  const key = `${cols}x${rows}|${cellW.toFixed(2)}x${cellH.toFixed(2)}|${yarnAlpha.toFixed(2)}|${state.jqColors.join(',')}`;

  if (!state.tileDirty && cachedTileCanvas && cachedTileKey === key) {
    return cachedTileCanvas;
  }

  const tile = document.createElement('canvas');
  const w = Math.max(1, Math.round(cols * cellW));
  const h = Math.max(1, Math.round(rows * cellH));
  tile.width = w;
  tile.height = h;
  const tctx = tile.getContext('2d')!;
  const cw = w / cols;
  const ch = h / rows;

  tctx.fillStyle = state.jqColors[0] || state.zones.body;
  tctx.fillRect(0, 0, w, h);

  // Encastre real en V entre filas consecutivas de Jacquard
  const overlap = yarnAlpha > 0.12 && cw >= 3.2 ? ch * 0.18 : 0;
  for (let r = 0; r < rows; r++) {
    const row = state.patternGrid[r];
    if (!row) continue;
    for (let c = 0; c < cols; c++) {
      const idx = row[c] !== undefined ? row[c] : 0;
      const color = state.jqColors[idx] || state.jqColors[0] || state.zones.body;
      const x = c * cw;
      const y = r * ch;
      tctx.fillStyle = color;
      if (overlap > 0) {
        tctx.beginPath();
        tctx.moveTo(x, y);
        tctx.lineTo(x + cw + 0.3, y);
        tctx.lineTo(x + cw + 0.3, y + ch);
        tctx.lineTo(x + cw * 0.5, y + ch + overlap);
        tctx.lineTo(x, y + ch);
        tctx.closePath();
        tctx.fill();
      } else {
        tctx.fillRect(x, y, Math.ceil(cw + 0.3), Math.ceil(ch + 0.3));
      }
      if (yarnAlpha > 0.02 && cw >= 3.0 && ch >= 3.0) {
        drawVStitch(tctx, x, y, cw, ch, color, yarnAlpha);
      }
    }
  }

  cachedTileCanvas = tile;
  cachedTileKey = key;
  state.tileDirty = false;
  return tile;
}

function createTrimPattern(cellW: number, cellH: number): HTMLCanvasElement {
  if (!state.trimTemplateId) return createJacquardPattern(cellW, cellH);
  const tpl = TEMPLATES.find((t) => t.id === state.trimTemplateId);
  if (!tpl) return createJacquardPattern(cellW, cellH);

  const yarnAlpha = getEffectiveYarnAlpha() * 0.54;
  const key = `trim:${tpl.id}|${cellW.toFixed(2)}|${yarnAlpha.toFixed(2)}|${state.jqColors.slice(0, 5).join(',')}`;
  if (cachedTrimTileCanvas && cachedTrimTileKey === key) return cachedTrimTileCanvas;

  const rows = tpl.rows.length;
  const cols = tpl.rows[0].length;
  const tile = document.createElement('canvas');
  const w = Math.max(1, Math.round(cols * cellW));
  const h = Math.max(1, Math.round(rows * cellH));
  tile.width = w;
  tile.height = h;
  const tctx = tile.getContext('2d')!;
  const cw = w / cols;
  const ch = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = parseInt(tpl.rows[r][c], 10) || 0;
      const color = state.jqColors[idx] || state.jqColors[0] || state.zones.body;
      const x = c * cw;
      const y = r * ch;
      tctx.fillStyle = color;
      tctx.fillRect(x, y, Math.ceil(cw + 0.3), Math.ceil(ch + 0.3));
      if (yarnAlpha > 0.02 && cw >= 3.0 && ch >= 3.0) {
        drawVStitch(tctx, x, y, cw, ch, color, yarnAlpha);
      }
    }
  }

  cachedTrimTileCanvas = tile;
  cachedTrimTileKey = key;
  return tile;
}

// Elástico acanalado 2×2 real: columnas en relieve con micro-puntos V y valles profundos
function drawRibTexture(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  x0: number,
  x1: number,
  ribColor: string,
  spacing: number,
  yarnFactor: number,
  yTop = 0,
  yBot = 700
) {
  if (yarnFactor <= 0.05) return;
  ctx.save();
  ctx.clip(path);

  const pitch = Math.max(4.5, spacing);
  const f = 0.45 + yarnFactor * 0.55;
  const colHighlight = shadeColor(ribColor, 22);
  const valleyDark = shadeColor(ribColor, -34);

  for (let x = x0; x <= x1; x += pitch) {
    // Pilar acanalado elevado
    ctx.fillStyle = colHighlight;
    ctx.globalAlpha = 0.24 * f;
    ctx.fillRect(x + pitch * 0.14, yTop, pitch * 0.46, yBot - yTop);

    // Surco del revés entre costillas
    ctx.fillStyle = valleyDark;
    ctx.globalAlpha = 0.34 * f;
    ctx.fillRect(x + pitch * 0.68, yTop, pitch * 0.28, yBot - yTop);

    // Pequeños chevrones de punto tejido a lo largo de la costilla
    ctx.strokeStyle = 'rgba(255,252,245,0.22)';
    ctx.globalAlpha = 0.65 * f;
    ctx.lineWidth = 0.7;
    const stepY = pitch * 1.15;
    for (let y = yTop; y <= yBot; y += stepY) {
      ctx.beginPath();
      ctx.moveTo(x + pitch * 0.16, y);
      ctx.lineTo(x + pitch * 0.37, y + stepY * 0.48);
      ctx.lineTo(x + pitch * 0.58, y);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function fillPathWithPattern(
  ctx: CanvasRenderingContext2D,
  clipPath: Path2D,
  patCanvas: HTMLCanvasElement,
  bounds: { x: number; y: number; w: number; h: number },
  originX: number,
  originY: number
) {
  ctx.save();
  ctx.clip(clipPath);
  const pattern = ctx.createPattern(patCanvas, 'repeat');
  if (pattern) {
    ctx.translate(originX, originY);
    ctx.fillStyle = pattern;
    ctx.fillRect(bounds.x - originX, bounds.y - originY, bounds.w + 40, bounds.h + 40);
  }
  ctx.restore();
}

function drawFreeMotif(ctx: CanvasRenderingContext2D, geom: GarmentGeometry) {
  const cols = state.patternCols || 16;
  const rows = state.patternRows || 16;
  if (!state.patternGrid.length) {
    state.lastMotifRect = null;
    return;
  }

  const sts10 = Math.max(8, state.measurements.stsPer10 || 22);
  const rows10 = Math.max(10, state.measurements.rowsPer10 || 28);

  const widthCm = state.motifPos.matchGauge
    ? (cols * 10) / sts10
    : Math.max(4, Math.min(65, state.motifPos.widthCm || 14.5));
  const heightCm = state.motifPos.matchGauge
    ? (rows * 10) / rows10
    : widthCm * (rows / Math.max(1, cols)) * (sts10 / rows10);

  const motifW = Math.max(18, widthCm * geom.pxPerCm);
  const motifH = Math.max(18, heightCm * geom.pxPerCm);

  const minCenterX = geom.bodyBox.left;
  const maxCenterX = geom.bodyBox.right;
  const bodyTopY = geom.bodyBox.top;
  const bodyBotY = Math.max(geom.bodyBox.top + 40, geom.bodyBox.bottom - geom.bodyBox.ribH);

  const centerX = minCenterX + state.motifPos.x * (maxCenterX - minCenterX);
  const centerY = bodyTopY + state.motifPos.y * (bodyBotY - bodyTopY);
  const left = centerX - motifW * 0.5;
  const top = centerY - motifH * 0.5;

  state.lastMotifRect = {
    left,
    top,
    width: motifW,
    height: motifH,
    centerX,
    centerY,
    minCenterX,
    maxCenterX,
    bodyTopY,
    bodyBotY,
    widthCm,
    heightCm,
  };

  const cw = motifW / cols;
  const ch = motifH / rows;
  const clipPath = state.motifPos.allowOnSleeves && geom.hasSleeves ? geom.bodyPlusSleevesPath : geom.bodyPath;
  const yarnAlpha = getEffectiveYarnAlpha() * 0.5;
  const useVOverlap = yarnAlpha > 0.1 && cw >= 2.6 && ch >= 2.6;

  ctx.save();
  ctx.clip(clipPath);
  for (let r = 0; r < rows; r++) {
    const row = state.patternGrid[r];
    if (!row) continue;
    for (let c = 0; c < cols; c++) {
      const idx = row[c] !== undefined ? row[c] : 0;
      if (state.motifPos.transparentBg && idx === 0) continue;
      const color = state.jqColors[idx] || state.jqColors[0] || state.zones.body;
      const x = left + c * cw;
      const y = top + r * ch;
      ctx.fillStyle = color;
      if (useVOverlap) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + cw + 0.35, y);
        ctx.lineTo(x + cw + 0.35, y + ch);
        ctx.lineTo(x + cw * 0.5, y + ch + ch * 0.18);
        ctx.lineTo(x, y + ch);
        ctx.closePath();
        ctx.fill();
        drawVStitch(ctx, x, y, cw, ch, color, yarnAlpha);
      } else {
        ctx.fillRect(x, y, cw + 0.4, ch + 0.4);
      }
    }
  }
  ctx.restore();

  if (state.hoveredMotif || state.isDraggingMotif) {
    ctx.save();
    ctx.strokeStyle = '#C2593F';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(left - 2, top - 2, motifW + 4, motifH + 4);
    ctx.setLineDash([]);
    const corners = [
      [left - 2, top - 2],
      [left + motifW + 2, top - 2],
      [left - 2, top + motifH + 2],
      [left + motifW + 2, top + motifH + 2],
    ];
    ctx.fillStyle = '#FDFBF7';
    corners.forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();
  }
}

function drawPlacementJacquard(ctx: CanvasRenderingContext2D, geom: GarmentGeometry, w: number, h: number) {
  const p = state.placement;
  if (p === 'none') {
    state.lastMotifRect = null;
    return;
  }
  if (p === 'big_center') {
    drawFreeMotif(ctx, geom);
    return;
  }
  state.lastMotifRect = null;

  const { cellW, cellH } = getGaugeMetrics();
  const tile = createJacquardPattern(cellW, cellH);
  const trimTile = createTrimPattern(cellW, cellH);
  const bounds = { x: 0, y: 0, w, h };
  const bb = geom.bodyBox;
  const bandH = Math.max(36, tile.height);
  const originX = geom.cx - tile.width * 0.5;

  if (geom.isAccessory) {
    if (p === 'hem_cuffs') {
      const band = new Path2D();
      band.rect(0, bb.bottom - bb.ribH - bandH, w, bandH);
      ctx.save();
      ctx.clip(geom.bodyPath);
      fillPathWithPattern(ctx, band, trimTile, bounds, originX, bb.bottom - bb.ribH - bandH);
      ctx.restore();
    } else if (p === 'chest_band' || p === 'yoke') {
      const band = new Path2D();
      band.rect(0, bb.top + bb.height * 0.25, w, bandH * 1.15);
      ctx.save();
      ctx.clip(geom.bodyPath);
      fillPathWithPattern(ctx, band, tile, bounds, originX, bb.top + bb.height * 0.25);
      ctx.restore();
    } else {
      fillPathWithPattern(ctx, geom.bodyPath, tile, bounds, originX, bb.top);
    }
    return;
  }

  const drawHorizontalBand = (clipPath: Path2D, yTop: number, height: number, useTrim = false) => {
    const bandPath = new Path2D();
    bandPath.rect(0, yTop, w, height);
    ctx.save();
    ctx.clip(clipPath);
    fillPathWithPattern(ctx, bandPath, useTrim ? trimTile : tile, bounds, originX, yTop);
    ctx.restore();
  };

  const drawCuffBands = () => {
    if (!state.cuffBandMatch || !geom.hasSleeves) return;
    const cuffBandH = Math.min(bandH, 44);
    geom.cuffBands.forEach((cb) => {
      ctx.save();
      ctx.clip(geom.sleevesPath);
      const sub = new Path2D();
      sub.rect(cb.cx - 72, cb.cy - cuffBandH * 0.5, 144, cuffBandH);
      fillPathWithPattern(ctx, sub, trimTile, bounds, cb.cx - trimTile.width * 0.5, cb.cy - cuffBandH * 0.5);
      ctx.restore();
    });
  };

  if (p === 'yoke') {
    const yokeH = Math.min(bb.height * 0.44, Math.max(bandH * 1.15, 86));
    if (geom.type === 'lopapeysa' || geom.isPoncho) {
      const yokeArc = new Path2D();
      yokeArc.moveTo(geom.cx - bb.width * 0.85, bb.top - 10);
      yokeArc.lineTo(geom.cx + bb.width * 0.85, bb.top - 10);
      yokeArc.lineTo(geom.cx + bb.width * 0.85, bb.top + yokeH);
      yokeArc.quadraticCurveTo(geom.cx, bb.top + yokeH + 74, geom.cx - bb.width * 0.85, bb.top + yokeH);
      yokeArc.closePath();
      ctx.save();
      ctx.clip(geom.bodyPlusSleevesPath);
      fillPathWithPattern(ctx, yokeArc, tile, bounds, originX, bb.top + 28);
      ctx.restore();
    } else {
      drawHorizontalBand(geom.bodyPlusSleevesPath, bb.top + 24, yokeH);
    }
    drawCuffBands();
  } else if (p === 'chest_band') {
    drawHorizontalBand(geom.bodyPlusSleevesPath, bb.top + bb.height * 0.28, Math.min(bandH, bb.height * 0.34));
    drawCuffBands();
  } else if (p === 'double_band') {
    const bh = Math.min(bandH, bb.height * 0.24);
    drawHorizontalBand(geom.bodyPlusSleevesPath, bb.top + bb.height * 0.2, bh);
    drawHorizontalBand(geom.bodyPath, bb.bottom - bb.ribH - bh - 24, bh, Boolean(state.trimTemplateId));
    drawCuffBands();
  } else if (p === 'triple_band') {
    const bh = Math.min(bandH * 0.85, bb.height * 0.19);
    drawHorizontalBand(geom.bodyPlusSleevesPath, bb.top + bb.height * 0.14, bh);
    drawHorizontalBand(geom.bodyPath, bb.top + bb.height * 0.42, bh);
    drawHorizontalBand(geom.bodyPath, bb.bottom - bb.ribH - bh - 12, bh, Boolean(state.trimTemplateId));
  } else if (p === 'shoulders_cap') {
    drawHorizontalBand(geom.bodyPlusSleevesPath, bb.top - 6, Math.min(bb.height * 0.28, 92));
  } else if (p === 'upper_half') {
    drawHorizontalBand(geom.bodyPlusSleevesPath, bb.top - 6, bb.height * 0.48);
  } else if (p === 'lower_half') {
    drawHorizontalBand(geom.bodyPlusSleevesPath, bb.top + bb.height * 0.48, bb.height * 0.56);
  } else if (p === 'allover') {
    fillPathWithPattern(ctx, geom.bodyPlusSleevesPath, tile, bounds, originX, bb.top);
  } else if (p === 'argyle_front') {
    fillPathWithPattern(ctx, geom.bodyPath, tile, bounds, originX, bb.top);
  } else if (p === 'sleeves_only') {
    if (geom.hasSleeves) {
      fillPathWithPattern(ctx, geom.sleevesPath, tile, bounds, originX, bb.top);
    } else {
      drawHorizontalBand(geom.bodyPath, bb.top + bb.height * 0.25, bandH);
    }
  } else if (p === 'vertical_panels') {
    const panelW = Math.max(36, bb.width * 0.22);
    const panels = new Path2D();
    panels.rect(bb.left + bb.width * 0.12, bb.top, panelW, bb.height);
    panels.rect(bb.right - bb.width * 0.12 - panelW, bb.top, panelW, bb.height);
    ctx.save();
    ctx.clip(geom.bodyPath);
    fillPathWithPattern(ctx, panels, tile, bounds, originX, bb.top);
    ctx.restore();
  } else if (p === 'center_stripe') {
    const stripeW = Math.max(46, bb.width * 0.3);
    const stripe = new Path2D();
    stripe.rect(geom.cx - stripeW * 0.5, bb.top, stripeW, bb.height);
    ctx.save();
    ctx.clip(geom.bodyPath);
    fillPathWithPattern(ctx, stripe, tile, bounds, geom.cx - tile.width * 0.5, bb.top);
    ctx.restore();
  } else if (p === 'diagonal_sash') {
    ctx.save();
    ctx.clip(geom.bodyPlusSleevesPath);
    const sash = new Path2D();
    sash.moveTo(bb.left - 120, bb.top + bb.height * 0.72);
    sash.lineTo(bb.right + 120, bb.top + bb.height * 0.06);
    sash.lineTo(bb.right + 120, bb.top + bb.height * 0.36);
    sash.lineTo(bb.left - 120, bb.top + bb.height * 1.02);
    sash.closePath();
    fillPathWithPattern(ctx, sash, tile, bounds, originX, bb.top);
    ctx.restore();
  } else if (p === 'hem_cuffs') {
    const bh = Math.min(bandH, bb.height * 0.26);
    drawHorizontalBand(geom.bodyPath, bb.bottom - bb.ribH - bh, bh, Boolean(state.trimTemplateId));
    drawCuffBands();
  } else if (p === 'combo') {
    const yokeH = Math.min(bb.height * 0.3, bandH);
    const hemH = Math.min(bb.height * 0.2, bandH * 0.85);
    drawHorizontalBand(geom.bodyPlusSleevesPath, bb.top + 26, yokeH);
    drawHorizontalBand(geom.bodyPath, bb.bottom - bb.ribH - hemH, hemH, Boolean(state.trimTemplateId));
    drawCuffBands();
  }
}

function drawMeasureGuides(ctx: CanvasRenderingContext2D, geom: GarmentGeometry, w: number) {
  if (!state.showMeasureGuides || geom.isAccessory) return;
  const bb = geom.bodyBox;
  const widthLabel = `${state.measurements.widthCm} cm`;
  const lengthLabel = `${state.measurements.lengthCm} cm`;
  const lineColor = '#364966';

  ctx.save();
  ctx.strokeStyle = lineColor;
  ctx.fillStyle = lineColor;
  ctx.lineWidth = 1.4;
  ctx.font = 'bold 12px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const drawArrowHead = (x: number, y: number, ang: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-7, -3.8);
    ctx.lineTo(-7, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const hy = bb.bottom + (geom.hasFringes ? 44 : 24);
  ctx.setLineDash([4, 3]);
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(bb.left, bb.bottom + 4);
  ctx.lineTo(bb.left, hy + 5);
  ctx.moveTo(bb.right, bb.bottom + 4);
  ctx.lineTo(bb.right, hy + 5);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.92;

  ctx.beginPath();
  ctx.moveTo(bb.left + 2, hy);
  ctx.lineTo(bb.right - 2, hy);
  ctx.stroke();
  drawArrowHead(bb.left + 1, hy, Math.PI);
  drawArrowHead(bb.right - 1, hy, 0);

  const hw = ctx.measureText(widthLabel).width + 14;
  ctx.fillStyle = '#FAF7F2';
  ctx.fillRect(geom.cx - hw * 0.5, hy - 10, hw, 20);
  ctx.fillStyle = lineColor;
  ctx.fillText(widthLabel, geom.cx, hy);

  const vx = Math.min(w - 30, geom.totalRight + 24);
  ctx.setLineDash([4, 3]);
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(geom.bodyBox.right + 4, bb.top);
  ctx.lineTo(vx + 5, bb.top);
  ctx.moveTo(geom.bodyBox.right + 4, bb.bottom);
  ctx.lineTo(vx + 5, bb.bottom);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.92;

  ctx.beginPath();
  ctx.moveTo(vx, bb.top + 2);
  ctx.lineTo(vx, bb.bottom - 2);
  ctx.stroke();
  drawArrowHead(vx, bb.top + 1, -Math.PI * 0.5);
  drawArrowHead(vx, bb.bottom - 1, Math.PI * 0.5);

  ctx.save();
  ctx.translate(vx, (bb.top + bb.bottom) * 0.5);
  ctx.rotate(-Math.PI * 0.5);
  const lw = ctx.measureText(lengthLabel).width + 14;
  ctx.fillStyle = '#FAF7F2';
  ctx.fillRect(-lw * 0.5, -10, lw, 20);
  ctx.fillStyle = lineColor;
  ctx.fillText(lengthLabel, 0, 0);
  ctx.restore();

  ctx.restore();
}

function drawFluffyPomPom(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, baseHex: string, yarnFactor: number) {
  ctx.save();
  ctx.shadowColor = 'rgba(25, 18, 12, 0.24)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 5;

  // Base esférica del pompón
  const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.15, x, y, r);
  grad.addColorStop(0, shadeColor(baseHex, 24));
  grad.addColorStop(0.65, baseHex);
  grad.addColorStop(1, shadeColor(baseHex, -28));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Mechones radiales de lana esponjosa
  const tufts = 28;
  ctx.save();
  for (let i = 0; i < tufts; i++) {
    const ang = (i / tufts) * Math.PI * 2;
    const tr = r * (0.76 + (i % 3) * 0.13);
    const tx = x + Math.cos(ang) * tr;
    const ty = y + Math.sin(ang) * tr;
    const puffR = r * (0.22 + ((i * 7) % 4) * 0.03);
    ctx.fillStyle = i % 3 === 0 ? shadeColor(baseHex, 20) : i % 3 === 1 ? baseHex : shadeColor(baseHex, -18);
    ctx.beginPath();
    ctx.arc(tx, ty, puffR, 0, Math.PI * 2);
    ctx.fill();
    if (yarnFactor > 0.2) {
      ctx.strokeStyle = shadeColor(baseHex, -32);
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTexturedButton(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, btnColor: string) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.32)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;

  const rimGrad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  rimGrad.addColorStop(0, shadeColor(btnColor, 28));
  rimGrad.addColorStop(0.75, btnColor);
  rimGrad.addColorStop(1, shadeColor(btnColor, -30));
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  // Borde hendido interno del botón
  ctx.strokeStyle = shadeColor(btnColor, -36);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = shadeColor(btnColor, -10);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.68, 0, Math.PI * 2);
  ctx.fill();

  // 4 ojales y puntada en X de hilo
  const o = r * 0.26;
  ctx.fillStyle = '#1E1814';
  [
    [x - o, y - o],
    [x + o, y - o],
    [x - o, y + o],
    [x + o, y + o],
  ].forEach(([hx, hy]) => {
    ctx.beginPath();
    ctx.arc(hx, hy, Math.max(0.9, r * 0.12), 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.strokeStyle = shadeColor(btnColor, 44);
  ctx.lineWidth = Math.max(0.9, r * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - o, y - o);
  ctx.lineTo(x + o, y + o);
  ctx.moveTo(x + o, y - o);
  ctx.lineTo(x - o, y + o);
  ctx.stroke();
  ctx.restore();
}

export function renderSweaterCanvas(sweaterCanvas: HTMLCanvasElement) {
  const w = 640;
  const h = 700;
  if (sweaterCanvas.width !== w || sweaterCanvas.height !== h) {
    sweaterCanvas.width = w;
    sweaterCanvas.height = h;
  }
  const ctx = sweaterCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const geom = buildGarmentGeometry(w, h);
  state.lastGeom = geom;

  const bodyColor = state.zones.body;
  const sleeveColor = state.sleevesSameAsBody ? state.zones.body : state.zones.sleeves;
  const ribColor = state.zones.rib;
  const btnColor = state.zones.buttons;
  const yarnFactor = getEffectiveYarnAlpha();
  const { loopW, loopH } = getWoolSurfacePitch();

  // 1. Sombra de estudio suave bajo la prenda
  ctx.save();
  ctx.shadowColor = 'rgba(38, 30, 22, 0.2)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = bodyColor;
  if (geom.hasHood) ctx.fill(geom.hoodPath);
  if (geom.hasSleeves) ctx.fill(geom.sleevesPath);
  ctx.fill(geom.bodyPath);
  if (geom.pompom) {
    ctx.beginPath();
    ctx.arc(geom.pompom.x, geom.pompom.y, geom.pompom.r * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2. Flecos anudados de poncho (capa trasera)
  if (geom.hasFringes) {
    ctx.save();
    ctx.lineCap = 'round';
    geom.fringes.forEach((f, idx) => {
      const col = idx % 2 === 0 ? ribColor : shadeColor(ribColor, -14);
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(f.x + 1, f.y1);
      ctx.quadraticCurveTo(f.x + ((idx % 3) - 1) * 2.5, (f.y1 + f.y2) * 0.5, f.x + 1, f.y2);
      ctx.stroke();

      ctx.strokeStyle = col;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y1);
      ctx.quadraticCurveTo(f.x + ((idx % 3) - 1) * 2.5, (f.y1 + f.y2) * 0.5, f.x, f.y2);
      ctx.stroke();
    });
    ctx.restore();
  }

  // 3. Capucha posterior y su interior profundo
  if (geom.hasHood) {
    ctx.fillStyle = bodyColor;
    ctx.fill(geom.hoodPath);
    ctx.fillStyle = shadeColor(bodyColor, -26);
    ctx.fill(geom.neckHolePath);
    ctx.strokeStyle = shadeColor(bodyColor, -28);
    ctx.lineWidth = 1.6;
    ctx.stroke(geom.hoodPath);
  }

  // 4. Espalda interior visible dentro del escote (antes de llenar cuerpo frontal)
  if (!geom.isAccessory && !geom.hasHood && geom.type !== 'turtleneck' && !geom.hasZipper) {
    ctx.save();
    ctx.fillStyle = shadeColor(ribColor, -26);
    ctx.fill(geom.neckBackPath);
    drawRibTexture(ctx, geom.neckBackPath, geom.neckLeftX - 18, geom.neckRightX + 18, shadeColor(ribColor, -20), 4.6, yarnFactor, geom.neckTopY - 20, geom.bodyBox.top + 40);
    ctx.fillStyle = shadeColor(bodyColor, -28);
    ctx.fill(geom.neckHolePath);
    ctx.restore();
  }

  // 5. Base de Mangas y Cuerpo + Jacquard Stranded / Foto→Punto
  if (geom.hasSleeves) {
    ctx.fillStyle = sleeveColor;
    ctx.fill(geom.sleevesPath);
  }
  ctx.fillStyle = bodyColor;
  ctx.fill(geom.bodyPath);

  drawPlacementJacquard(ctx, geom, w, h);

  // 6. CAPA MAESTRA DE LANA TRIDIMENSIONAL (soft-light preserva negros profundos y realza blancos/colores)
  if (yarnFactor > 0.03) {
    const knitTile = createKnitOverlayPattern(loopW, loopH, yarnFactor);
    const knitPat = ctx.createPattern(knitTile, 'repeat');
    const fiberTile = createWoolFiberNoiseTile();
    const fiberPat = ctx.createPattern(fiberTile, 'repeat');

    ctx.save();
    ctx.clip(geom.bodyPlusSleevesPath);
    if (knitPat) {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = knitPat;
      ctx.fillRect(0, 0, w, h);
      // Segunda pasada sutil en source-over para relieves nítidos incluso en blancos puros
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.38;
      ctx.fillRect(0, 0, w, h);
    }
    if (fiberPat) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, yarnFactor * 0.72);
      ctx.fillStyle = fiberPat;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    if (geom.hasHood) {
      ctx.save();
      ctx.clip(geom.hoodPath);
      if (knitPat) {
        ctx.globalCompositeOperation = 'soft-light';
        ctx.fillStyle = knitPat;
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.38;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
  }

  // 7. ILUMINACIÓN CILÍNDRICA 3D, PLIEGUES EN AXILAS Y COSTURAS ANATÓMICAS
  ctx.save();
  ctx.clip(geom.bodyPlusSleevesPath);

  // Volumen general del torso (luz cálida desde arriba-izquierda + caída cilíndrica)
  const bodyShade = ctx.createLinearGradient(geom.totalLeft, geom.bodyBox.top, geom.totalRight, geom.bodyBox.bottom);
  bodyShade.addColorStop(0, 'rgba(25, 18, 12, 0.09)');
  bodyShade.addColorStop(0.28, 'rgba(255, 250, 242, 0.11)');
  bodyShade.addColorStop(0.55, 'rgba(255, 252, 248, 0.03)');
  bodyShade.addColorStop(1, 'rgba(20, 14, 10, 0.14)');
  ctx.fillStyle = bodyShade;
  ctx.fillRect(0, 0, w, h);

  // Sombras suaves en axilas
  geom.creaseShadows.forEach((cs) => {
    const rg = ctx.createRadialGradient(cs.x, cs.y, 1, cs.x, cs.y, cs.r);
    rg.addColorStop(0, 'rgba(20, 12, 6, 0.2)');
    rg.addColorStop(1, 'rgba(20, 12, 6, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cs.x, cs.y, cs.r, 0, Math.PI * 2);
    ctx.fill();
  });

  // Volumen tubular suave en mangas
  if (geom.sleeveAxes) {
    [geom.sleeveAxes.left, geom.sleeveAxes.right].forEach((ax, i) => {
      const dx = ax.x1 - ax.x0;
      const dy = ax.y1 - ax.y0;
      const nx = -dy;
      const ny = dx;
      const len = Math.max(1, Math.hypot(nx, ny));
      const mx = (ax.x0 + ax.x1) * 0.5;
      const my = (ax.y0 + ax.y1) * 0.5;
      const span = 34;
      const sg = ctx.createLinearGradient(
        mx - (nx / len) * span,
        my - (ny / len) * span,
        mx + (nx / len) * span,
        my + (ny / len) * span
      );
      if (i === 0) {
        sg.addColorStop(0, 'rgba(255,250,242,0.12)');
        sg.addColorStop(0.55, 'rgba(0,0,0,0)');
        sg.addColorStop(1, 'rgba(20,12,6,0.18)');
      } else {
        sg.addColorStop(0, 'rgba(20,12,6,0.16)');
        sg.addColorStop(0.45, 'rgba(0,0,0,0)');
        sg.addColorStop(1, 'rgba(255,250,242,0.1)');
      }
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h);
    });
  }

  // Costuras artesanales (Raglan / Sisas / Pliegues Poncho / Pinzas Gorro / Dedo Mitón)
  if (geom.seamLines.length) {
    ctx.lineCap = 'round';
    geom.seamLines.forEach((p) => {
      ctx.strokeStyle = 'rgba(20, 14, 10, 0.22)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.stroke(p);
      ctx.strokeStyle = 'rgba(255, 252, 245, 0.2)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.stroke(p);
    });
    ctx.setLineDash([]);
  }

  // Sombra proyectada sutil justo arriba del elástico inferior y bajo el cuello
  if (!geom.isPoncho && !geom.isAccessory) {
    ctx.strokeStyle = 'rgba(20,12,6,0.18)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(geom.bodyBox.left - 18, geom.bodyBox.bottom - geom.bodyBox.ribH);
    ctx.quadraticCurveTo(geom.cx, geom.bodyBox.bottom - geom.bodyBox.ribH + 3, geom.bodyBox.right + 18, geom.bodyBox.bottom - geom.bodyBox.ribH);
    ctx.stroke();
  }
  ctx.restore();

  // 8. BOLSILLO CANGURO CON RELIEVE (HOODIE)
  if (geom.hasHood) {
    ctx.save();
    ctx.shadowColor = 'rgba(20, 14, 10, 0.22)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = shadeColor(bodyColor, -4);
    ctx.fill(geom.pocketPath);
    ctx.restore();

    if (yarnFactor > 0.05) {
      ctx.save();
      ctx.clip(geom.pocketPath);
      const pPat = ctx.createPattern(createKnitOverlayPattern(loopW, loopH, yarnFactor), 'repeat');
      if (pPat) {
        ctx.fillStyle = pPat;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(30,22,16,0.26)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 2]);
    ctx.stroke(geom.pocketPath);
    ctx.restore();
  }

  // 9. PARTES ACANALADAS (ELÁSTICO 2×2 CON SOMBRA PROYECTADA)
  const drawRibbedPart = (path: Path2D, x0: number, x1: number, spacing = 6, withDropShadow = false) => {
    if (withDropShadow) {
      ctx.save();
      ctx.shadowColor = 'rgba(20, 14, 10, 0.22)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = ribColor;
      ctx.fill(path);
      ctx.restore();
    } else {
      ctx.fillStyle = ribColor;
      ctx.fill(path);
    }

    drawRibTexture(ctx, path, x0, x1, ribColor, spacing, yarnFactor);

    // Suave brillo cilíndrico encima del elástico
    ctx.save();
    ctx.clip(path);
    const rg = ctx.createLinearGradient(x0, 0, x1, 0);
    rg.addColorStop(0, 'rgba(0,0,0,0.12)');
    rg.addColorStop(0.32, 'rgba(255,255,255,0.08)');
    rg.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = rg;
    ctx.fillRect(x0 - 20, 0, x1 - x0 + 40, h);
    ctx.restore();

    ctx.strokeStyle = 'rgba(30,24,18,0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke(path);
  };

  if (!geom.isPoncho) drawRibbedPart(geom.hemRibPath, geom.bodyBox.left - 24, geom.bodyBox.right + 24, 6, geom.isAccessory);
  if (geom.hasSleeves) drawRibbedPart(geom.cuffsPath, geom.totalLeft, geom.totalRight, 5.2);
  if (geom.isVest) drawRibbedPart(geom.armholeRibPath, geom.bodyBox.left - 10, geom.bodyBox.right + 10, 5.2);
  if (geom.type === 'cardigan' || geom.type === 'shawl' || geom.type === 'polo') {
    drawRibbedPart(geom.placketPath, geom.cx - 24, geom.cx + 24, 5.0, true);
  }

  if (geom.isAccessory) {
    if (geom.heelPatches?.length) {
      geom.heelPatches.forEach((hp) => drawRibbedPart(hp, geom.totalLeft, geom.totalRight, 5.4));
    }
    if (geom.pompom) {
      drawFluffyPomPom(ctx, geom.pompom.x, geom.pompom.y, geom.pompom.r, ribColor, yarnFactor);
    }
  } else if (!geom.hasHood && geom.type !== 'turtleneck' && !geom.hasZipper) {
    drawRibbedPart(geom.neckRibPath, geom.neckLeftX - 28, geom.neckRightX + 28, 5.4, true);
  } else if (!geom.hasHood) {
    drawRibbedPart(geom.neckRibPath, geom.neckLeftX - 14, geom.neckRightX + 14, 6.2, true);
    if (geom.type === 'turtleneck') {
      // Sombra de doblez del cuello tortuga
      ctx.save();
      ctx.fillStyle = 'rgba(20, 14, 8, 0.14)';
      ctx.fill(geom.collarFoldPath);
      ctx.strokeStyle = 'rgba(20, 14, 8, 0.25)';
      ctx.lineWidth = 1.4;
      ctx.stroke(geom.collarFoldPath);
      ctx.restore();
    } else if (geom.hasZipper) {
      ctx.save();
      ctx.fillStyle = shadeColor(bodyColor, -28);
      ctx.fill(geom.neckHolePath);
      ctx.restore();
    }
  }

  // 10. CORDONES TRENZADOS (HOODIE)
  if (geom.hasHood) {
    ctx.save();
    ctx.lineCap = 'round';
    [
      [-18, -24, -20],
      [18, 24, 20],
    ].forEach(([dx0, qx, dx1]) => {
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(geom.cx + dx0, geom.bodyBox.top + 8);
      ctx.quadraticCurveTo(geom.cx + qx, geom.bodyBox.top + 48, geom.cx + dx1, geom.bodyBox.top + 80);
      ctx.stroke();

      ctx.strokeStyle = btnColor;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Punta metálica/nudo del cordón
      ctx.fillStyle = shadeColor(btnColor, -26);
      ctx.beginPath();
      ctx.arc(geom.cx + dx1, geom.bodyBox.top + 82, 3, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  // 11. CIERRE METÁLICO CON DIENTES ALTERNADOS
  if (geom.hasZipper && geom.zipperLine) {
    const zl = geom.zipperLine;
    ctx.save();
    ctx.strokeStyle = '#312E2B';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(zl.x, zl.y1);
    ctx.lineTo(zl.x, zl.y2);
    ctx.stroke();

    // Dientes metálicos escalonados
    ctx.fillStyle = shadeColor(btnColor, 26);
    for (let y = zl.y1 + 4; y < zl.y2 - 3; y += 5) {
      ctx.fillRect(zl.x - 3, y, 2.8, 2.2);
      ctx.fillRect(zl.x + 0.2, y + 2.3, 2.8, 2.2);
    }

    // Carro y tirador del cierre
    ctx.fillStyle = btnColor;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(zl.x - 4.5, zl.y1 + 9, 9, 17, 3);
    } else {
      ctx.rect(zl.x - 4.5, zl.y1 + 9, 9, 17);
    }
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // 12. BOTONES DE CUERNO / MADERA CON HILO EN X
  if (geom.hasButtons) {
    geom.buttons.forEach((btn) => drawTexturedButton(ctx, btn.x, btn.y, btn.r, btnColor));
  }

  // 13. CONTORNO SUAVE Y HALO PELUDITO DE LANA EN BORDES EXTERIORES
  ctx.save();
  if (yarnFactor > 0.25) {
    ctx.strokeStyle = shadeColor(bodyColor, -12);
    ctx.lineWidth = 2.8;
    ctx.globalAlpha = 0.28 * yarnFactor;
    ctx.setLineDash([1.6, 2.6]);
    if (geom.hasSleeves) ctx.stroke(geom.sleevesPath);
    ctx.stroke(geom.bodyPath);
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(38, 30, 24, 0.34)';
  ctx.lineWidth = 1.5;
  if (geom.hasSleeves) ctx.stroke(geom.sleevesPath);
  ctx.stroke(geom.bodyPath);
  ctx.restore();

  // 14. RESALTADO INTERACTIVO AL PASAR EL MOUSE POR ZONAS
  if (state.hoveredZone) {
    ctx.save();
    ctx.strokeStyle = '#C2593F';
    ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(194, 89, 63, 0.11)';
    if (state.hoveredZone === 'body') {
      ctx.fill(geom.bodyPath);
      ctx.stroke(geom.bodyPath);
    } else if (state.hoveredZone === 'sleeves' && geom.hasSleeves) {
      ctx.fill(geom.sleevesPath);
      ctx.stroke(geom.sleevesPath);
    } else if (state.hoveredZone === 'rib') {
      ctx.fill(geom.allRibPath);
      ctx.stroke(geom.allRibPath);
    } else if (state.hoveredZone === 'buttons') {
      geom.buttons.forEach((btn) => {
        ctx.beginPath();
        ctx.arc(btn.x, btn.y, btn.r + 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      if (geom.hasZipper && geom.zipperLine) {
        ctx.beginPath();
        ctx.moveTo(geom.zipperLine.x, geom.zipperLine.y1);
        ctx.lineTo(geom.zipperLine.x, geom.zipperLine.y2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawMeasureGuides(ctx, geom, w);
}

// Vista Previa de Tela Tejida con Repeats (X / Y) con loops de lana 3D reales
export function renderSwatchRepeatCanvas(canvas: HTMLCanvasElement) {
  const cols = state.patternCols || 16;
  const rows = state.patternRows || 16;
  const rx = Math.max(1, Math.min(6, state.repeatsX || 2));
  const ry = Math.max(1, Math.min(6, state.repeatsY || 2));
  const totalCols = cols * rx;
  const totalRows = rows * ry;

  const targetW = 540;
  const ratio = state.measurements.stsPer10 / Math.max(8, state.measurements.rowsPer10);
  const cellW = Math.max(6, Math.min(28, Math.floor(targetW / totalCols)));
  const cellH = Math.max(5, Math.min(28, Math.round(cellW * ratio * 1.08)));

  const width = totalCols * cellW;
  const height = totalRows * cellH;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d')!;
  const yarnAlpha = getEffectiveYarnAlpha() * 0.64;

  for (let repY = 0; repY < ry; repY++) {
    for (let repX = 0; repX < rx; repX++) {
      for (let r = 0; r < rows; r++) {
        const row = state.patternGrid[r];
        if (!row) continue;
        for (let c = 0; c < cols; c++) {
          const idx = row[c] ?? 0;
          const color = state.jqColors[idx] || state.jqColors[0] || state.zones.body;
          const x = (repX * cols + c) * cellW;
          const y = (repY * rows + r) * cellH;
          ctx.fillStyle = color;
          ctx.fillRect(x, y, cellW, cellH);
          if (yarnAlpha > 0.02 && cellW >= 4) {
            drawVStitch(ctx, x, y, cellW, cellH, color, yarnAlpha);
          }
        }
      }
    }
  }

  ctx.save();
  ctx.strokeStyle = 'rgba(194, 89, 63, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 3]);
  for (let i = 1; i < rx; i++) {
    ctx.beginPath();
    ctx.moveTo(i * cols * cellW, 0);
    ctx.lineTo(i * cols * cellW, height);
    ctx.stroke();
  }
  for (let j = 1; j < ry; j++) {
    ctx.beginPath();
    ctx.moveTo(0, j * rows * cellH);
    ctx.lineTo(width, j * rows * cellH);
    ctx.stroke();
  }
  ctx.restore();

  (canvas as any)._swatchMetrics = { cellW, cellH, cols, rows, rx, ry };
}
