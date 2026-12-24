import { describe, expect, it } from "vitest";
import {
  compositeOver,
  contrastRatio,
  formatRgbHex,
  isLargeText,
  parseCssColor,
  relativeLuminance,
  requiredContrastRatio,
  resolveBackgroundStack,
} from "../src/audit/contrast.js";

describe("WCAG 2.1 contrast engine", () => {
  it("parses hex, rgb, rgba, and transparent colors", () => {
    expect(parseCssColor("#fff")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor("#112233")).toEqual({ r: 17, g: 34, b: 51, a: 1 });
    expect(parseCssColor("rgb(10, 20, 30)")).toEqual({ r: 10, g: 20, b: 30, a: 1 });
    expect(parseCssColor("rgba(0, 0, 0, 0.5)")).toEqual({ r: 0, g: 0, b: 0, a: 0.5 });
    expect(parseCssColor("transparent")).toEqual({ r: 0, g: 0, b: 0, a: 0 });
    expect(parseCssColor("not-a-color")).toBeNull();
  });

  it("computes exact black-on-white 21:1 contrast and white-on-white 1:1 contrast", () => {
    const black = { r: 0, g: 0, b: 0, a: 1 };
    const white = { r: 255, g: 255, b: 255, a: 1 };
    expect(relativeLuminance(black)).toBe(0);
    expect(relativeLuminance(white)).toBe(1);
    expect(contrastRatio(black, white)).toBe(21);
    expect(contrastRatio(white, white)).toBe(1);
  });

  it("composites translucent ancestor backgrounds correctly", () => {
    const halfBlack = { r: 0, g: 0, b: 0, a: 0.5 };
    const white = { r: 255, g: 255, b: 255, a: 1 };
    const blended = compositeOver(halfBlack, white);
    expect(Math.round(blended.r)).toBe(128);
    expect(formatRgbHex(blended)).toBe("#808080");

    const resolved = resolveBackgroundStack([halfBlack]);
    expect(formatRgbHex(resolved)).toBe("#808080");
  });

  it("detects WCAG large text and required thresholds", () => {
    expect(isLargeText(24, 400)).toBe(true);
    expect(isLargeText(19, 700)).toBe(true);
    expect(isLargeText(19, 400)).toBe(false);
    expect(requiredContrastRatio("AA", false)).toBe(4.5);
    expect(requiredContrastRatio("AA", true)).toBe(3.0);
    expect(requiredContrastRatio("AAA", false)).toBe(7.0);
    expect(requiredContrastRatio("AAA", true)).toBe(4.5);
  });
});
