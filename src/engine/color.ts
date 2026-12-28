import { COMMERCIAL_YARNS } from '../data/yarns';
import type { CommercialYarnShade } from '../types/atelier';

export interface RGB {
  r: number;
  g: number;
  b: number;
}

const SRGB_TO_LIN_LUT = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const v = i / 255;
  SRGB_TO_LIN_LUT[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function labF(t: number): number {
  return t > 0.008856 ? Math.pow(t, 1 / 3) : 7.787 * t + 16 / 116;
}

export function hexToRgb(hex?: string | null): RGB {
  if (!hex || typeof hex !== 'string') return { r: 243, g: 239, b: 230 };
  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return { r: 243, g: 239, b: 230 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number): string => {
    const clamped = Math.max(0, Math.min(255, Math.round(v)));
    const s = clamped.toString(16).toUpperCase();
    return s.length === 1 ? '0' + s : s;
  };
  return '#' + toHex(r) + toHex(g) + toHex(b);
}

export function shadeColor(hex: string, percent: number): string {
  const rgb = hexToRgb(hex);
  const delta = Math.round((percent / 100) * 255);
  return rgbToHex(rgb.r + delta, rgb.g + delta, rgb.b + delta);
}

export function contrastTextHex(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.58 ? '#1F1D1B' : '#FFFFFF';
}

export function perceptualColorDistSq(c1: RGB, c2: RGB): number {
  const dr = c1.r - c2.r;
  const dg = c1.g - c2.g;
  const db = c1.b - c2.b;
  return 2 * dr * dr + 4 * dg * dg + 3 * db * db;
}

export function rgbToLabValues(r: number, g: number, b: number): [number, number, number] {
  const lr = SRGB_TO_LIN_LUT[r & 255];
  const lg = SRGB_TO_LIN_LUT[g & 255];
  const lb = SRGB_TO_LIN_LUT[b & 255];
  const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
  const y = 0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb;
  const z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883;
  const fx = labF(x);
  const fy = labF(y);
  const fz = labF(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function labDist(
  L1: number,
  a1: number,
  b1: number,
  L2: number,
  a2: number,
  b2: number
): number {
  const dL = (L1 - L2) * 0.88;
  const da = a1 - a2;
  const db = b1 - b2;
  return Math.sqrt(dL * dL + da * da + db * db);
}

export function deltaEHex(hex1: string, hex2: string): number {
  const c1 = hexToRgb(hex1);
  const c2 = hexToRgb(hex2);
  const [L1, a1, b1] = rgbToLabValues(c1.r, c1.g, c1.b);
  const [L2, a2, b2] = rgbToLabValues(c2.r, c2.g, c2.b);
  const dL = L1 - L2;
  const da = a1 - a2;
  const db = b1 - b2;
  return Math.sqrt(dL * dL + da * da + db * db);
}

export interface YarnMatchResult {
  hex: string;
  shade: CommercialYarnShade;
  deltaE: number;
}

const commercialLabCache = COMMERCIAL_YARNS.map((shade) => {
  const rgb = hexToRgb(shade.hex);
  const [L, a, b] = rgbToLabValues(rgb.r, rgb.g, rgb.b);
  return { shade, L, a, b };
});

export function matchCommercialYarn(hex: string): YarnMatchResult {
  const rgb = hexToRgb(hex);
  const [L1, a1, b1] = rgbToLabValues(rgb.r, rgb.g, rgb.b);
  let best = commercialLabCache[0];
  let bestDe = Infinity;
  for (const item of commercialLabCache) {
    const dL = L1 - item.L;
    const da = a1 - item.a;
    const db = b1 - item.b;
    const de = Math.sqrt(dL * dL + da * da + db * db);
    if (de < bestDe) {
      bestDe = de;
      best = item;
    }
  }
  return {
    hex: hex.toUpperCase(),
    shade: best.shade,
    deltaE: Math.round(bestDe * 10) / 10,
  };
}
