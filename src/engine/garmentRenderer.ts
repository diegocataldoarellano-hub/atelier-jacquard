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

export function getGaugeMetrics() {
  const sts10 = Math.max(8, state.measurements.stsPer10 || 22);
  const rows10 = Math.max(10, state.measurements.rowsPer10 || 28);
  const cellW = Math.max(2.6, Math.min(7.5, (22 / sts10) * 3.8));
  const cellH = Math.max(2.6, Math.min(7.8, cellW * (sts10 / rows10) * 1.12));
  return { sts10, rows10, cellW, cellH };
}

function getEffectiveYarnAlpha(): number {
  if (!state.realisticTexture) return 0;
  return Math.max(0, Math.min(1, state.yarnLook / 100));
}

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
  const lw = Math.max(0.6, Math.min(1.6, w * 0.14));
  ctx.lineWidth = lw;

  ctx.strokeStyle = shadeColor(colorHex, -32);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.14, y + h * 0.14);
  ctx.lineTo(x + w * 0.5, y + h * 0.88);
  ctx.lineTo(x + w * 0.86, y + h * 0.14);
  ctx.stroke();

  ctx.strokeStyle = shadeColor(colorHex, 26);
  ctx.lineWidth = lw * 0.72;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.22, y + h * 0.18);
  ctx.lineTo(x + w * 0.45, y + h * 0.68);
  ctx.moveTo(x + w * 0.78, y + h * 0.18);
  ctx.lineTo(x + w * 0.55, y + h * 0.68);
  ctx.stroke();
  ctx.restore();
}

