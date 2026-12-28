import { extractJsonObject, handleOptions, jsonResponse } from './_shared';

interface Env {
  NVIDIA_API_KEY?: string;
}

function sanitizeSvg(svg: string): string {
  let clean = (svg || '').trim();
  const s = clean.indexOf('<svg');
  const e = clean.lastIndexOf('</svg>');
  if (s === -1 || e === -1) return '';
  clean = clean.slice(s, e + 6);
  // Elimina cualquier script o atributo evento por seguridad
  clean = clean.replace(/<script[\s\S]*?<\/script>/gi, '');
  clean = clean.replace(/\son\w+="[^"]*"/gi, '');
  clean = clean.replace(/\son\w+='[^']*'/gi, '');
  // Elimina rectángulo de fondo completo 256x256 si el modelo lo insertó por error
  clean = clean.replace(/(<svg[^>]*>\s*)<rect\b[^>]*(width\s*=\s*["']256["'][^>]*height\s*=\s*["']256["']|height\s*=\s*["']256["'][^>]*width\s*=\s*["']256["'])[^>]*\/?>(\s*<\/rect>)?/i, '$1');
  clean = clean.replace(/&(?!amp;|lt;|gt;|quot;|apos;|#)/g, '&amp;');
  if (!/xmlns=/i.test(clean)) {
    clean = clean.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox=/i.test(clean)) {
    clean = clean.replace('<svg', '<svg viewBox="0 0 256 256"');
  }
  if (!/\bwidth=/i.test(clean.slice(0, clean.indexOf('>') + 1))) {
    clean = clean.replace('<svg', '<svg width="256" height="256"');
  }
  return clean;
}

export async function onRequestOptions({ request }: { request: Request }) {
  return handleOptions(request);
}

export async function onRequestPost({ request, env }: { request: Request; env: Env }) {
  const apiKey = (env?.NVIDIA_API_KEY || '').trim();
  if (!apiKey) {
    return jsonResponse({ ok: false, error: 'NVIDIA_API_KEY no configurada.' }, 500, request);
  }

  try {
    const body = (await request.json()) as {
      prompt?: string;
      style?: string;
      palette?: string[];
    };

    const prompt = String(body.prompt || '').trim().slice(0, 240);
    if (!prompt) {
      return jsonResponse({ ok: false, error: 'Describe la ilustración que deseas crear.' }, 400, request);
    }

    const style = String(body.style || 'flat_knit').slice(0, 40);
    const paletteHint = Array.isArray(body.palette) && body.palette.length
      ? body.palette.slice(0, 5).join(', ')
      : '#2B3F5C, #C2593F, #D49B35, #FAF8F4';

    const styleInstruction =
      style === 'pixel_folk'
        ? 'Estilo folk nórdico/andino con formas geométricas limpias, bloques bien balanceados y simetría artesanal.'
        : style === 'silhouette'
          ? 'Estilo silueta emblemática de alto contraste (2-4 colores sólidos audaces, proporción ancha/armónica, sin rectángulos vacíos).'
          : 'Estilo ilustración infantil/textil plana moderna (colores cálidos vibrantes, ojos/detalles expresivos >= 10px, fondo transparente).';

    const sysPrompt = `Eres ilustrador vectorial profesional especializado en parches textiles y tejido Jacquard.
Diseña primero la composición anatómica/geométrica y luego genera un SVG nítido e inconfundible en canvas 256×256 para convertir a puntos de lana.
Devuelve ÚNICAMENTE un JSON válido:
{
  "title": "Título breve en español",
  "palette": ["#C2593F", "#FAF8F4", "#2B3F5C", "#E09F3E"],
  "svg": "<svg xmlns='http://www.w3.org/2000/svg' width='256' height='256' viewBox='0 0 256 256'>...</svg>",
  "recommendedCols": 40,
  "recommendedColors": 5,
  "notes": "Consejo breve para convertir esta imagen a tejido"
}
REGLAS ESTRICTAS DE DIBUJO VECTORIAL:
1. ${styleInstruction}
2. LIENZO 256×256 SIN RECTÁNGULO DE FONDO (fondo 100% transparente).
3. SILUETA INCONFUNDIBLE: Ocupa generosamente la zona central (aprox x=32..224, y=28..228). Si dibujas un animal o personaje, incluye claramente cabeza, orejas/alas/cola distintivas, rostro con ojos bien visibles (radio >= 7px), contraste claro entre figura y detalles (ej. pecho/mejillas blancas, cuerpo terracota, bufanda azul, nariz oscura). NUNCA hagas solo un óvalo o rectángulo simple.
4. Trazo mínimo >= 8px y entre 8 y 22 formas limpias (polygon, circle, ellipse, rect, path) usando AL MENOS 3 colores hex distintos con fill="#..." sobre fondo transparente. NUNCA uses fill="none" solo ni un solo color gris/negro.
EJEMPLO DE ESTRUCTURA MULTICOLOR PARA UNA FLOR:
<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><rect x="120" y="138" width="16" height="88" rx="6" fill="#2D6A4F"/><ellipse cx="96" cy="176" rx="26" ry="12" transform="rotate(-25 96 176)" fill="#40916C"/><ellipse cx="160" cy="176" rx="26" ry="12" transform="rotate(25 160 176)" fill="#40916C"/><ellipse cx="128" cy="54" rx="24" ry="36" fill="#C2593F"/><ellipse cx="128" cy="134" rx="24" ry="36" fill="#C2593F"/><ellipse cx="88" cy="94" rx="36" ry="24" fill="#D97706"/><ellipse cx="168" cy="94" rx="36" ry="24" fill="#D97706"/><circle cx="128" cy="94" r="24" fill="#2B3F5C"/><circle cx="128" cy="94" r="10" fill="#FAF8F4"/></svg>
Sigue esa riqueza geométrica multicolor para "${prompt}". Paleta sugerida: ${paletteHint}. Sin textos.`;

    const models = [
      'nvidia/nemotron-3.5-lightning-30b-a3b',
      'nvidia/nemotron-3.5-lightning-30b-a3b',
    ];

    for (let attempt = 0; attempt < models.length; attempt++) {
      const model = models[attempt];
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      try {
        const reqBody: Record<string, unknown> = {
          model,
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: `Crea la ilustración SVG multicolor centrada para: "${prompt}".` },
          ],
          temperature: attempt === 0 ? 0.35 : 0.6,
          max_tokens: 2000,
          chat_template_kwargs: { enable_thinking: false },
          response_format: { type: 'json_object' },
        };

        const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
          method: 'POST',
          signal: ctrl.signal,
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(reqBody),
        });
        clearTimeout(timer);
        if (!res.ok) continue;
        const data = (await res.json()) as any;
        const rawContent = String(data?.choices?.[0]?.message?.content || '');
        const parsed = extractJsonObject(rawContent) as {
          title?: string;
          palette?: string[];
          svg?: string;
          recommendedCols?: number;
          recommendedColors?: number;
          notes?: string;
        } | null;

        let rawSvg = parsed?.svg || '';
        if (!rawSvg) {
          const m = rawContent.match(/<svg[\s\S]*?<\/svg>/i);
          if (m) rawSvg = m[0].replace(/\\"/g, '"').replace(/\\n/g, ' ');
        }
        const safeSvg = sanitizeSvg(rawSvg);
        if (!safeSvg) continue;
        const shapeCount = (safeSvg.match(/<(circle|ellipse|rect|polygon|path|polyline)\b/gi) || []).length;
        const hexMatches = new Set((safeSvg.match(/#[0-9a-f]{3,6}/gi) || []).map((x) => x.toLowerCase()));
        // Si es intento 0 y resultó monocromo/vacío, reintentar; en último intento aceptar si tiene >=3 formas
        if (attempt === 0 && (shapeCount < 4 || hexMatches.size < 2)) continue;
        if (shapeCount < 2) continue;

        return jsonResponse(
          {
            ok: true,
            model,
            artwork: {
              title: String(parsed?.title || prompt).slice(0, 60),
              svg: safeSvg,
              palette: Array.isArray(parsed?.palette) ? parsed.palette.slice(0, 6) : [],
              recommendedCols: Number(parsed?.recommendedCols || 40),
              recommendedColors: Number(parsed?.recommendedColors || 5),
              notes: String(parsed?.notes || 'Listo para ajustar puntos u ovillos en Foto→Punto.'),
            },
          },
          200,
          request
        );
      } catch {
        clearTimeout(timer);
      }
    }

    return jsonResponse({ ok: false, error: 'NVIDIA NIM no devolvió una ilustración SVG válida.' }, 502, request);
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || 'Error creando ilustración IA' }, 500, request);
  }
}
