/** Outils de couleur pour la marque blanche : contraste WCAG et variantes claire/sombre. */

type Rgb = [number, number, number];

export const HEX_COLOR = /^#[0-9a-f]{6}$/;

function toRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

function luminance(hex: string): number {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Mélange vers une autre couleur (ratio 0 → a, 1 → b). */
export function mix(a: string, b: string, ratio: number): string {
  const ca = toRgb(a);
  const cb = toRgb(b);
  return toHex(ca.map((v, i) => v + ((cb[i] ?? 0) - v) * ratio) as Rgb);
}

const LIGHT_TEXT = '#ffffff';
const DARK_TEXT = '#111827';

/** Texte lisible sur un fond de cette couleur : blanc ou presque noir, le plus contrasté. */
export function readableOn(hex: string): string {
  return contrast(hex, LIGHT_TEXT) >= contrast(hex, DARK_TEXT) ? LIGHT_TEXT : DARK_TEXT;
}

/**
 * Variante utilisable en texte (liens) et en bouton sur un fond donné : éclaircie ou assombrie
 * par petits pas jusqu'à un contraste de 4,5:1 avec ce fond.
 */
export function legibleOn(hex: string, background: string): string {
  const toward = luminance(background) > 0.5 ? '#000000' : '#ffffff';
  let color = hex;
  for (let step = 0; step < 10 && contrast(color, background) < 4.5; step += 1) {
    color = mix(hex, toward, (step + 1) / 10);
  }
  return color;
}
