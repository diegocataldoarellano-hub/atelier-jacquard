import type { ActiveToolWindow, LayoutMode } from '../types/atelier';
import { setActiveToolWindow } from './windowManager';

export interface TutorialChapter {
  id: string;
  icon: string;
  title: string;
  badge: string;
  summary: string;
  win?: ActiveToolWindow;
  layout?: LayoutMode;
  targetSelector?: string;
  steps: string[];
  proTip: string;
}

export const TUTORIAL_CHAPTERS: TutorialChapter[] = [
  {
    id: 'garment',
    icon: '🧥',
    title: 'Simulador 3D en Maniquí, Prendas y Micro-Punto',
    badge: 'Base del Estudio 3D',
    summary:
      'Visualiza 16 chalecos y 3 accesorios tejidos sobre un maniquí de lino en 3D (arrastra para girar 360°), inspecciona el Micro 3D de cabos y pelusa en primer plano, o cambia con 1 clic a Molde 2D + Cotas.',
    win: 'garment',
    layout: 'sweater',
    targetSelector: '[data-win-trigger="garment"]',
    steps: [
      'Arrastra el maniquí 3D en el lienzo central para girar 360° o usa ⌖ y ↻ 360° en la cabecera; el recuadro inferior derecho muestra el Micro-Punto 3D real en tiempo real.',
      'Haz clic en Prenda en la barra izquierda para cambiar entre 16 modelos (Cuello Redondo, Cárdigan con botones, Gorro con pompón…) o filtra por nombre.',
      'Abre Lanas para elegir entre 6 tipos de hilado reales (Merino 7GG, Alpaca Peinada 5GG, Rústica 3GG, Algodón 12GG, Mohair Bruma), ajustar Pelusa/Torsión y probar Colorways A–D.',
      'Alterna a "Molde 2D + Cotas" cuando desees ver medidas en cm, hacer clic directo sobre zonas o arrastrar motivos libres.',
    ],
    proTip:
      'Pasa el mouse sobre el cuerpo, mangas, pretina o botones en el lienzo central: al hacer clic se pintan al instante con tu color activo.',
  },
  {
    id: 'size',
    icon: '📏',
    title: 'Talla Real, Muestra y Múltiplo Exacto',
    badge: 'Matemática Textil',
    summary:
      'Convierte medidas en centímetros (tallas Niño a XXL o personalizadas) usando tu propia muestra de tensión de 10×10 cm y verifica cuántas repeticiones completas caben en el frente.',
    win: 'size',
    layout: 'sweater',
    targetSelector: '[data-win-trigger="size"]',
    steps: [
      'Abre Talla y elige Niño, XS–XXL o escribe directamente Ancho y Largo en cm.',
      'Ingresa cuántos puntos y filas mide tu muestra tejida en 10×10 cm (puedes guardar muestras con foto en el botón Muestras).',
      'Observa el cálculo automático de puntos del frente y haz clic en "Ajustar a múltiplo exacto" si quieres que las grecas cierren sin cortes.',
    ],
    proTip:
      'Activa "Cotas cm" para ver las dimensiones técnicas impresas en pantalla o usa "Regla" calibrada a una tarjeta estándar (85.6 mm) para medir tu tejido físico.',
  },
  {
    id: 'placement',
    icon: '🎯',
    title: 'Ubicación Jacquard y Motivo Libre',
    badge: '17 Composiciones',
    summary:
      'Coloca tu patrón en Canesú/Pecho, Franja Central, Doble/Triple Franja, Cuerpo Completo, Paneles Verticales, Banda Diagonal o en Motivo Libre para arrastrar logos y fotos con el mouse o dedo.',
    win: 'placement',
    layout: 'sweater',
    targetSelector: '[data-win-trigger="placement"]',
    steps: [
      'Abre Ubicar y selecciona una de las 17 composiciones visuales.',
      'Para logos, rostros o fotos, usa "Motivo Libre (Ubicar)" y arrastra directamente la imagen sobre el chaleco.',
      'Usa "Escala muestra" si deseas que el tamaño en el chaleco corresponda exactamente a tus puntos/10 cm reales, o mueve Ancho cm para redimensionarlo.',
    ],
    proTip:
      'Puedes asignar un segundo patrón exclusivo para puños y pretina haciendo clic en "+ Puños" sobre cualquier tarjeta de la Galería de Diseños.',
  },
  {
    id: 'photo',
    icon: '📷',
    title: 'Foto Real → Jacquard Pro',
    badge: 'Conversor Avanzado',
    summary:
      'Transforma fotografías reales, ilustraciones o píxeles en gráficos tejidos legibles mediante integración en luz lineal sRGB, filtro bilateral preservador de bordes y cuantización perceptual CIE Lab.',
    win: 'photo',
    layout: 'split',
    targetSelector: '[data-win-trigger="photo"]',
    steps: [
      'Abre Foto y sube una foto desde tu PC (retratos, mascotas, paisajes, logos).',
      'Elige uno de los 4 estilos rápidos: Foto HD (fidelidad fotográfica sin límite de color), Intarsia (8-12 ovillos con bloques limpios), Fair Isle (máximo 2 colores por fila) o Pixel-Art nítido.',
      'Compara Original vs Píxel Jacquard lado a lado y ajusta Puntos Ancho (16 a 96 pts), Brillo, Contraste, Saturación o Nitidez en tiempo real.',
      'Si vas a tejer en técnica Intarsia o Fair Isle, activa "Suavizar textura piel/ruido" y "Limpiar motas 1p" para eliminar puntitos sueltos imposibles de tejer.',
    ],
    proTip:
      'Si subes un logo o mascota sobre fondo blanco uniforme, la app detectará automáticamente el fondo de estudio y lo recortará sin caja blanca. Para escenas completas mantiene la foto íntegra.',
  },
  {
    id: 'bg',
    icon: '✂️',
    title: 'Estudio de Recorte de Fondo (Lab + Sobel)',
    badge: 'Segmentación Inteligente',
    summary:
      'Aísla personas, animales u objetos de fondos complejos usando distancia perceptual CIE Lab, detector de bordes Sobel y pinceles manuales de precisión sin dejar halo blanco.',
    win: 'bg',
    layout: 'split',
    targetSelector: '[data-win-trigger="bg"]',
    steps: [
      'Cambia el modo a "Inteligente (Protege objeto)" para separar automáticamente el sujeto del entorno.',
      'Cambia entre vista Objeto y Máscara para inspeccionar el contorno verde/rojo y usa + / − para hacer zoom.',
      'Pinta con el pincel Proteger (verde) sobre detalles claros que desees salvar o con Quitar (rojo) para borrar huecos internos; tienes Deshacer/Rehacer ilimitado.',
      'Activa Auto-recortar y Limpiar halo para aprovechar el 100% de tus puntos de tejido solo en el sujeto.',
    ],
    proTip:
      'Si el fondo tiene un color específico (como cielo o pared), usa el Gotero (💧) dentro de la ventana de Fondo para capturar exactamente ese tono.',
  },
  {
    id: 'editor',
    icon: '✏️',
    title: 'Editor Pro, Símbolos y Detector de Hebras',
    badge: 'Cuadrícula Técnica',
    summary:
      'Retoca punto por punto con lápiz continuo Bresenham, relleno, varita transparente, formas geométricas, simetría en vivo, selección rectangular y alerta de hebras largas (>5 puntos).',
    win: 'none',
    layout: 'editor',
    targetSelector: '[data-layout="editor"]',
    steps: [
      'Cambia a vista Dividida o Editor arriba. Toca un ovillo y usa Pincel (tamaños 1, 2, 3 o 5 pts), Línea, Rectángulo o Óvalo.',
      'Usa Selección para copiar, cortar, espejar H/V o rotar 90° partes del diseño, y Simetría para dibujar espejado en tiempo real.',
      'Pulsa el botón ⚙️ Opciones dentro del Editor para activar Rechazo de Palma (solo Lápiz), Dibujar directo sobre la prenda, Símbolos B/N e insertar símbolos K/P/YO/K2tog.',
    ],
    proTip:
      'Las líneas rojas punteadas indican hebras de más de 5 puntos del mismo color donde conviene atrapar la lana por el revés para no perder elasticidad. Atajos: Ctrl+Z deshacer, Ctrl+Rueda zoom, Espacio+arrastrar mover.',
  },
  {
    id: 'yarns',
    icon: '🎨',
    title: 'Ovillos Comerciales (ΔE) y Variantes',
    badge: 'Carta Real + Paletas',
    summary:
      'Empareja cualquier color digital de tu foto o motivo con cartas reales (DROPS, Revesderecho, Katia, Malabrigo) por distancia perceptual ΔE y compara variantes ilimitadas del mismo chaleco.',
    win: 'yarns',
    layout: 'sweater',
    targetSelector: '[data-win-trigger="yarns"]',
    steps: [
      'Abre Lanas para ver tus ovillos activos; toca cualquier círculo para editarlo desde la Carta de Lanas o selector libre.',
      'En el recuadro comercial ΔE puedes pulsar "Usar tono" para reemplazar un color digital por su equivalente más cercano en ovillo comercial.',
      'En la barra superior del lienzo haz clic en "+ Variante" para probar otra combinación de colores (ej: oscuro vs pastel) sin perder ni tu patrón ni la fila en la que vas tejiendo.',
    ],
    proTip:
      'Desactiva "Sincronizar fondo con cuerpo" cuando quieras un motivo con fondo independiente al color base de tu chaleco.',
  },
  {
    id: 'ai',
    icon: '✨',
    title: 'Agente IA NVIDIA NIM',
    badge: '4 Skills Especializadas',
    summary:
      'Usa modelos NVIDIA NIM conectados gratis vía Cloudflare Pages para generar ilustraciones limpias listas para tejer, analizar tus fotos, crear grecas simétricas y calcular escotes/sisas.',
    win: 'ai',
    layout: 'split',
    targetSelector: '[data-win-trigger="ai"]',
    steps: [
      'Abre la ventana IA y describe un motivo (ej: "zorrito con bufanda", "estrella andina", "colibrí").',
      'Usa "Crear Ilustración" para generar arte vectorial con contorno limpio que pasa automático por Foto→Punto sin fondo.',
      'Si ya subiste una foto real, pulsa "Diagnosticar Foto" para que Vision sugiera puntos, cantidad ideal de ovillos y paletas aplicables en 1 clic.',
      'Usa "Gráfico Simétrico" para matrices puras y "Guía Tejido" para obtener conteo de montaje, sisas y estrategia de hebras.',
    ],
    proTip:
      'Tras generar una ilustración IA, abre la ventana Foto→Punto para compararla antes/después o reducirla a Fair Isle de 3 o 4 colores.',
  },
  {
    id: 'knit',
    icon: '🧶',
    title: 'Modo Tejido, Muestras y Exportación',
    badge: 'Producción y PDF',
    summary:
      'Lleva tu diseño a los palillos con contador fila por fila sincronizado, Wake Lock para no apagar la pantalla, barra de consumo en gramos/ovillos y fichas imprimibles PDF/PNG/CSV.',
    win: 'none',
    layout: 'sweater',
    targetSelector: '#btn-open-knitting-mode',
    steps: [
      'Pulsa Tejer arriba para entrar al Modo Tejido paso a paso: el sistema resume cada fila (ej. "4 Crema · 3 Terracota · 5 Crema") y alterna LD/LR si tejes en plano.',
      'Activa "Pantalla encendida" para que el móvil o tablet no se bloquee mientras tejes.',
      'Desde PDF/PNG descarga la Ficha Técnica imprimible (medidas, tabla por filas y cálculo de ovillos), PNG HD de la prenda o CSV numérico.',
    ],
    proTip:
      'Todos tus cambios se autoguardan en IndexedDB en tu navegador y puedes respaldarlos o compartirlos con Proyectos → Exportar .JSON.',
  },
];

