import { AUTO_COLOR_SYMBOLS, KNIT_SYMBOLS } from '../data/templates';
import {
  applySnapshot,
  ensureSymbolGrid,
  invalidateRenderCaches,
  pushEditorHistory,
  state,
} from '../state/store';
import { contrastTextHex } from './color';
import { findRowFloats } from './knittingEngine';

export interface GridMetrics {
  padLeft: number;
  padTop: number;
  cell: number;
  cols: number;
  rows: number;
}

export function renderEditorCanvas(editorCanvas: HTMLCanvasElement, shapePreview?: { r0: number; c0: number; r1: number; c1: number } | null) {
  const cols = state.patternCols || 16;
  const rows = state.patternRows || 16;
  ensureSymbolGrid(rows, cols);

  const badge = document.getElementById('editor-dims-badge');
  if (badge) badge.textContent = `${cols} pts × ${rows} filas`;

  const baseMax = state.layout === 'split' ? 380 : 540;
  const baseCell = Math.max(6, Math.min(28, Math.floor(baseMax / Math.max(cols, rows))));
  const cell = Math.max(4, Math.round(baseCell * state.editorZoom));
  const padLeft = 28;
  const padTop = 12;
  const padRight = 12;
  const padBottom = 24;

  const width = padLeft + cols * cell + padRight;
  const height = padTop + rows * cell + padBottom;
  if (editorCanvas.width !== width || editorCanvas.height !== height) {
    editorCanvas.width = width;
    editorCanvas.height = height;
  }

  const ctx = editorCanvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Celdas
  for (let r = 0; r < rows; r++) {
    const row = state.patternGrid[r];
    if (!row) continue;
    for (let c = 0; c < cols; c++) {
      const idx = row[c] !== undefined ? row[c] : 0;
      const x = padLeft + c * cell;
      const y = padTop + r * cell;
      const bgHex = state.jqColors[idx] || state.jqColors[0] || '#F3EFE6';

      if (idx === 0 && state.hasCutoutBg && state.motifPos.transparentBg) {
        ctx.fillStyle = '#EFEAE1';
        ctx.fillRect(x, y, cell, cell);
        const half = cell * 0.5;
        ctx.fillStyle = '#DFD7C8';
        ctx.fillRect(x, y, half, half);
        ctx.fillRect(x + half, y + half, cell - half, cell - half);
      } else {
        ctx.fillStyle = bgHex;
        ctx.fillRect(x, y, cell, cell);
      }

      // Símbolos manuales o automáticos para B/N
      const customSymId = state.symbolGrid[r]?.[c];
      let glyph = '';
      if (customSymId) {
        const def = KNIT_SYMBOLS.find((s) => s.id === customSymId);
        if (def) glyph = def.code;
      } else if (state.showAutoSymbols && idx > 0) {
        glyph = AUTO_COLOR_SYMBOLS[idx % AUTO_COLOR_SYMBOLS.length] || '';
      }

      if (glyph && cell >= 11) {
        ctx.fillStyle = idx === 0 && state.hasCutoutBg ? '#2B2927' : contrastTextHex(bgHex);
        ctx.font = `bold ${Math.max(8, Math.floor(cell * 0.56))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(glyph, x + cell * 0.5, y + cell * 0.52);
      }
    }
  }

  // Detector visual de hebras largas (floats > 5 puntos consecutivos; oculto en modo Foto HD >16 tonos)
  if (state.showFloats && state.jqColors.length <= 16) {
    ctx.save();
    for (let r = 0; r < rows; r++) {
      const floats = findRowFloats(state.patternGrid[r] || [], 5);
      for (const fl of floats) {
        const x = padLeft + fl.startCol * cell + 1;
        const y = padTop + r * cell + 1;
        const fw = (fl.endCol - fl.startCol + 1) * cell - 2;
        ctx.strokeStyle = 'rgba(217, 78, 40, 0.85)';
        ctx.lineWidth = Math.max(1.5, cell * 0.14);
        ctx.setLineDash([3, 2]);
        ctx.strokeRect(x, y, fw, cell - 2);
      }
    }
    ctx.restore();
  }

  // Previsualización de forma (línea/rectángulo/elipse)
  if (shapePreview && (state.editorTool === 'line' || state.editorTool === 'rect' || state.editorTool === 'ellipse')) {
    const pts = getShapeCells(state.editorTool, shapePreview.r0, shapePreview.c0, shapePreview.r1, shapePreview.c1);
    ctx.save();
    ctx.fillStyle = state.jqColors[state.activeJqSlot] || '#C2593F';
    ctx.globalAlpha = 0.65;
    for (const [pr, pc] of pts) {
      if (pr >= 0 && pr < rows && pc >= 0 && pc < cols) {
        ctx.fillRect(padLeft + pc * cell, padTop + pr * cell, cell, cell);
      }
    }
    ctx.restore();
  }

  // Cuadrícula (más marcada cada 5 y 10; suave en resoluciones altas para ver nítida la foto)
  const fineAlpha = cell <= 7 ? 0.06 : 0.12;
  for (let c = 0; c <= cols; c++) {
    const x = padLeft + c * cell;
    ctx.lineWidth = c % 10 === 0 ? 1.2 : 0.65;
    ctx.strokeStyle = c % 10 === 0 ? 'rgba(54, 73, 102, 0.65)' : c % 5 === 0 ? 'rgba(54, 73, 102, 0.32)' : `rgba(0,0,0,${fineAlpha})`;
    ctx.beginPath();
    ctx.moveTo(x, padTop);
    ctx.lineTo(x, padTop + rows * cell);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    const y = padTop + r * cell;
    const rowFromBottom = rows - r;
    ctx.lineWidth = rowFromBottom % 10 === 0 ? 1.2 : 0.65;
    ctx.strokeStyle =
      rowFromBottom % 10 === 0 ? 'rgba(54, 73, 102, 0.65)' : rowFromBottom % 5 === 0 ? 'rgba(54, 73, 102, 0.32)' : `rgba(0,0,0,${fineAlpha})`;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(padLeft + cols * cell, y);
    ctx.stroke();
  }

  // Guía de simetría vertical
  if (state.editorSymmetry) {
    const midX = padLeft + cols * cell * 0.5;
    ctx.save();
    ctx.strokeStyle = '#C2593F';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(midX, padTop);
    ctx.lineTo(midX, padTop + rows * cell);
    ctx.stroke();
    ctx.restore();
  }

  // Marco de Selección rectangular activa
  if (state.selectionRect) {
    const rMin = Math.min(state.selectionRect.r0, state.selectionRect.r1);
    const rMax = Math.max(state.selectionRect.r0, state.selectionRect.r1);
    const cMin = Math.min(state.selectionRect.c0, state.selectionRect.c1);
    const cMax = Math.max(state.selectionRect.c0, state.selectionRect.c1);
    ctx.save();
    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.fillStyle = 'rgba(37, 99, 235, 0.12)';
    const sx = padLeft + cMin * cell;
    const sy = padTop + rMin * cell;
    const sw = (cMax - cMin + 1) * cell;
    const sh = (rMax - rMin + 1) * cell;
    ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeRect(sx, sy, sw, sh);
    ctx.restore();
  }

  // Numeración técnica de tejido (abajo->arriba, derecha->izquierda)
  ctx.fillStyle = '#6D6861';
  ctx.font = 'bold 9px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const rStep = rows > 56 ? 10 : rows > 28 ? 5 : rows > 18 ? 2 : 1;
  for (let r = 0; r < rows; r++) {
    const num = rows - r;
    if (num === 1 || num === rows || num % rStep === 0) {
      ctx.fillText(String(num), padLeft - 5, padTop + r * cell + cell * 0.5);
    }
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const cStep = cols > 56 ? 10 : cols > 28 ? 5 : cols > 18 ? 2 : 1;
  for (let c = 0; c < cols; c++) {
    const num = cols - c;
    if (num === 1 || num === cols || num % cStep === 0) {
      ctx.fillText(String(num), padLeft + c * cell + cell * 0.5, padTop + rows * cell + 5);
    }
  }

  (editorCanvas as any)._gridMetrics = { padLeft, padTop, cell, cols, rows } as GridMetrics;
}

export function floodFillGrid(startR: number, startC: number, newIdx: number) {
  const rows = state.patternRows;
  const cols = state.patternCols;
  const targetIdx = state.patternGrid[startR][startC];
  if (targetIdx === newIdx) return;

  const stack: [number, number][] = [[startR, startC]];
  while (stack.length > 0) {
    const [r, c] = stack.pop()!;
    if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
    if (state.patternGrid[r][c] !== targetIdx) continue;
    state.patternGrid[r][c] = newIdx;
    stack.push([r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]);
  }
}

export function paintCellWithBrush(r: number, c: number, slot: number, size: number, symbolId: string | null) {
  const rows = state.patternRows;
  const cols = state.patternCols;
  ensureSymbolGrid(rows, cols);
  const half = Math.floor(size / 2);

  for (let dr = -half; dr <= half; dr++) {
    for (let dc = -half; dc <= half; dc++) {
      if (size === 2 && (dr < 0 || dc < 0)) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      state.patternGrid[nr][nc] = slot;
      if (symbolId !== undefined) {
        state.symbolGrid[nr][nc] = symbolId;
      }
      if (state.editorSymmetry) {
        const mc = cols - 1 - nc;
        state.patternGrid[nr][mc] = slot;
        if (symbolId !== undefined) state.symbolGrid[nr][mc] = symbolId;
      }
    }
  }
}

// Interpolación Bresenham en cuadrícula
export function paintLineBresenham(
  r0: number,
  c0: number,
  r1: number,
  c1: number,
  slot: number,
  size: number,
  symbolId: string | null
) {
  let cr = r0;
  let cc = c0;
  const dr = Math.abs(r1 - r0);
  const dc = Math.abs(c1 - c0);
  const sr = r0 < r1 ? 1 : -1;
  const sc = c0 < c1 ? 1 : -1;
  let err = dc - dr;

  while (true) {
    paintCellWithBrush(cr, cc, slot, size, symbolId);
    if (cr === r1 && cc === c1) break;
    const e2 = 2 * err;
    if (e2 > -dr) {
      err -= dr;
      cc += sc;
    }
    if (e2 < dc) {
      err += dc;
      cr += sr;
    }
  }
}

export function getShapeCells(tool: 'line' | 'rect' | 'ellipse', r0: number, c0: number, r1: number, c1: number): [number, number][] {
  const pts: [number, number][] = [];
  if (tool === 'line') {
    let cr = r0;
    let cc = c0;
    const dr = Math.abs(r1 - r0);
    const dc = Math.abs(c1 - c0);
    const sr = r0 < r1 ? 1 : -1;
    const sc = c0 < c1 ? 1 : -1;
    let err = dc - dr;
    while (true) {
      pts.push([cr, cc]);
      if (cr === r1 && cc === c1) break;
      const e2 = 2 * err;
      if (e2 > -dr) {
        err -= dr;
        cc += sc;
      }
      if (e2 < dc) {
        err += dc;
        cr += sr;
      }
    }
  } else if (tool === 'rect') {
    const rMin = Math.min(r0, r1);
    const rMax = Math.max(r0, r1);
    const cMin = Math.min(c0, c1);
    const cMax = Math.max(c0, c1);
    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        if (r === rMin || r === rMax || c === cMin || c === cMax) pts.push([r, c]);
      }
    }
  } else {
    const rMin = Math.min(r0, r1);
    const rMax = Math.max(r0, r1);
    const cMin = Math.min(c0, c1);
    const cMax = Math.max(c0, c1);
    const cy = (rMin + rMax) / 2;
    const cx = (cMin + cMax) / 2;
    const ry = Math.max(0.5, (rMax - rMin) / 2);
    const rx = Math.max(0.5, (cMax - cMin) / 2);
    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        const d = ((c - cx) / rx) ** 2 + ((r - cy) / ry) ** 2;
        if (d >= 0.55 && d <= 1.35) pts.push([r, c]);
      }
    }
  }
  return pts;
}

export function undoEditorAction(): boolean {
  if (state.editorHistory.length <= 1) return false;
  const current = state.editorHistory.pop()!;
  state.editorRedo.push(current);
  const prev = state.editorHistory[state.editorHistory.length - 1];
  if (!prev) return false;
  applySnapshot(prev);
  return true;
}

export function redoEditorAction(): boolean {
  if (!state.editorRedo.length) return false;
  const next = state.editorRedo.pop()!;
  state.editorHistory.push(next);
  applySnapshot(next);
  return true;
}

export function shiftPattern(dr: number, dc: number) {
  const rows = state.patternRows;
  const cols = state.patternCols;
  if (!rows || !cols || !state.patternGrid.length) return;
  ensureSymbolGrid(rows, cols);

  const nextGrid = Array.from({ length: rows }, (_, r) => {
    const srcR = (r - dr + rows) % rows;
    const srcRow = state.patternGrid[srcR] || [];
    return Array.from({ length: cols }, (_, c) => {
      const srcC = (c - dc + cols) % cols;
      return srcRow[srcC] !== undefined ? srcRow[srcC] : 0;
    });
  });

  const nextSym = Array.from({ length: rows }, (_, r) => {
    const srcR = (r - dr + rows) % rows;
    const srcRow = state.symbolGrid[srcR] || [];
    return Array.from({ length: cols }, (_, c) => {
      const srcC = (c - dc + cols) % cols;
      return srcRow[srcC] ?? null;
    });
  });

  state.patternGrid = nextGrid;
  state.symbolGrid = nextSym;
  pushEditorHistory();
}

// Acciones de Selección Avanzada (Knithub v1.5+)
function getNormalizedSelection() {
  const sel = state.selectionRect;
  if (!sel) return null;
  const r0 = Math.max(0, Math.min(sel.r0, sel.r1));
  const r1 = Math.min(state.patternRows - 1, Math.max(sel.r0, sel.r1));
  const c0 = Math.max(0, Math.min(sel.c0, sel.c1));
  const c1 = Math.min(state.patternCols - 1, Math.max(sel.c0, sel.c1));
  return { r0, r1, c0, c1 };
}

export function copySelection(cut = false): boolean {
  const bounds = getNormalizedSelection();
  if (!bounds) return false;
  ensureSymbolGrid(state.patternRows, state.patternCols);
  const rows = bounds.r1 - bounds.r0 + 1;
  const cols = bounds.c1 - bounds.c0 + 1;
  const grid: number[][] = [];
  const symbols: (string | null)[][] = [];

  for (let r = 0; r < rows; r++) {
    const gRow: number[] = [];
    const sRow: (string | null)[] = [];
    for (let c = 0; c < cols; c++) {
      gRow.push(state.patternGrid[bounds.r0 + r][bounds.c0 + c]);
      sRow.push(state.symbolGrid[bounds.r0 + r][bounds.c0 + c]);
      if (cut) {
        state.patternGrid[bounds.r0 + r][bounds.c0 + c] = 0;
        state.symbolGrid[bounds.r0 + r][bounds.c0 + c] = null;
      }
    }
    grid.push(gRow);
    symbols.push(sRow);
  }
  state.selectionClipboard = { rows, cols, grid, symbols };
  if (cut) pushEditorHistory();
  return true;
}

export function pasteSelection(): boolean {
  const clip = state.selectionClipboard;
  if (!clip) return false;
  const bounds = getNormalizedSelection();
  const startR = bounds ? bounds.r0 : 0;
  const startC = bounds ? bounds.c0 : 0;
  ensureSymbolGrid(state.patternRows, state.patternCols);

  for (let r = 0; r < clip.rows; r++) {
    for (let c = 0; c < clip.cols; c++) {
      const tr = startR + r;
      const tc = startC + c;
      if (tr < state.patternRows && tc < state.patternCols) {
        state.patternGrid[tr][tc] = clip.grid[r][c];
        state.symbolGrid[tr][tc] = clip.symbols[r][c];
      }
    }
  }
  pushEditorHistory();
  return true;
}

export function flipSelection(axis: 'h' | 'v'): boolean {
  const bounds = getNormalizedSelection();
  if (!bounds) return false;
  const { r0, r1, c0, c1 } = bounds;
  const copyG = state.patternGrid.map((r) => r.slice());
  const copyS = state.symbolGrid.map((r) => r.slice());

  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const sr = axis === 'v' ? r1 - (r - r0) : r;
      const sc = axis === 'h' ? c1 - (c - c0) : c;
      state.patternGrid[r][c] = copyG[sr][sc];
      state.symbolGrid[r][c] = copyS[sr]?.[sc] ?? null;
    }
  }
  pushEditorHistory();
  return true;
}

export function rotateSelection90(): boolean {
  const bounds = getNormalizedSelection();
  if (!bounds) return false;
  const { r0, r1, c0, c1 } = bounds;
  const h = r1 - r0 + 1;
  const w = c1 - c0 + 1;
  const subG: number[][] = [];
  const subS: (string | null)[][] = [];
  for (let r = 0; r < h; r++) {
    subG.push(state.patternGrid[r0 + r].slice(c0, c1 + 1));
    subS.push(state.symbolGrid[r0 + r].slice(c0, c1 + 1));
    for (let c = c0; c <= c1; c++) {
      state.patternGrid[r0 + r][c] = 0;
      state.symbolGrid[r0 + r][c] = null;
    }
  }

  // Rotar 90 grados horario dentro del recuadro
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const nr = r0 + c;
      const nc = c0 + (h - 1 - r);
      if (nr < state.patternRows && nc < state.patternCols) {
        state.patternGrid[nr][nc] = subG[r][c];
        state.symbolGrid[nr][nc] = subS[r][c];
      }
    }
  }
  invalidateRenderCaches(false, true);
  pushEditorHistory();
  return true;
}

export function fillSelectionWithActiveColor(): boolean {
  const bounds = getNormalizedSelection();
  if (!bounds) return false;
  for (let r = bounds.r0; r <= bounds.r1; r++) {
    for (let c = bounds.c0; c <= bounds.c1; c++) {
      state.patternGrid[r][c] = state.activeJqSlot;
    }
  }
  pushEditorHistory();
  return true;
}
