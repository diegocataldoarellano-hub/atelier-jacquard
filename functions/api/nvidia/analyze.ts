import { extractJsonObject, handleOptions, jsonResponse } from './_shared';

interface Env {
  NVIDIA_API_KEY?: string;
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
      imageDataUrl?: string;
      garmentName?: string;
      widthCm?: number;
      lengthCm?: number;
      stsPer10?: number;
      rowsPer10?: number;
      currentColors?: string[];
    };

    const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
    const garmentName = String(body.garmentName || 'Chaleco Cuello Redondo').slice(0, 80);
    const widthCm = Number(body.widthCm || 52);
    const lengthCm = Number(body.lengthCm || 65);
    const stsPer10 = Number(body.stsPer10 || 22);
    const rowsPer10 = Number(body.rowsPer10 || 28);
    const currentColors = Array.isArray(body.currentColors) ? body.currentColors.slice(0, 10) : [];

    const sysPrompt = `Eres maestro tejedor especialista en conversión Imagen-a-Jacquard (Fair Isle, Intarsia, Duplicate Stitch) y recorte de fondo.
Analiza la imagen o diseño y devuelve ÚNICAMENTE un JSON válido con ajustes exactos para el conversor:
{
  "recommendedTechnique": "Fair Isle / Jacquard | Intarsia | Punto sobre Punto",
  "recommendedCols": 32,
  "recommendedColorsCount": 6,
  "recommendedBgMode": "off | smart_subject | auto_edges | color_key",
  "recommendedBgTolerance": 28,
  "recommendedDither": "sharp | dither_soft | dither_full",
  "recommendedSharpness": "off | medium | high",
  "recommendedDespeckle": true,
  "recommendedMaxColorsPerRow": 0,
  "recommendedPlacement": "yoke | big_center | allover | chest_band",
  "bgRemovalAdvice": "Consejo breve en español",
  "floatStrategy": "Consejo breve para atrapar hebras largas",
  "suggestedPalette": ["#F3EFE6", "#2B3F5C", "#C2593F", "#D49B35"],
  "summary": "Explicación práctica de 2 líneas para tejer esta imagen."
}
Usa recommendedCols entre [16,24,32,40,48,56,64] y recommendedColorsCount entre [2,3,4,5,6,8,12,16,24,32].`;

    const userText = `Prenda: ${garmentName}. Medidas: ${widthCm}×${lengthCm} cm. Muestra 10×10 cm: ${stsPer10} pts × ${rowsPer10} filas. Colores actuales: ${currentColors.join(', ') || 'sin definir'}.`;

    const hasImage = imageDataUrl.startsWith('data:image/') && imageDataUrl.length < 4_500_000;
    const models = hasImage
      ? [
          'nvidia/nemotron-3.5-super-vl-120b-a12b',
          'nvidia/nemotron-3.5-lightning-30b-a3b',
        ]
      : ['nvidia/nemotron-3.5-lightning-30b-a3b', 'nvidia/nemotron-3.5-lightning-30b-a3b'];

    for (const model of models) {
      const ctrl = new AbortController();
      const timeoutMs = model.includes('lightning') ? 22000 : 8000;
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const isVisionModel = model.includes('super-vl') || model.includes('nano-omni');
        const userContent =
          hasImage && isVisionModel
            ? [
                { type: 'text', text: userText + ' Inspecciona esta imagen y sugiere los parámetros óptimos de conversión a puntos.' },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ]
            : userText + ' Sugiere los parámetros óptimos para convertir este motivo o prenda en tejido Jacquard limpio.';

        const reqBody: Record<string, unknown> = {
          model,
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: userContent },
          ],
          temperature: 0.2,
          max_tokens: isVisionModel ? 1400 : 900,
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
        const rawText = String(data?.choices?.[0]?.message?.content || data?.choices?.[0]?.message?.reasoning_content || '');
        const parsed = extractJsonObject(rawText);
        if (parsed) {
          return jsonResponse({ ok: true, model, analysis: parsed }, 200, request);
        }
      } catch {
        clearTimeout(timer);
      }
    }

    return jsonResponse({ ok: false, error: 'El modelo NVIDIA NIM no devolvió respuesta válida.' }, 502, request);
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || 'Error procesando análisis IA' }, 500, request);
  }
}
