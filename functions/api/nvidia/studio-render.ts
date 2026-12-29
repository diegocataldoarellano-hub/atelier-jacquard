import { handleOptions, jsonResponse } from './_shared';

interface Env {
  NVIDIA_API_KEY?: string;
}

export async function onRequestOptions({ request }: { request: Request }) {
  return handleOptions(request);
}

export async function onRequestPost({ request, env }: { request: Request; env: Env }) {
  const apiKey = (env?.NVIDIA_API_KEY || '').trim();
  if (!apiKey) {
    return jsonResponse({ ok: false, error: 'NVIDIA_API_KEY no configurada en Cloudflare.' }, 500, request);
  }

  try {
    const body = (await request.json()) as {
      imageDataUrl?: string;
      garmentName?: string;
      yarnDesc?: string;
      bodyHex?: string;
      ribHex?: string;
      darkStudio?: boolean;
    };

    const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
    if (!imageDataUrl.startsWith('data:image/') || imageDataUrl.length > 5_000_000) {
      return jsonResponse({ ok: false, error: 'Captura 3D inválida o demasiado pesada.' }, 400, request);
    }

    const garmentName = String(body.garmentName || 'knit wool sweater').slice(0, 80);
    const yarnDesc = String(body.yarnDesc || '7-gauge merino wool').slice(0, 80);
    const bodyHex = String(body.bodyHex || '#EBE3D5').slice(0, 20);
    const ribHex = String(body.ribHex || '#5C3A28').slice(0, 20);
    const bgPrompt = body.darkStudio
      ? 'soft charcoal gray seamless photography studio backdrop #2f3338 fading to #181a1d'
      : 'bright ivory cream seamless photography studio cyclorama backdrop';
    const prompt = `Studio commercial fashion photograph of a ${garmentName} knitted in thick ${yarnDesc}, displayed on a beige linen tailor mannequin bust, natural fuzzy wool fibers and crisp stitch halo, softbox 45-degree studio key lighting with subtle rim light, ${bgPrompt}, primary yarn color ${bodyHex}, trim ribbing ${ribHex}, photorealistic editorial catalog shot, sharp fabric detail`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 35000);
    try {
      const res = await fetch('https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-dev', {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          prompt,
          mode: 'canny',
          image: imageDataUrl,
          cfg_scale: 3.5,
          width: 1024,
          height: 1024,
          steps: 28,
          seed: 7,
        }),
      });
      clearTimeout(timer);

      if (!res.ok) {
        const errTxt = await res.text().catch(() => '');
        return jsonResponse(
          {
            ok: false,
            error: `NVIDIA FLUX respondió HTTP ${res.status}. ${res.status === 402 || res.status === 403 ? 'Requiere créditos/permiso de imagen GenAI en la cuenta NVIDIA.' : errTxt.slice(0, 120)}`,
          },
          502,
          request
        );
      }

      const data = (await res.json()) as {
        artifacts?: Array<{ base64?: string }>;
        image?: string;
        data?: Array<{ b64_json?: string }>;
      };
      const b64 = data.artifacts?.[0]?.base64 || data.image || data.data?.[0]?.b64_json || '';
      if (!b64) {
        return jsonResponse({ ok: false, error: 'Respuesta de imagen vacía desde NVIDIA FLUX.' }, 502, request);
      }
      const url = b64.startsWith('data:image/') ? b64 : `data:image/png;base64,${b64}`;
      return jsonResponse({ ok: true, imageDataUrl: url }, 200, request);
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.name === 'AbortError' ? 'Tiempo agotado conectando con NVIDIA FLUX.' : err?.message || 'Error en render FLUX.' },
      500,
      request
    );
  }
}
