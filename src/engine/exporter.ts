import { ALL_GARMENT_TYPES, PLACEMENTS } from '../data/sweaters';
import { AUTO_COLOR_SYMBOLS, KNIT_SYMBOLS } from '../data/templates';
import { state } from '../state/store';
import { contrastTextHex } from './color';
import { render3dSnapshotDataUrl } from './garment3dEngine';
import { analyzeAllRows, computeYarnProportionsAndWeights, suggestKnittingTechnique } from './knittingEngine';

export function exportSweaterPng(sweaterCanvas: HTMLCanvasElement) {
  const snap3d = state.sweaterViewMode === '3d' ? render3dSnapshotDataUrl() : null;
  if (snap3d) {
    const link = document.createElement('a');
    link.download = `atelier_3d_${state.sweaterType}_${state.placement}.png`;
    link.href = snap3d;
    link.click();
    return;
  }

  const out = document.createElement('canvas');
  out.width = sweaterCanvas.width;
  out.height = sweaterCanvas.height;
  const octx = out.getContext('2d')!;
  octx.fillStyle = state.studioDarkMode ? '#14171E' : '#FAF7F2';
  octx.fillRect(0, 0, out.width, out.height);
  octx.drawImage(sweaterCanvas, 0, 0);

  const link = document.createElement('a');
  link.download = `atelier_${state.sweaterType}_${state.placement}.png`;
  link.href = out.toDataURL('image/png');
  link.click();
}

