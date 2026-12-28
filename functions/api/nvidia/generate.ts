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
    return jsonResponse(
      { ok: false, error: 'NVIDIA_API_KEY no configurada en los Secrets de Cloudflare Pages.' },
      500,
      request
    );
  }

  try {
    const body = (await request.json()) as {
      prompt?: string;
      cols?: number;
      rows?: number;
      maxColors?: number;
    };

    const prompt = String(body.prompt || '').trim().slice(0, 240);
    if (!prompt) {
      return jsonResponse({ ok: false, error: 'Describe el motivo que deseas generar.' }, 400, request);
    }

    const cols = Math.max(8, Math.min(32, Number(body.cols || 16)));
    const rows = Math.max(8, Math.min(32, Number(body.rows || 16)));
    const maxColors = Math.max(2, Math.min(5, Number(body.maxColors || 4)));

    const sysPrompt = `Eres diseñador profesional de gráficos Jacquard y Fair Isle en cuadrícula de puntos.
Genera un motivo simétrico o pixel-art limpio y reconocible para tejer de exactamente ${cols} columnas de ancho por ${rows} filas de alto usando máximo ${maxColors} colores (índice '0' es el fondo, '1'..'${maxColors - 1}' son los colores del dibujo).
Devuelve ÚNICAMENTE JSON válido con este formato exacto:
{
  "title": "Nombre corto en español",
  "palette": ["#F3EFE6", "#2B3F5C", "#C2593F", "#D49B35"],
  "rows": [
    "0000111111110000",
    "..."
  ],
  "notes": "Breve consejo de tejido (máximo 15 palabras)"
}
REGLAS ESTRICTAS:
- El array "rows" debe tener exactamente ${rows} strings.
- Cada string debe tener exactamente ${cols} caracteres numéricos entre '0' y '${maxColors - 1}'.
- El índice '0' en "palette" es el color de fondo.`;

    const models = [
      'nvidia/nemotron-3.5-lightning-30b-a3b',
      'nvidia/nemotron-3.5-lightning-30b-a3b',
      'nvidia/nemotron-3.5-super-vl-120b-a12b',
    ];

    for (const model of models) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 24000);
      try {
        const reqBody: Record<string, unknown> = {
          model,
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: `Motivo solicitado: "${prompt}" (${cols}x${rows} puntos, ${maxColors} colores).` },
          ],
          temperature: 0.35,
          max_tokens: 2200,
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
        const raw = String(data?.choices?.[0]?.message?.content || '');
        const parsed = extractJsonObject(raw) as {
          title?: string;
          palette?: string[];
          rows?: string[];
          notes?: string;
        } | null;

        if (!parsed || !Array.isArray(parsed.rows) || parsed.rows.length < 4) continue;

        const cleanPalette = (Array.isArray(parsed.palette) ? parsed.palette : ['#F3EFE6', '#2B3F5C', '#C2593F', '#D49B35'])
          .slice(0, maxColors)
          .map((hex) => (/^#[0-9A-Fa-f]{6}$/.test(String(hex)) ? String(hex).toUpperCase() : '#2B3F5C'));
        while (cleanPalette.length < maxColors) cleanPalette.push('#6E8CA6');

        const normalizedRows: number[][] = [];
        for (let r = 0; r < rows; r++) {
          const line = String(parsed.rows[r] ?? '0'.repeat(cols));
          const rowArr: number[] = [];
          for (let c = 0; c < cols; c++) {
            const ch = parseInt(line[c] ?? '0', 10);
            rowArr.push(Number.isFinite(ch) && ch >= 0 && ch < cleanPalette.length ? ch : 0);
          }
          normalizedRows.push(rowArr);
        }

        return jsonResponse(
          {
            ok: true,
            model,
            pattern: {
              title: String(parsed.title || prompt).slice(0, 60),
              palette: cleanPalette,
              grid: normalizedRows,
              cols,
              rows,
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

    return jsonResponse({ ok: false, error: 'No se pudo generar el motivo con NVIDIA NIM.' }, 502, request);
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || 'Error generando motivo' }, 500, request);
  }
};
