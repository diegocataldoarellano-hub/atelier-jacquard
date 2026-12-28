export function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

export function jsonResponse(data: unknown, status: number, request: Request): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(request),
    },
  });
}

export function handleOptions(request: Request): Response {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request),
  });
}

export function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = (raw || '').trim();
  const s = trimmed.indexOf('{');
  const e = trimmed.lastIndexOf('}');
  if (s === -1 || e <= s) return null;
  try {
    return JSON.parse(trimmed.slice(s, e + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}
