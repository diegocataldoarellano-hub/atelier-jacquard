import { analyzeRowInstruction, toggleScreenWakeLock } from '../engine/knittingEngine';
import { state, syncActiveVariantSnapshot } from '../state/store';
import { saveProjectToDb } from '../state/storage';
import { showToast } from './toast';

export function setupKnittingModeUI(onUpdate: () => void) {
  const modal = document.getElementById('knitting-mode-modal');
  const openBtn = document.getElementById('btn-open-knitting-mode');
  const closeBtn = document.getElementById('btn-close-knitting-mode');
  const chartCanvas = document.getElementById('knit-mode-canvas') as HTMLCanvasElement | null;
  const rowBadge = document.getElementById('knit-mode-row-badge');
  const instructionBox = document.getElementById('knit-mode-instructions');
  const floatWarnBox = document.getElementById('knit-mode-float-warn');
  const dirSelect = document.getElementById('knit-mode-direction') as HTMLSelectElement | null;
  const wakeChk = document.getElementById('knit-mode-wakelock') as HTMLInputElement | null;

  const renderKnittingModal = () => {
    const totalRows = Math.max(1, state.patternRows || 16);
    const cols = Math.max(1, state.patternCols || 16);
    state.knittingRow = Math.max(1, Math.min(totalRows, state.knittingRow));

    const info = analyzeRowInstruction(state.knittingRow, state.knitDirection);
    if (rowBadge) {
      rowBadge.textContent = `Fila ${info.rowNumber} de ${totalRows} · ${info.sideLabel} (${info.directionLabel})`;
    }

    if (instructionBox) {
      instructionBox.innerHTML = info.segments
        .map(
          (seg) => `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-sand shadow-sm text-xs">
          <span class="w-4 h-4 rounded-full border border-black/20 shrink-0" style="background:${seg.hex}"></span>
          <strong class="text-sm text-charcoal">${seg.count}</strong>
          <span class="text-[11px] text-muted">${seg.colorIdx === 0 ? 'Fondo' : `C${seg.colorIdx}`}</span>
        </span>`
        )
        .join('');
    }

    if (floatWarnBox) {
      if (info.floats.length > 0) {
        floatWarnBox.classList.remove('hidden');
        floatWarnBox.textContent = `⚠ Hebras largas (>5 pts) en esta fila: ${info.floats.map((f) => `${f.length} pts seguidos`).join(', ')}. Atrapa la hebra por el revés para mantener elasticidad.`;
      } else {
        floatWarnBox.classList.add('hidden');
      }
    }

    if (!chartCanvas) return;
    const cell = Math.max(12, Math.min(28, Math.floor(540 / Math.max(cols, totalRows))));
    const padL = 32;
    const padT = 12;
    const padB = 24;
    const padR = 12;
    chartCanvas.width = padL + cols * cell + padR;
    chartCanvas.height = padT + totalRows * cell + padB;
    const ctx = chartCanvas.getContext('2d')!;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, chartCanvas.width, chartCanvas.height);

    for (let r = 0; r < totalRows; r++) {
      const isTarget = r === info.gridRowIndex;
      const row = state.patternGrid[r] || [];
      for (let c = 0; c < cols; c++) {
        const idx = row[c] ?? 0;
        const hex = state.jqColors[idx] || '#F3EFE6';
        const x = padL + c * cell;
        const y = padT + r * cell;
        ctx.fillStyle = hex;
        ctx.fillRect(x, y, cell, cell);
        if (!isTarget) {
          ctx.fillStyle = 'rgba(246, 242, 235, 0.72)';
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }

    // Cuadrícula sutil
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 0.7;
    for (let c = 0; c <= cols; c++) {
      ctx.beginPath();
      ctx.moveTo(padL + c * cell, padT);
      ctx.lineTo(padL + c * cell, padT + totalRows * cell);
      ctx.stroke();
    }
    for (let r = 0; r <= totalRows; r++) {
      ctx.beginPath();
      ctx.moveTo(padL, padT + r * cell);
      ctx.lineTo(padL + cols * cell, padT + r * cell);
      ctx.stroke();
    }

    // Resaltado nítido de la fila activa
    const activeY = padT + info.gridRowIndex * cell;
    ctx.save();
    ctx.strokeStyle = '#C2593F';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(padL - 1, activeY - 1, cols * cell + 2, cell + 2);
    ctx.restore();

    // Numeración lateral
    ctx.font = 'bold 10px Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < totalRows; r++) {
      const num = totalRows - r;
      ctx.fillStyle = r === info.gridRowIndex ? '#C2593F' : '#8D867C';
      ctx.fillText(String(num), padL - 5, padT + r * cell + cell * 0.5);
    }
  };

  const changeRow = (delta: number) => {
    const totalRows = Math.max(1, state.patternRows || 16);
    state.knittingRow = Math.max(1, Math.min(totalRows, state.knittingRow + delta));
    syncActiveVariantSnapshot();
    void saveProjectToDb();
    renderKnittingModal();
    onUpdate();
  };

  openBtn?.addEventListener('click', () => {
    modal?.classList.remove('hidden');
    if (dirSelect) dirSelect.value = state.knitDirection;
    renderKnittingModal();
  });

  closeBtn?.addEventListener('click', () => {
    modal?.classList.add('hidden');
    if (state.wakeLockActive) {
      void toggleScreenWakeLock(false);
      if (wakeChk) wakeChk.checked = false;
    }
  });

  document.getElementById('knit-mode-prev')?.addEventListener('click', () => changeRow(-1));
  document.getElementById('knit-mode-next')?.addEventListener('click', () => changeRow(1));
  document.getElementById('knit-mode-reset')?.addEventListener('click', () => {
    state.knittingRow = 1;
    syncActiveVariantSnapshot();
    renderKnittingModal();
  });

  dirSelect?.addEventListener('change', () => {
    state.knitDirection = dirSelect.value === 'flat' ? 'flat' : 'circular';
    renderKnittingModal();
  });

  wakeChk?.addEventListener('change', async () => {
    const ok = await toggleScreenWakeLock(wakeChk.checked);
    if (wakeChk.checked && !ok) {
      showToast('El navegador no permitió bloqueo de suspensión (Screen Wake Lock)');
      wakeChk.checked = false;
    } else if (ok) {
      showToast('Pantalla siempre encendida activada');
    }
  });
}
