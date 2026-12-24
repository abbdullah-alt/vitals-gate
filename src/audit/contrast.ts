import type { WcagLevel } from "../types.js";

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export const WHITE: RgbaColor = { r: 255, g: 255, b: 255, a: 1 };

/**
 * Parses CSS rgb()/rgba() or #rgb/#rrggbb color strings into RGBA components.
 * Returns null if the format is unrecognized.
 */
export function parseCssColor(input: string): RgbaColor | null {
  const trimmed = input.trim().toLowerCase();
  if (trimmed === "transparent") {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  if (trimmed.startsWith("#")) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      if ([r, g, b].some(Number.isNaN)) return null;
      return { r, g, b, a: 1 };
    }
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if ([r, g, b].some(Number.isNaN)) return null;
      return { r, g, b, a: 1 };
    }
    return null;
  }

  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/
  );
  if (!rgbaMatch) {
    return null;
  }

  const r = Math.min(255, Math.max(0, Number(rgbaMatch[1])));
  const g = Math.min(255, Math.max(0, Number(rgbaMatch[2])));
  const b = Math.min(255, Math.max(0, Number(rgbaMatch[3])));
  let a = 1;

  if (rgbaMatch[4] !== undefined) {
    a = rgbaMatch[4].endsWith("%")
      ? Number(rgbaMatch[4].slice(0, -1)) / 100
      : Number(rgbaMatch[4]);
    a = Math.min(1, Math.max(0, a));
  }

  if ([r, g, b, a].some(Number.isNaN)) {
    return null;
  }

  return { r, g, b, a };
}

/**
 * Alpha-composites a foreground RGBA color over an opaque/semi-transparent background.
 */
export function compositeOver(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const alpha = fg.a + bg.a * (1 - fg.a);
  if (alpha <= 0) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  return {
    r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / alpha,
    g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / alpha,
    b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / alpha,
    a: alpha,
  };
}

/**
 * Resolves a stack of ancestor background colors (ordered from nearest element to root)
 * against a white canvas fallback.
 */
export function resolveBackgroundStack(layersTopToBottom: RgbaColor[], canvas: RgbaColor = WHITE): RgbaColor {
  let effective = canvas;
  for (let i = layersTopToBottom.length - 1; i >= 0; i--) {
    const layer = layersTopToBottom[i];
    if (layer.a > 0) {
      effective = compositeOver(layer, effective);
    }
  }
  return effective;
}

function linearizeChannel(channel8Bit: number): number {
  const sRgb = channel8Bit / 255;
  return sRgb <= 0.04045 ? sRgb / 12.92 : Math.pow((sRgb + 0.055) / 1.055, 2.4);
}

/**
 * WCAG 2.1 relative luminance in [0, 1].
 */
export function relativeLuminance(color: RgbaColor): number {
  const r = linearizeChannel(color.r);
  const g = linearizeChannel(color.g);
  const b = linearizeChannel(color.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * WCAG 2.1 contrast ratio in [1, 21].
 */
export function contrastRatio(foreground: RgbaColor, background: RgbaColor): number {
  const effectiveFg = foreground.a < 1 ? compositeOver(foreground, background) : foreground;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * WCAG 2.1 large text threshold: >= 18pt (24px), or >= 14pt (18.66px) and bold (>= 700).
 */
export function isLargeText(fontSizePx: number, fontWeight: number): boolean {
  return fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
}

export function requiredContrastRatio(level: WcagLevel, largeText: boolean): number {
  if (level === "AAA") {
    return largeText ? 4.5 : 7.0;
  }
  return largeText ? 3.0 : 4.5;
}

export function formatRgbHex(color: RgbaColor): string {
  const toHex = (n: number) =>
    Math.round(Math.min(255, Math.max(0, n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`;
}