let activeChapterId = TUTORIAL_CHAPTERS[0].id;
let tourIndex = -1;

export function openTutorialModal(chapterId?: string) {
  const modal = document.getElementById('tutorial-modal');
  if (!modal) return;
  if (chapterId && TUTORIAL_CHAPTERS.some((c) => c.id === chapterId)) {
    activeChapterId = chapterId;
  }
  stopGuidedTour();
  renderTutorialModal();
  modal.classList.remove('hidden');
}

function renderTutorialModal() {
  const nav = document.getElementById('tutorial-chapters-nav');
  const body = document.getElementById('tutorial-chapter-body');
  if (!nav || !body) return;

  nav.innerHTML = '';
  TUTORIAL_CHAPTERS.forEach((ch, idx) => {
    const active = ch.id === activeChapterId;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `w-full text-left px-3 py-2 rounded-xl border transition flex items-center gap-2.5 ${
      active
        ? 'bg-terracotta text-white border-terracotta shadow-sm'
        : 'bg-white/90 text-charcoal border-sand hover:border-terracotta/50'
    }`;
    btn.innerHTML = `
      <span class="text-base leading-none shrink-0">${ch.icon}</span>
      <span class="min-w-0 flex-1">
        <span class="block text-[11px] font-bold leading-tight truncate">${idx + 1}. ${ch.title}</span>
        <span class="block text-[9.5px] ${active ? 'text-white/80' : 'text-muted'} truncate">${ch.badge}</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      activeChapterId = ch.id;
      renderTutorialModal();
    });
    nav.appendChild(btn);
  });

  const ch = TUTORIAL_CHAPTERS.find((c) => c.id === activeChapterId) || TUTORIAL_CHAPTERS[0];
  const idx = TUTORIAL_CHAPTERS.indexOf(ch);
  body.innerHTML = `
    <div class="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-sand">
      <div class="flex items-center gap-3">
        <div class="w-11 h-11 rounded-2xl bg-linen border border-sand flex items-center justify-center text-2xl shrink-0">${ch.icon}</div>
        <div>
          <span class="inline-block text-[10px] font-bold uppercase tracking-wider text-terracotta">${ch.badge} · MÓDULO ${idx + 1}/${TUTORIAL_CHAPTERS.length}</span>
          <h3 class="font-serif text-xl font-bold text-charcoal leading-tight">${ch.title}</h3>
        </div>
      </div>
      <button type="button" id="btn-try-tutorial-tool" class="px-3 py-1.5 rounded-xl bg-indigoYarn hover:bg-indigoYarn-dark text-white text-xs font-bold shadow-sm transition">
        Probar esta herramienta →
      </button>
    </div>

    <p class="text-sm text-charcoal/90 leading-relaxed">${ch.summary}</p>

    <div class="space-y-2">
      <h4 class="text-xs font-bold uppercase tracking-wider text-muted">Uso Profesional Paso a Paso</h4>
      <ol class="space-y-2">
        ${ch.steps
          .map(
            (st, sIdx) => `
          <li class="flex items-start gap-2.5 bg-linen/75 border border-sand rounded-xl p-2.5 text-xs text-charcoal leading-relaxed">
            <span class="w-5 h-5 rounded-full bg-terracotta text-white font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">${sIdx + 1}</span>
            <span>${st}</span>
          </li>`
          )
          .join('')}
      </ol>
    </div>

    <div class="bg-amber-50/90 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5">
      <span class="text-base leading-none mt-0.5">💡</span>
      <div class="text-xs text-amber-950 leading-relaxed">
        <strong class="block text-[11px] uppercase tracking-wider text-amber-800 mb-0.5">Consejo Pro</strong>
        <span>${ch.proTip}</span>
      </div>
    </div>
  `;

  document.getElementById('btn-try-tutorial-tool')?.addEventListener('click', () => {
    document.getElementById('tutorial-modal')?.classList.add('hidden');
    applyChapterContext(ch);
  });
}

function applyChapterContext(ch: TutorialChapter) {
  if (ch.layout) {
    const layoutBtn = document.querySelector<HTMLButtonElement>(`.layout-btn[data-layout="${ch.layout}"]`);
    layoutBtn?.click();
  }
  if (ch.win) {
    setActiveToolWindow(ch.win);
  }
  if (ch.id === 'knit') {
    document.getElementById('btn-open-knitting-mode')?.click();
  }
}

function clearHighlight() {
  document.querySelectorAll('.tutorial-spotlight-active').forEach((el) => {
    el.classList.remove('tutorial-spotlight-active', 'ring-4', 'ring-terracotta', 'ring-offset-2', 'relative', 'z-40');
  });
}

function renderSpotlightStep() {
  const bar = document.getElementById('tutorial-spotlight-bar');
  if (!bar) return;
  if (tourIndex < 0 || tourIndex >= TUTORIAL_CHAPTERS.length) {
    stopGuidedTour();
    return;
  }

  const ch = TUTORIAL_CHAPTERS[tourIndex];
  clearHighlight();

  if (ch.layout) {
    document.querySelector<HTMLButtonElement>(`.layout-btn[data-layout="${ch.layout}"]`)?.click();
  }
  if (ch.win) {
    setActiveToolWindow(ch.win);
  } else {
    setActiveToolWindow('none');
  }

  if (ch.targetSelector) {
    const target = document.querySelector(ch.targetSelector);
    if (target) {
      target.classList.add('tutorial-spotlight-active', 'ring-4', 'ring-terracotta', 'ring-offset-2');
    }
  }

  bar.classList.remove('hidden');
  bar.innerHTML = `
    <div class="flex items-start justify-between gap-2 mb-1.5">
      <div class="flex items-center gap-2">
        <span class="text-lg leading-none">${ch.icon}</span>
        <div>
          <div class="text-[10px] font-bold uppercase tracking-wider text-terracotta">Tour Pro · Paso ${tourIndex + 1} de ${TUTORIAL_CHAPTERS.length}</div>
          <div class="font-serif text-sm font-bold text-charcoal leading-tight">${ch.title}</div>
        </div>
      </div>
      <button type="button" id="tour-btn-close" class="w-6 h-6 rounded-lg bg-linen hover:bg-sand text-charcoal text-xs font-bold">✕</button>
    </div>
    <p class="text-[11.5px] text-charcoal/90 leading-snug mb-2">${ch.steps[0]}</p>
    <p class="text-[10.5px] text-indigoYarn font-medium bg-linen/80 border border-sand rounded-lg px-2 py-1 mb-2.5">💡 ${ch.proTip}</p>
    <div class="flex items-center justify-between gap-2">
      <button type="button" id="tour-btn-prev" ${tourIndex === 0 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg bg-white border border-sand text-[11px] font-bold disabled:opacity-40">← Anterior</button>
      <div class="flex items-center gap-1">
        ${TUTORIAL_CHAPTERS.map((_, i) => `<span class="w-1.5 h-1.5 rounded-full ${i === tourIndex ? 'bg-terracotta w-3' : 'bg-sand'} transition-all"></span>`).join('')}
      </div>
      <button type="button" id="tour-btn-next" class="px-3 py-1 rounded-lg bg-terracotta text-white text-[11px] font-bold shadow-sm">
        ${tourIndex === TUTORIAL_CHAPTERS.length - 1 ? 'Finalizar ✓' : 'Siguiente →'}
      </button>
    </div>
  `;

  document.getElementById('tour-btn-close')?.addEventListener('click', stopGuidedTour);
  document.getElementById('tour-btn-prev')?.addEventListener('click', () => {
    tourIndex = Math.max(0, tourIndex - 1);
    renderSpotlightStep();
  });
  document.getElementById('tour-btn-next')?.addEventListener('click', () => {
    if (tourIndex >= TUTORIAL_CHAPTERS.length - 1) {
      stopGuidedTour();
    } else {
      tourIndex++;
      renderSpotlightStep();
    }
  });
}

export function startGuidedTour(startIdx = 0) {
  document.getElementById('tutorial-modal')?.classList.add('hidden');
  tourIndex = Math.max(0, Math.min(TUTORIAL_CHAPTERS.length - 1, startIdx));
  renderSpotlightStep();
}

export function stopGuidedTour() {
  tourIndex = -1;
  clearHighlight();
  document.getElementById('tutorial-spotlight-bar')?.classList.add('hidden');
}

export function setupTutorialUI() {
  document.getElementById('btn-open-tutorial')?.addEventListener('click', () => openTutorialModal());
  document.getElementById('btn-quick-tutorial')?.addEventListener('click', () => openTutorialModal());
  document.getElementById('btn-close-tutorial')?.addEventListener('click', () => {
    document.getElementById('tutorial-modal')?.classList.add('hidden');
  });
  document.getElementById('btn-start-guided-tour')?.addEventListener('click', () => startGuidedTour(0));

  document.getElementById('btn-window-tutorial-help')?.addEventListener('click', (e) => {
    const chId = (e.currentTarget as HTMLButtonElement).dataset.chapterId || 'garment';
    openTutorialModal(chId);
  });
}