function createJacquardPattern(cellW: number, cellH: number): HTMLCanvasElement {
  const cols = state.patternCols || 16;
  const rows = state.patternRows || 16;
  const yarnAlpha = getEffectiveYarnAlpha() * 0.38;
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

  for (let r = 0; r < rows; r++) {
    const row = state.patternGrid[r];
    if (!row) continue;
    for (let c = 0; c < cols; c++) {
      const idx = row[c] !== undefined ? row[c] : 0;
      const color = state.jqColors[idx] || state.jqColors[0] || state.zones.body;
      const x = c * cw;
      const y = r * ch;
      tctx.fillStyle = color;
      tctx.fillRect(x, y, Math.ceil(cw + 0.3), Math.ceil(ch + 0.3));
      if (yarnAlpha > 0.02 && cw >= 3.2 && ch >= 3.2) {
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

  const yarnAlpha = getEffectiveYarnAlpha() * 0.38;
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
      if (yarnAlpha > 0.02 && cw >= 3.2 && ch >= 3.2) {
        drawVStitch(tctx, x, y, cw, ch, color, yarnAlpha);
      }
    }
  }

  cachedTrimTileCanvas = tile;
  cachedTrimTileKey = key;
  return tile;
}

function createKnitOverlayPattern(cellW: number, cellH: number, yarnFactor: number): HTMLCanvasElement {
  const key = `${Math.round(cellW)}x${Math.round(cellH)}|${yarnFactor.toFixed(2)}`;
  if (cachedOverlayTile && cachedOverlayKey === key) return cachedOverlayTile;

  const tile = document.createElement('canvas');
  const w = Math.max(4, Math.round(cellW));
  const h = Math.max(4, Math.round(cellH));
  tile.width = w;
  tile.height = h;
  const tctx = tile.getContext('2d')!;

  tctx.clearRect(0, 0, w, h);
  tctx.lineCap = 'round';

  tctx.strokeStyle = `rgba(0,0,0,${(0.16 * yarnFactor).toFixed(3)})`;
  tctx.lineWidth = Math.max(0.65, w * 0.14);
  tctx.beginPath();
  tctx.moveTo(w * 0.1, h * 0.12);
  tctx.lineTo(w * 0.5, h * 0.88);
  tctx.lineTo(w * 0.9, h * 0.12);
  tctx.stroke();

  tctx.strokeStyle = `rgba(255,255,255,${(0.22 * yarnFactor).toFixed(3)})`;
  tctx.lineWidth = Math.max(0.55, w * 0.11);
  tctx.beginPath();
  tctx.moveTo(w * 0.22, h * 0.16);
  tctx.lineTo(w * 0.44, h * 0.7);
  tctx.moveTo(w * 0.78, h * 0.16);
  tctx.lineTo(w * 0.56, h * 0.7);
  tctx.stroke();

  cachedOverlayTile = tile;
  cachedOverlayKey = key;
  return tile;
}

function drawRibTexture(ctx: CanvasRenderingContext2D, path: Path2D, x0: number, x1: number, spacing: number, yarnFactor: number) {
  if (yarnFactor <= 0.05) return;
  ctx.save();
  ctx.clip(path);
  ctx.strokeStyle = `rgba(0,0,0,${(0.2 * yarnFactor).toFixed(3)})`;
  ctx.lineWidth = 1.2;
  for (let x = x0; x <= x1; x += spacing) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 700);
    ctx.stroke();
  }
  ctx.strokeStyle = `rgba(255,255,255,${(0.18 * yarnFactor).toFixed(3)})`;
  ctx.lineWidth = 1;
  for (let x = x0 + spacing * 0.42; x <= x1; x += spacing) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 700);
    ctx.stroke();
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
  const yarnAlpha = getEffectiveYarnAlpha() * 0.34;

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
      ctx.fillRect(x, y, cw + 0.35, ch + 0.35);
      if (yarnAlpha > 0.02 && cw >= 3.2 && ch >= 3.2) {
        drawVStitch(ctx, x, y, cw, ch, color, yarnAlpha);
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
    const cuffBandH = Math.min(bandH, 42);
    geom.cuffBands.forEach((cb) => {
      ctx.save();
      ctx.clip(geom.sleevesPath);
      const sub = new Path2D();
      sub.rect(cb.cx - 70, cb.cy - cuffBandH * 0.5, 140, cuffBandH);
      fillPathWithPattern(ctx, sub, trimTile, bounds, cb.cx - trimTile.width * 0.5, cb.cy - cuffBandH * 0.5);
      ctx.restore();
    });
  };

  if (p === 'yoke') {
    const yokeH = Math.min(bb.height * 0.44, Math.max(bandH * 1.15, 86));
    if (geom.type === 'lopapeysa' || geom.isPoncho) {
      const yokeArc = new Path2D();
      yokeArc.moveTo(geom.cx - bb.width * 0.8, bb.top - 10);
      yokeArc.lineTo(geom.cx + bb.width * 0.8, bb.top - 10);
      yokeArc.lineTo(geom.cx + bb.width * 0.8, bb.top + yokeH);
      yokeArc.quadraticCurveTo(geom.cx, bb.top + yokeH + 74, geom.cx - bb.width * 0.8, bb.top + yokeH);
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

  const hy = bb.bottom + (geom.hasFringes ? 42 : 24);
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

  ctx.save();
  ctx.shadowColor = 'rgba(43, 41, 39, 0.14)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = bodyColor;
  if (geom.hasHood) ctx.fill(geom.hoodPath);
  if (geom.hasSleeves) ctx.fill(geom.sleevesPath);
  ctx.fill(geom.bodyPath);
  ctx.restore();

  if (geom.hasFringes) {
    ctx.save();
    ctx.strokeStyle = ribColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    geom.fringes.forEach((f) => {
      ctx.beginPath();
      ctx.moveTo(f.x, f.y1);
      ctx.lineTo(f.x, f.y2);
      ctx.stroke();
    });
    ctx.restore();
  }

  if (geom.hasHood) {
    ctx.fillStyle = bodyColor;
    ctx.fill(geom.hoodPath);
    ctx.fillStyle = shadeColor(bodyColor, -18);
    ctx.fill(geom.neckHolePath);
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1.6;
    ctx.stroke(geom.hoodPath);
  }

  if (geom.hasSleeves) {
    ctx.fillStyle = sleeveColor;
    ctx.fill(geom.sleevesPath);
  }

  ctx.fillStyle = bodyColor;
  ctx.fill(geom.bodyPath);

  drawPlacementJacquard(ctx, geom, w, h);

  if (yarnFactor > 0.03) {
    const { cellW, cellH } = getGaugeMetrics();
    const overlayTile = createKnitOverlayPattern(Math.max(5, cellW * 1.35), Math.max(5, cellH * 1.35), yarnFactor);
    const overlayPat = ctx.createPattern(overlayTile, 'repeat');
    if (overlayPat) {
      ctx.save();
      ctx.clip(geom.bodyPlusSleevesPath);
      ctx.fillStyle = overlayPat;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  ctx.save();
  ctx.clip(geom.bodyPlusSleevesPath);
  const grad = ctx.createLinearGradient(geom.totalLeft, 0, geom.totalRight, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.08)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.06)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.03)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1, 'rgba(0,0,0,0.10)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  if (geom.hasHood) {
    ctx.save();
    ctx.fillStyle = shadeColor(bodyColor, -4);
    ctx.fill(geom.pocketPath);
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke(geom.pocketPath);
    ctx.restore();
  }

  const drawRibbedPart = (path: Path2D, x0: number, x1: number, spacing = 5.5) => {
    ctx.fillStyle = ribColor;
    ctx.fill(path);
    drawRibTexture(ctx, path, x0, x1, spacing, yarnFactor);
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1.2;
    ctx.stroke(path);
  };

  if (!geom.isPoncho) drawRibbedPart(geom.hemRibPath, geom.bodyBox.left - 24, geom.bodyBox.right + 24, 5.5);
  if (geom.hasSleeves) drawRibbedPart(geom.cuffsPath, geom.totalLeft, geom.totalRight, 5);
  if (geom.isVest) drawRibbedPart(geom.armholeRibPath, geom.bodyBox.left - 6, geom.bodyBox.right + 6, 5);
  if (geom.type === 'cardigan' || geom.type === 'shawl' || geom.type === 'polo') {
    drawRibbedPart(geom.placketPath, geom.cx - 24, geom.cx + 24, 4.5);
  }

  if (geom.isAccessory) {
    if (geom.heelPatches?.length) {
      geom.heelPatches.forEach((hp) => drawRibbedPart(hp, geom.totalLeft, geom.totalRight, 5));
    }
    if (geom.pompom) {
      const pp = geom.pompom;
      ctx.save();
      ctx.fillStyle = ribColor;
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, pp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.24)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
  } else if (!geom.hasHood && geom.type !== 'turtleneck' && !geom.hasZipper) {
    ctx.fillStyle = shadeColor(bodyColor, -22);
    ctx.fill(geom.neckHolePath);
    drawRibbedPart(geom.neckRibPath, geom.neckLeftX - 18, geom.neckRightX + 18, 5);
  } else if (!geom.hasHood) {
    drawRibbedPart(geom.neckRibPath, geom.neckLeftX - 12, geom.neckRightX + 12, 6);
  }

  if (geom.hasHood) {
    ctx.save();
    ctx.strokeStyle = btnColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(geom.cx - 18, geom.bodyBox.top + 8);
    ctx.quadraticCurveTo(geom.cx - 24, geom.bodyBox.top + 46, geom.cx - 20, geom.bodyBox.top + 78);
    ctx.moveTo(geom.cx + 18, geom.bodyBox.top + 8);
    ctx.quadraticCurveTo(geom.cx + 24, geom.bodyBox.top + 46, geom.cx + 20, geom.bodyBox.top + 78);
    ctx.stroke();
    ctx.restore();
  }

  if (geom.hasZipper && geom.zipperLine) {
    const zl = geom.zipperLine;
    ctx.save();
    ctx.strokeStyle = '#3C3A38';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(zl.x, zl.y1);
    ctx.lineTo(zl.x, zl.y2);
    ctx.stroke();

    ctx.strokeStyle = btnColor;
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(zl.x, zl.y1 + 2);
    ctx.lineTo(zl.x, zl.y2 - 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = btnColor;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(zl.x - 4, zl.y1 + 8, 8, 16, 3);
    } else {
      ctx.rect(zl.x - 4, zl.y1 + 8, 8, 16);
    }
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  if (geom.hasButtons) {
    geom.buttons.forEach((btn) => {
      ctx.save();
      ctx.fillStyle = btnColor;
      ctx.beginPath();
      ctx.arc(btn.x, btn.y, btn.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(btn.x - btn.r * 0.28, btn.y, 1.1, 0, Math.PI * 2);
      ctx.arc(btn.x + btn.r * 0.28, btn.y, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  ctx.save();
  ctx.strokeStyle = 'rgba(43, 41, 39, 0.28)';
  ctx.lineWidth = 1.6;
  if (geom.hasSleeves) ctx.stroke(geom.sleevesPath);
  ctx.stroke(geom.bodyPath);
  ctx.restore();

  if (state.hoveredZone) {
    ctx.save();
    ctx.strokeStyle = '#C2593F';
    ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(194, 89, 63, 0.10)';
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

// Vista Previa de Tela Tejida con Repeats (X / Y) + Dibujo Directo sobre Vista Previa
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
  const yarnAlpha = getEffectiveYarnAlpha() * 0.48;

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

  // Guías sutiles de límite de repetición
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
