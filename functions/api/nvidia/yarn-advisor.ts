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
      garmentName?: string;
      placementName?: string;
      widthCm?: number;
      lengthCm?: number;
      stsPer10?: number;
      rowsPer10?: number;
      patternCols?: number;
      patternRows?: number;
      totalGrams?: number;
      maxColorsPerRow?: number;
      floatRowsCount?: number;
    };

    const sysPrompt = `Eres ingeniero textil y profesor de tejido a palillos.
Responde ÚNICAMENTE JSON válido con una guía concisa y exacta para tejer la prenda:
{
  "castOnStitches": 106,
  "armholeRow": 112,
  "neckShapingTip": "Instrucción breve de escote/sisas según modelo",
  "tensionTip": "Cómo mantener tensión pareja en el cambio de color",
  "floatGuide": "Cada cuántos puntos atrapar hebra",
  "steps": [
    "Paso 1: ...",
    "Paso 2: ...",
    "Paso 3: ..."
  ]
}`;

    const userMsg = `Prenda: ${body.garmentName || 'Chaleco'}. Ubicación: ${body.placementName || 'Canesú'}. Ancho ${body.widthCm} cm, Largo ${body.lengthCm} cm. Muestra ${body.stsPer10} pts × ${body.rowsPer10} filas en 10×10 cm. Motivo: ${body.patternCols}×${body.patternRows} pts, máx ${body.maxColorsPerRow} colores/fila, ${body.floatRowsCount} filas con hebras >5p. Peso est.: ${body.totalGrams} g.`;

    const models = ['nvidia/nemotron-3.5-lightning-30b-a3b', 'nvidia/nemotron-3.5-lightning-30b-a3b'];
    for (const model of models) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25000);
      try {
        const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
          method: 'POST',
          signal: ctrl.signal,
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: sysPrompt },
              { role: 'user', content: userMsg },
            ],
            temperature: 0.25,
            max_tokens: 900,
            chat_template_kwargs: { enable_thinking: false },
            response_format: { type: 'json_object' },
          }),
        });
        clearTimeout(timer);
        if (!res.ok) continue;
        const data = (await res.json()) as any;
        const parsed = extractJsonObject(String(data?.choices?.[0]?.message?.content || ''));
        if (parsed) return jsonResponse({ ok: true, model, guide: parsed }, 200, request);
      } catch {
        clearTimeout(timer);
      }
    }
    return jsonResponse({ ok: false, error: 'No se pudo generar la guía de tejido.' }, 502, request);
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || 'Error en asesor IA' }, 500, request);
  }
}
