import { state } from '../state/store';
import type { ActiveToolWindow } from '../types/atelier';

const WINDOW_TITLES: Record<Exclude<ActiveToolWindow, 'none'>, { title: string; subtitle: string; tutorialChapter: string }> = {
  garment: { title: 'Prenda y Lana', subtitle: '16 chalecos, 3 accesorios y textura V', tutorialChapter: 'garment' },
  size: { title: 'Talla y Tensión', subtitle: 'Centímetros, muestra y múltiplos exactos', tutorialChapter: 'size' },
  placement: { title: 'Ubicación Jacquard', subtitle: '17 zonas visuales y posición libre', tutorialChapter: 'placement' },
  yarns: { title: 'Lanas y Ovillos', subtitle: 'Zonas, cartas comerciales ΔE y paletas', tutorialChapter: 'yarns' },
  templates: { title: 'Galería de Diseños', subtitle: '48 patrones + guarda secundaria en puños', tutorialChapter: 'templates' },
  photo: { title: 'Foto Real → Jacquard', subtitle: 'Convierte fotos en puntos con precisión Lab', tutorialChapter: 'photo' },
  bg: { title: 'Estudio de Recorte', subtitle: 'Separa sujeto y fondo sin halo blanco', tutorialChapter: 'bg' },
  ai: { title: 'Agente IA NVIDIA', subtitle: 'Ilustración vectorial, Vision y asesoría', tutorialChapter: 'ai' },
};

export function openToolWindow(win: ActiveToolWindow) {
  const next = win === state.activeWindow ? 'none' : win;
  setActiveToolWindow(next);
}

export function setActiveToolWindow(win: ActiveToolWindow) {
  state.activeWindow = win;
  const container = document.getElementById('floating-tool-window');
  const titleEl = document.getElementById('floating-win-title');
  const subtitleEl = document.getElementById('floating-win-subtitle');
  const helpBtn = document.getElementById('btn-window-tutorial-help') as HTMLButtonElement | null;

  document.querySelectorAll<HTMLButtonElement>('[data-win-trigger]').forEach((btn) => {
    const active = btn.dataset.winTrigger === win;
    btn.classList.toggle('bg-terracotta', active);
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('border-terracotta', active);
    btn.classList.toggle('shadow-md', active);
    btn.classList.toggle('bg-white/90', !active);
    btn.classList.toggle('text-charcoal', !active);
    btn.classList.toggle('border-sand', !active);
  });

  if (!container) return;
  if (win === 'none') {
    container.classList.add('hidden');
    return;
  }

  const meta = WINDOW_TITLES[win];
  if (titleEl) titleEl.textContent = meta.title;
  if (subtitleEl) subtitleEl.textContent = meta.subtitle;
  if (helpBtn) helpBtn.dataset.chapterId = meta.tutorialChapter;

  document.querySelectorAll<HTMLElement>('[data-tool-win]').forEach((panel) => {
    panel.classList.toggle('hidden', panel.dataset.toolWin !== win);
  });

  container.classList.remove('hidden');
}

export function setupWindowManagerUI() {
  document.querySelectorAll<HTMLButtonElement>('[data-win-trigger]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = (btn.dataset.winTrigger as ActiveToolWindow) || 'none';
      openToolWindow(target);
    });
  });

  document.getElementById('btn-close-floating-window')?.addEventListener('click', () => {
    setActiveToolWindow('none');
  });

  // Botones directos dentro del panel Foto / Editor / canvas para saltar entre ventanas
  document.getElementById('btn-goto-bg-win')?.addEventListener('click', () => setActiveToolWindow('bg'));
  document.getElementById('btn-goto-ai-win')?.addEventListener('click', () => setActiveToolWindow('ai'));
  document.getElementById('btn-goto-yarns-win')?.addEventListener('click', () => setActiveToolWindow('yarns'));
  document.getElementById('btn-quick-open-photo')?.addEventListener('click', () => setActiveToolWindow('photo'));
  document.getElementById('btn-quick-open-bg')?.addEventListener('click', () => setActiveToolWindow('bg'));
  document.getElementById('btn-quick-open-ai')?.addEventListener('click', () => setActiveToolWindow('ai'));
  document.getElementById('btn-quick-open-free-pos')?.addEventListener('click', () => setActiveToolWindow('placement'));

  // Popover compacto de opciones avanzadas dentro de Editor Pro
  const edPopBtn = document.getElementById('btn-ed-more-options');
  const edPopover = document.getElementById('editor-options-popover');
  edPopBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    edPopover?.classList.toggle('hidden');
  });
  document.getElementById('btn-close-ed-popover')?.addEventListener('click', () => {
    edPopover?.classList.add('hidden');
  });
  document.addEventListener('click', (e) => {
    if (!edPopover || edPopover.classList.contains('hidden')) return;
    const t = e.target as Node;
    if (!edPopover.contains(t) && edPopBtn && !edPopBtn.contains(t)) {
      edPopover.classList.add('hidden');
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      edPopover?.classList.add('hidden');
      const tutorialModal = document.getElementById('tutorial-modal');
      if (tutorialModal && !tutorialModal.classList.contains('hidden')) {
        tutorialModal.classList.add('hidden');
        return;
      }
      if (state.activeWindow !== 'none') {
        setActiveToolWindow('none');
      }
    }
  });
}