export function exportTechnicalChartPng() {
  const cols = state.patternCols || 16;
  const rows = state.patternRows || 16;
  const cell = Math.max(18, Math.min(34, Math.floor(960 / Math.max(cols, rows))));
  const padL = 44;
  const padT = 56;
  const padR = 24;
  const padB = 42;

  const canvas = document.createElement('canvas');
  canvas.width = padL + cols * cell + padR;
  canvas.height = padT + rows * cell + padB;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#2B2927';
  ctx.font = 'bold 16px Inter, sans-serif';
  ctx.fillText(`${state.projectName} — Gráfico Técnico (${cols} pts × ${rows} filas)`, padL, 28);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = state.patternGrid[r]?.[c] ?? 0;
      const hex = state.jqColors[idx] || state.jqColors[0] || '#F3EFE6';
      const x = padL + c * cell;
      const y = padT + r * cell;
      ctx.fillStyle = hex;
      ctx.fillRect(x, y, cell, cell);

      const symId = state.symbolGrid[r]?.[c];
      let glyph = '';
      if (symId) {
        glyph = KNIT_SYMBOLS.find((s) => s.id === symId)?.code || '';
      } else if (idx > 0) {
        glyph = AUTO_COLOR_SYMBOLS[idx % AUTO_COLOR_SYMBOLS.length] || '';
      }
      if (glyph) {
        ctx.fillStyle = contrastTextHex(hex);
        ctx.font = `bold ${Math.max(10, Math.floor(cell * 0.55))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(glyph, x + cell * 0.5, y + cell * 0.52);
      }
    }
  }

  for (let c = 0; c <= cols; c++) {
    const x = padL + c * cell;
    ctx.lineWidth = c % 10 === 0 ? 1.8 : c % 5 === 0 ? 1.2 : 0.6;
    ctx.strokeStyle = c % 5 === 0 ? '#364966' : 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + rows * cell);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    const y = padT + r * cell;
    const num = rows - r;
    ctx.lineWidth = num % 10 === 0 ? 1.8 : num % 5 === 0 ? 1.2 : 0.6;
    ctx.strokeStyle = num % 5 === 0 ? '#364966' : 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + cols * cell, y);
    ctx.stroke();
  }

  ctx.fillStyle = '#364966';
  ctx.font = 'bold 11px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let r = 0; r < rows; r++) {
    const num = rows - r;
    ctx.fillText(String(num), padL - 8, padT + r * cell + cell * 0.5);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let c = 0; c < cols; c++) {
    const num = cols - c;
    ctx.fillText(String(num), padL + c * cell + cell * 0.5, padT + rows * cell + 8);
  }

  const link = document.createElement('a');
  link.download = `grafico_tecnico_${state.projectName.replace(/\s+/g, '_').toLowerCase()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function exportChartCsv() {
  const rows = state.patternRows;
  const cols = state.patternCols;
  const lines: string[] = [];
  lines.push(`# ${state.projectName} (${cols}x${rows})`);
  lines.push(`# Paleta: ${state.jqColors.map((h, i) => `C${i}=${h}`).join(' | ')}`);
  for (let r = 0; r < rows; r++) {
    const rowNum = rows - r;
    const cells = (state.patternGrid[r] || []).map((v) => `C${v ?? 0}`).join(',');
    lines.push(`Fila_${rowNum},${cells}`);
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `patron_${state.projectName.replace(/\s+/g, '_').toLowerCase()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function renderPrintableSheet(container: HTMLElement, sweaterCanvas: HTMLCanvasElement) {
  const garment = ALL_GARMENT_TYPES.find((g) => g.id === state.sweaterType)?.name || state.sweaterType;
  const placement = PLACEMENTS.find((p) => p.id === state.placement)?.name || state.placement;
  const tech = suggestKnittingTechnique();
  const yarnStats = computeYarnProportionsAndWeights();
  const instructions = analyzeAllRows(state.knitDirection);
  const snap3d = state.sweaterViewMode === '3d' ? render3dSnapshotDataUrl() : null;
  const sweaterDataUrl = snap3d || sweaterCanvas.toDataURL('image/png');

  // Render crisp numbered chart canvas
  const chartCanvas = document.createElement('canvas');
  const cols = state.patternCols;
  const rows = state.patternRows;
  const cell = Math.max(12, Math.min(22, Math.floor(620 / Math.max(cols, rows))));
  const padL = 34;
  const padT = 12;
  chartCanvas.width = padL + cols * cell + 16;
  chartCanvas.height = padT + rows * cell + 28;
  const cctx = chartCanvas.getContext('2d')!;
  cctx.fillStyle = '#FFFFFF';
  cctx.fillRect(0, 0, chartCanvas.width, chartCanvas.height);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = state.patternGrid[r]?.[c] ?? 0;
      const hex = state.jqColors[idx] || '#F3EFE6';
      const x = padL + c * cell;
      const y = padT + r * cell;
      cctx.fillStyle = hex;
      cctx.fillRect(x, y, cell, cell);
      const glyph = AUTO_COLOR_SYMBOLS[idx % AUTO_COLOR_SYMBOLS.length];
      if (idx > 0 && glyph && cell >= 12) {
        cctx.fillStyle = contrastTextHex(hex);
        cctx.font = `bold ${Math.floor(cell * 0.54)}px Inter, sans-serif`;
        cctx.textAlign = 'center';
        cctx.textBaseline = 'middle';
        cctx.fillText(glyph, x + cell * 0.5, y + cell * 0.52);
      }
    }
  }
  for (let c = 0; c <= cols; c++) {
    cctx.lineWidth = c % 5 === 0 ? 1.4 : 0.6;
    cctx.strokeStyle = c % 5 === 0 ? '#27374F' : 'rgba(0,0,0,0.25)';
    cctx.beginPath();
    cctx.moveTo(padL + c * cell, padT);
    cctx.lineTo(padL + c * cell, padT + rows * cell);
    cctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    const num = rows - r;
    cctx.lineWidth = num % 5 === 0 ? 1.4 : 0.6;
    cctx.strokeStyle = num % 5 === 0 ? '#27374F' : 'rgba(0,0,0,0.25)';
    cctx.beginPath();
    cctx.moveTo(padL, padT + r * cell);
    cctx.lineTo(padL + cols * cell, padT + r * cell);
    cctx.stroke();
  }
  cctx.fillStyle = '#2B2927';
  cctx.font = 'bold 9px Inter, sans-serif';
  cctx.textAlign = 'right';
  cctx.textBaseline = 'middle';
  for (let r = 0; r < rows; r++) {
    const num = rows - r;
    if (num === 1 || num === rows || num % 2 === 0) cctx.fillText(String(num), padL - 5, padT + r * cell + cell * 0.5);
  }
  cctx.textAlign = 'center';
  cctx.textBaseline = 'top';
  for (let c = 0; c < cols; c++) {
    const num = cols - c;
    if (num === 1 || num === cols || num % 2 === 0) cctx.fillText(String(num), padL + c * cell + cell * 0.5, padT + rows * cell + 5);
  }

  const chartUrl = chartCanvas.toDataURL('image/png');
  const totalSts = Math.round(state.measurements.widthCm * (state.measurements.stsPer10 / 10));
  const totalRows = Math.round(state.measurements.lengthCm * (state.measurements.rowsPer10 / 10));

  container.innerHTML = `
    <div class="max-w-4xl mx-auto p-6 bg-white text-charcoal space-y-6 font-sans">
      <div class="flex items-center justify-between border-b-2 border-charcoal pb-3">
        <div>
          <h1 class="font-serif text-2xl font-bold">${state.projectName}</h1>
          <p class="text-xs text-muted">Atelier Chalecos & Jacquard · Ficha Técnica Lista para Tejer</p>
        </div>
        <div class="text-right text-xs">
          <div><strong>Prenda:</strong> ${garment}</div>
          <div><strong>Ubicación:</strong> ${placement}</div>
          <div><strong>Técnica sugerida:</strong> ${tech.technique}</div>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        <div class="border border-sand rounded-xl p-3 text-center bg-[#FAF7F2]">
          <img src="${sweaterDataUrl}" alt="Vista previa" class="max-h-72 mx-auto object-contain" />
        </div>
        <div class="space-y-3 text-xs">
          <h2 class="font-bold uppercase tracking-wider text-muted">Medidas y Muestra</h2>
          <table class="w-full border-collapse border border-sand">
            <tbody>
              <tr class="border-b border-sand"><td class="p-1.5 font-semibold">Ancho / Largo</td><td class="p-1.5">${state.measurements.widthCm} × ${state.measurements.lengthCm} cm</td></tr>
              <tr class="border-b border-sand"><td class="p-1.5 font-semibold">Muestra (10×10 cm)</td><td class="p-1.5">${state.measurements.stsPer10} pts × ${state.measurements.rowsPer10} filas</td></tr>
              <tr class="border-b border-sand"><td class="p-1.5 font-semibold">Frente estimado</td><td class="p-1.5">${totalSts} pts × ${totalRows} filas</td></tr>
              <tr><td class="p-1.5 font-semibold">Consumo total est.</td><td class="p-1.5">${yarnStats.totalGrams} g (~${yarnStats.totalMeters} m)</td></tr>
            </tbody>
          </table>

          <h2 class="font-bold uppercase tracking-wider text-muted pt-1">Ovillos y Consumo Estimado</h2>
          <div class="grid grid-cols-2 gap-1.5">
            ${yarnStats.entries
              .slice(0, 12)
              .map(
                (e) => `
              <div class="flex items-center gap-2 border border-sand rounded-lg p-1.5">
                <span class="w-4 h-4 rounded-full border border-black/20 shrink-0" style="background:${e.hex}"></span>
                <div class="leading-tight">
                  <div class="font-mono font-bold text-[10px]">${e.hex}</div>
                  <div class="text-[10px] text-muted">${e.grams} g · ${e.meters} m (${e.balls} ov.)</div>
                </div>
              </div>`
              )
              .join('')}
          </div>
        </div>
      </div>

      <div class="space-y-2">
        <h2 class="font-bold uppercase tracking-wider text-xs text-muted">Gráfico Numerado con Símbolos B/N (${cols} pts × ${rows} filas)</h2>
        <div class="border border-sand rounded-xl p-3 bg-white overflow-x-auto text-center">
          <img src="${chartUrl}" alt="Gráfico Jacquard" class="mx-auto max-w-full" />
        </div>
        <div class="flex flex-wrap gap-2 text-[11px]">
          ${state.jqColors
            .slice(0, 16)
            .map(
              (hex, idx) => `
            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-sand">
              <span class="w-3 h-3 rounded-full border border-black/20" style="background:${hex}"></span>
              <strong>${idx === 0 ? 'Fondo' : AUTO_COLOR_SYMBOLS[idx % AUTO_COLOR_SYMBOLS.length]}</strong>
              <span class="font-mono text-[10px]">${hex}</span>
            </span>`
            )
            .join('')}
        </div>
      </div>

      <div class="print-break space-y-2">
        <h2 class="font-bold uppercase tracking-wider text-xs text-muted">Instrucciones Escritas Fila por Fila (${state.knitDirection === 'circular' ? 'Tejido Circular' : 'Tejido Plano Ida y Vuelta'})</h2>
        <div class="divide-y divide-sand border border-sand rounded-xl text-xs">
          ${instructions
            .map(
              (row) => `
            <div class="p-2 flex flex-wrap items-center gap-2">
              <span class="font-bold min-w-[92px]">Fila ${row.rowNumber} (${row.sideLabel}):</span>
              <span class="text-charcoal">
                ${row.segments
                  .map(
                    (s) =>
                      `<span class="inline-flex items-center gap-1 mr-2"><span class="inline-block w-2.5 h-2.5 rounded-full border border-black/20" style="background:${s.hex}"></span><strong>${s.count}</strong> ${s.colorIdx === 0 ? 'F' : `C${s.colorIdx}`}</span>`
                  )
                  .join('· ')}
              </span>
              ${row.floats.length ? `<span class="ml-auto text-[10px] font-bold text-terracotta">⚠ Hebra larga (${row.floats.map((f) => f.length + 'p').join(', ')})</span>` : ''}
            </div>`
            )
            .join('')}
        </div>
      </div>
    </div>
  `;
}
