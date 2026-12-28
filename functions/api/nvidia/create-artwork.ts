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
        ? 'Estilo folk nórdico/andino con formas geométricas limpias, bloques rectos y simetría artesanal.'
        : style === 'silhouette'
          ? 'Estilo silueta de alto contraste (2-3 colores sólidos audaces, sin degradados ni texto).'
          : 'Estilo ilustración vectorial plana moderna (colores sólidos vibrantes, contornos claros, cero texto, fondo transparente).';

    const sysPrompt = `Eres ilustrador experto en diseño textil y pixel-to-knit.
Crea una ilustración vectorial limpia lista para convertirse en patrón Jacquard tejido de 32×32 a 64×64 puntos.
Devuelve ÚNICAMENTE un JSON válido con este formato exacto:
{
  "title": "Título breve en español",
  "palette": ["#2B3F5C", "#C2593F", "#D49B35"],
  "svg": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'>...</svg>",
  "recommendedCols": 36,
  "recommendedColors": 5,
  "notes": "Consejo breve para convertir esta imagen a tejido"
}
REGLAS ESTRICTAS DEL SVG:
1. ${styleInstruction}
2. Usa viewBox="0 0 256 256" SIN rectángulo de fondo (fondo transparente para poder ubicarlo libremente sobre cualquier chaleco).
3. Usa formas sólidas expresivas (<path>, <circle>, <ellipse>, <polygon>, <rect>) bien proporcionadas centradas entre x=24..232 e y=24..232.
4. Evita líneas más delgadas que 8px (para que se vean nítidas al convertir a puntos de lana).
5. Paleta sugerida (puedes adaptarla al motivo): ${paletteHint}. Sin textos ni letras dentro del SVG.`;

    const models = [
      'nvidia/nemotron-3.5-lightning-30b-a3b',
      'nvidia/nemotron-3.5-super-vl-120b-a12b',
      'nvidia/nemotron-3-ultra-550b-a55b',
    ];

    for (const model of models) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 28000);
      try {
        const reqBody: Record<string, unknown> = {
          model,
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: `Crea la ilustración SVG centrada para: "${prompt}".` },
          ],
          temperature: 0.4,
          max_tokens: 3200,
        };
        if (model.includes('lightning') || model.includes('ultra')) {
          reqBody.chat_template_kwargs = { enable_thinking: false };
          reqBody.response_format = { type: 'json_object' };
        }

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
        const parsed = extractJsonObject(String(data?.choices?.[0]?.message?.content || '')) as {
          title?: string;
          palette?: string[];
          svg?: string;
          recommendedCols?: number;
          recommendedColors?: number;
          notes?: string;
        } | null;

        if (!parsed?.svg) continue;
        const safeSvg = sanitizeSvg(parsed.svg);
        if (!safeSvg) continue;

        return jsonResponse(
          {
            ok: true,
            model,
            artwork: {
              title: String(parsed.title || prompt).slice(0, 60),
              svg: safeSvg,
              palette: Array.isArray(parsed.palette) ? parsed.palette.slice(0, 6) : [],
              recommendedCols: Number(parsed.recommendedCols || 36),
              recommendedColors: Number(parsed.recommendedColors || 6),
              notes: String(parsed.notes || ''),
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
